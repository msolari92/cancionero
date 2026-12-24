/** La sesión de Google y la sincronización en marcha. Las pantallas solo miran `useNube` y llaman a `entrar` y `salir`. */
import { useSyncExternalStore } from 'react';
import { avisar } from '../avisos';
import { dejarGuardado, leerGuardado } from '../datos/ajustes';
import { cajonDeListas, reemplazarEnListas } from '../datos/listas';
import { recibirDeLaNube, suscribir, verMapa } from '../datos/repositorio';
import { CANCIONES } from './canciones';
import { LISTAS } from './combinarListas';
import { CONFIG } from './config';
import { fichasDeCanciones, fichasDeListas, type Fichas } from './fichas';
import { Sincronizador, type Almacen, type Estado } from './sincronizador';

export interface EstadoDeCuenta {
  sesion: 'no-disponible' | 'afuera' | 'entrando' | 'adentro';
  correo: string;
  /** Había entrado y la sesión se perdió: hay que volver a entrar para seguir sincronizando. */
  caida: boolean;
  /** Cómo van las canciones. */
  sinc: Estado | null;
  /** Cómo van las listas. Van aparte: si fallan, las canciones siguen. */
  listas: Estado | null;
}

const recordada = () => leerGuardado<{ correo: string } | null>('cuenta', null);

let estado: EstadoDeCuenta = {
  sesion: CONFIG ? 'afuera' : 'no-disponible',
  correo: recordada()?.correo ?? '',
  caida: false,
  sinc: null,
  listas: null,
};
const oyentes = new Set<() => void>();
function poner(cambios: Partial<EstadoDeCuenta>): void {
  estado = { ...estado, ...cambios };
  oyentes.forEach((f) => f());
}
export const useNube = (): EstadoDeCuenta =>
  useSyncExternalStore((f) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, () => estado);

const almacenDe = <T, C>(
  cosas: () => ReadonlyMap<string, T>,
  recibir: (poner: T[], quitar: string[]) => Promise<void>,
  fichas: Fichas<C>,
): Almacen<T, C> => ({
  cosas,
  metas: fichas.verFichas,
  sello: fichas.verSello,
  async aplicar({ poner, quitar, metas, sello }) {
    fichas.anotarEnMemoria(metas, sello);
    // Primero lo que se ve: si no se pudo guardar, la próxima vez se vuelve a pedir
    if (poner.length || quitar.length) await recibir(poner, quitar);
    await fichas.guardar(metas, sello);
  },
});
const deCanciones = almacenDe(verMapa, recibirDeLaNube, fichasDeCanciones);
const deListas = almacenDe(cajonDeListas.verMapa, cajonDeListas.aplicar, fichasDeListas);

const ESPERA = { cambio: 1200, minima: 15_000, maxima: 5 * 60_000 };

/** Lo que hace falta de un sincronizador para tenerlo andando. */
type EnMarcha = Pick<Sincronizador<never, never>, 'conectar' | 'subir' | 'cerrar'>;

/** Tiene un sincronizador al día hasta que termine la sesión: sube los cambios, y si algo falla vuelve a probar. */
function mantener(
  fin: AbortSignal,
  mirarCambios: (f: () => void) => () => void,
  anotar: (e: Estado) => void,
  armar: (alCambiar: (e: Estado) => void) => EnMarcha,
): void {
  let porCambio: ReturnType<typeof setTimeout> | undefined;
  let porError: ReturnType<typeof setTimeout> | undefined;
  let espera = ESPERA.minima;
  let fase: Estado['fase'] = 'conectando';

  const sinc = armar((e) => {
    fase = e.fase;
    anotar(e);
    if (fase === 'al-dia') espera = ESPERA.minima;
    if (fase === 'sin-conexion' || fase === 'error' || fase === 'sin-cupo') {
      clearTimeout(porError);
      porError = setTimeout(reintentar, espera);
      espera = Math.min(espera * 2, ESPERA.maxima);
    }
  });
  const reintentar = () => {
    clearTimeout(porError);
    sinc.conectar();
  };
  const alVolver = () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(porCambio);
      void sinc.subir();
    } else if (fase !== 'al-dia' && fase !== 'subiendo') reintentar();
  };
  const dejarDeMirar = mirarCambios(() => {
    clearTimeout(porCambio);
    porCambio = setTimeout(() => void sinc.subir(), ESPERA.cambio);
  });
  window.addEventListener('online', reintentar, { signal: fin });
  window.addEventListener(REINTENTAR, reintentar, { signal: fin });
  document.addEventListener('visibilitychange', alVolver, { signal: fin });
  fin.addEventListener('abort', () => {
    dejarDeMirar();
    clearTimeout(porCambio);
    clearTimeout(porError);
    sinc.cerrar();
  });
  sinc.conectar();
}

