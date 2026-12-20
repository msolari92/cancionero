/** La sesión de Google y la sincronización en marcha. Las pantallas solo miran `useNube` y llaman a `entrar` y `salir`. */
import { useSyncExternalStore } from 'react';
import { avisar } from '../avisos';
import { dejarGuardado, leerGuardado } from '../datos/ajustes';
import { recibirDeLaNube, suscribir, verMapa } from '../datos/repositorio';
import { CONFIG } from './config';
import { anotarEnMemoria, cargarFichas, guardarFichas, verFichas, verSello } from './fichas';
import { Sincronizador, type Almacen, type Estado } from './sincronizador';

export interface EstadoDeCuenta {
  sesion: 'no-disponible' | 'afuera' | 'entrando' | 'adentro';
  correo: string;
  /** Había entrado y la sesión se perdió: hay que volver a entrar para seguir sincronizando. */
  caida: boolean;
  sinc: Estado | null;
}

const recordada = () => leerGuardado<{ correo: string } | null>('cuenta', null);

let estado: EstadoDeCuenta = {
  sesion: CONFIG ? 'afuera' : 'no-disponible',
  correo: recordada()?.correo ?? '',
  caida: false,
  sinc: null,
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

const almacen: Almacen = {
  canciones: verMapa,
  metas: verFichas,
  sello: verSello,
  async aplicar({ canciones, quitar, metas, sello }) {
    anotarEnMemoria(metas, sello);
    // Primero las canciones: si no se pudieron guardar, la próxima vez se vuelven a pedir
    if (canciones.length || quitar.length) await recibirDeLaNube(canciones, quitar);
    await guardarFichas(metas, sello);
  },
};

const ESPERA = { cambio: 1200, minima: 15_000, maxima: 5 * 60_000 };

/** Sincroniza mientras haya sesión. Si la app está abierta en dos ventanas, lo hace una sola. */
function sincronizar(firebase: typeof import('./firebase'), uid: string): () => void {
  const fin = new AbortController();
  let sinc: Sincronizador | null = null;
  let porCambio: ReturnType<typeof setTimeout> | undefined;
  let porError: ReturnType<typeof setTimeout> | undefined;
  let espera = ESPERA.minima;

  const reintentar = () => {
    clearTimeout(porError);
    sinc?.conectar();
  };
  const alVolver = () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(porCambio);
      void sinc?.subir();
    } else if (estado.sinc && estado.sinc.fase !== 'al-dia' && estado.sinc.fase !== 'subiendo') reintentar();
  };

  const trabajar = async () => {
    await cargarFichas(uid);
    if (fin.signal.aborted) return;
    sinc = new Sincronizador(
      almacen,
      firebase.nubeDe(uid),
      (e) => {
        poner({ sinc: e });
        if (e.fase === 'al-dia') espera = ESPERA.minima;
        if (e.fase === 'sin-conexion' || e.fase === 'error' || e.fase === 'sin-cupo') {
          clearTimeout(porError);
          porError = setTimeout(reintentar, espera);
          espera = Math.min(espera * 2, ESPERA.maxima);
        }
      },
      (titulos) => avisar(`“${titulos[0]}” cambió en dos dispositivos: guardé las dos versiones`, undefined, 8),
    );
    const dejarDeMirar = suscribir(() => {
      clearTimeout(porCambio);
      porCambio = setTimeout(() => void sinc?.subir(), ESPERA.cambio);
    });
    window.addEventListener('online', reintentar, { signal: fin.signal });
    window.addEventListener(REINTENTAR, reintentar, { signal: fin.signal });
    document.addEventListener('visibilitychange', alVolver, { signal: fin.signal });
    sinc.conectar();
    await new Promise<void>((listo) => fin.signal.addEventListener('abort', () => listo()));
    dejarDeMirar();
  };
  const empezar = navigator.locks
    ? navigator.locks.request('cancionero-nube', { signal: fin.signal }, trabajar)
    : trabajar();
  Promise.resolve(empezar).catch((e: unknown) => {
    if (fin.signal.aborted) return;
    console.error('No se pudo empezar a sincronizar', e);
    poner({ sinc: { fase: 'error', pendientes: 0, rechazadas: 0 } });
  });

  return () => {
    fin.abort();
    clearTimeout(porCambio);
    clearTimeout(porError);
    sinc?.cerrar();
  };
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
          poner({ sesion: 'adentro', correo, caida: false, sinc: { fase: 'conectando', pendientes: 0, rechazadas: 0 } });
          parar = sincronizar(firebase, u.uid);
        } else poner({ sesion: 'afuera', caida: recordada() !== null, sinc: null });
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