/** Sincroniza mientras haya sesión. Si la app está abierta en dos ventanas, lo hace una sola. */
function sincronizar(firebase: typeof import('./firebase'), uid: string): () => void {
  const fin = new AbortController();
  const nubes = firebase.nubesDe(uid);
  const conError = (parte: 'sinc' | 'listas') => (e: unknown) => {
    if (fin.signal.aborted) return;
    console.error('No se pudo empezar a sincronizar', e);
    poner({ [parte]: { fase: 'error', pendientes: 0, rechazadas: 0 } });
  };

  const canciones = async () => {
    await fichasDeCanciones.cargar(uid);
    if (fin.signal.aborted) return;
    mantener(fin.signal, suscribir, (sinc) => poner({ sinc }), (alCambiar) =>
      new Sincronizador(
        CANCIONES,
        deCanciones,
        nubes.canciones,
        alCambiar,
        (titulos) => avisar(`“${titulos[0]}” cambió en dos dispositivos: guardé las dos versiones`, undefined, 8),
        (cambios) => void reemplazarEnListas(cambios),
      ),
    );
  };
  const listas = async () => {
    await fichasDeListas.cargar(uid);
    if (fin.signal.aborted) return;
    mantener(fin.signal, cajonDeListas.suscribir, (e) => poner({ listas: e }), (alCambiar) =>
      new Sincronizador(LISTAS, deListas, nubes.listas, alCambiar),
    );
  };
  const trabajar = async () => {
    await Promise.all([canciones().catch(conError('sinc')), listas().catch(conError('listas'))]);
    if (!fin.signal.aborted) await new Promise<void>((listo) => fin.signal.addEventListener('abort', () => listo()));
  };
  const empezar = navigator.locks
    ? navigator.locks.request('cancionero-nube', { signal: fin.signal }, trabajar)
    : trabajar();
  Promise.resolve(empezar).catch(conError('sinc'));

  return () => fin.abort();
}

const REINTENTAR = 'cancionero:reintentar';
export const reintentarAhora = (): void => void window.dispatchEvent(new Event(REINTENTAR));

let cargada: Promise<typeof import('./firebase')> | null = null;
/** Baja Firebase y empieza a mirar la sesión. Se puede llamar antes de tiempo para ganar velocidad. */
export function preparar(): Promise<typeof import('./firebase')> {
  cargada ??= import('./firebase').then(
    (firebase) => {
      let parar: (() => void) | null = null;
      firebase.alCambiarSesion((u) => {
        parar?.();
        parar = null;
        if (u) {
          const correo = u.email ?? '';
          dejarGuardado('cuenta', { correo });
          poner({ sesion: 'adentro', correo, caida: false, sinc: { fase: 'conectando', pendientes: 0, rechazadas: 0 }, listas: null });
          parar = sincronizar(firebase, u.uid);
        } else poner({ sesion: 'afuera', caida: recordada() !== null, sinc: null, listas: null });
      });
      return firebase;
    },
    (e: unknown) => {
      cargada = null;
      throw e;
    },
  );
  return cargada;
}

/** Al abrir la app: si ya se había entrado, sigue sincronizando sin molestar. */
export function iniciarNube(): void {
  if (!CONFIG || !recordada()) return;
  const probar = () => void preparar().catch(() => window.addEventListener('online', probar, { once: true }));
  if ('requestIdleCallback' in window) requestIdleCallback(probar, { timeout: 4000 });
  else setTimeout(probar, 1500);
}

const MENSAJES: Record<string, string> = {
  'auth/popup-blocked': 'Chrome frenó la ventana de Google. Permitila y volvé a tocar “Entrar con Google”.',
  'auth/admin-restricted-operation': 'Esa cuenta no está habilitada. Entrá con la tuya.',
  'auth/network-request-failed': 'No hay conexión. Probá de nuevo cuando tengas señal.',
  'auth/unauthorized-domain': 'Falta autorizar esta dirección en la consola de Firebase.',
  'auth/operation-not-allowed': 'Falta activar el ingreso con Google en la consola de Firebase.',
};
const CANCELADO = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);

export async function entrar(): Promise<void> {
  poner({ sesion: 'entrando' });
  try {
    await (await preparar()).entrar();
  } catch (e) {
    const codigo = String((e as { code?: unknown }).code ?? '');
    poner({ sesion: 'afuera' });
    if (CANCELADO.has(codigo)) return;
    console.error('No se pudo entrar', e);
    avisar(MENSAJES[codigo] ?? 'No pude entrar con Google. Probá de nuevo.', undefined, 8);
  }
}

/** Las canciones quedan en el dispositivo. */
export async function salir(): Promise<void> {
  dejarGuardado('cuenta', null);
  await (await preparar()).salir();
}
