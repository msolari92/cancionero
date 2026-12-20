/**
 * Única puerta a las canciones. Las pantallas no saben dónde se guardan ni si se sincronizan:
 * de eso se ocupa src/nube, que mira los cambios desde afuera.
 *
 * Todo cambio se ve al instante en memoria y se guarda después en el dispositivo.
 */
import type { CancionImportada } from '../importar/importar';
import { mismoTema } from '../nube/combinar';
import { marcarBorradas } from '../nube/fichas';
import { abrirDB } from './db';
import { completar, nuevoId, type Cancion } from './tipos';

let canciones = new Map<string, Cancion>();
let foto: Cancion[] = [];
let errorAlGuardar = false;
const oyentes = new Set<() => void>();
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('cancionero');

function avisarCambio(): void {
  foto = [...canciones.values()];
  oyentes.forEach((f) => f());
}

async function cargar(): Promise<void> {
  const todas = await (await abrirDB()).getAll('canciones');
  canciones = new Map(todas.map((c) => [c.id, completar(c)]));
  avisarCambio();
}

export async function iniciar(): Promise<void> {
  await cargar();
  // Otra ventana de la app guardó algo
  canal?.addEventListener('message', () => void cargar());
}

export function suscribir(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

/** Todas, también las de la papelera. La lista solo cambia de identidad cuando cambian los datos. */
export const verTodas = (): Cancion[] => foto;
export const verMapa = (): ReadonlyMap<string, Cancion> => canciones;
export const obtener = (id: string): Cancion | undefined => canciones.get(id);
export const huboErrorAlGuardar = (): boolean => errorAlGuardar;

async function escribir(lista: Cancion[]): Promise<void> {
  for (const c of lista) canciones.set(c.id, c);
  avisarCambio();
  try {
    const tx = (await abrirDB()).transaction('canciones', 'readwrite');
    await Promise.all([...lista.map((c) => tx.store.put(c)), tx.done]);
    canal?.postMessage('cambio');
    if (errorAlGuardar) {
      errorAlGuardar = false;
      avisarCambio();
    }
  } catch (e) {
    console.error('No se pudo guardar en el dispositivo', e);
    errorAlGuardar = true;
    avisarCambio();
  }
}

/** Pide al navegador que no borre los datos para hacer lugar. */
function pedirPermanencia(): void {
  void navigator.storage?.persist?.().catch(() => false);
}

export type Guardada = { cancion: Cancion; estado: 'nueva' | 'version' | 'repetida' };

/** Guarda una canción recién traída. Si el tema ya estaba, queda como otra versión: nunca pisa. */
export async function agregar(nueva: CancionImportada): Promise<Guardada> {
  const iguales = foto.filter((c) => c.borrada === null && mismoTema(c, nueva));
  const repetida = iguales.find((c) => c.cuerpo === nueva.cuerpo || c.textoOriginal === nueva.textoOriginal);
  if (repetida) return { cancion: repetida, estado: 'repetida' };

  const ahora = Date.now();
  const id = nuevoId();
  const cancion: Cancion = {
    ...nueva,
    id,
    grupoVersion: iguales[0]?.grupoVersion ?? id,
    notas: '',
    favorita: false,
    creada: ahora,
    actualizada: ahora,
    tocada: 0,
    borrada: null,
    semitonos: 0,
    cejillaUso: null,
    velocidad: 0,
  };
  await escribir([cancion]);
  pedirPermanencia();
  return { cancion, estado: iguales.length ? 'version' : 'nueva' };
}

export async function cambiar(id: string, cambios: Partial<Omit<Cancion, 'id'>>): Promise<void> {
  const c = canciones.get(id);
  if (c) await escribir([{ ...c, ...cambios, actualizada: Date.now() }]);
}

/** Abrirla para tocar no cuenta como una corrección. */
export async function marcarTocada(id: string): Promise<void> {
  const c = canciones.get(id);
  if (c) await escribir([{ ...c, tocada: Date.now() }]);
}

export const alternarFavorita = (id: string) => cambiar(id, { favorita: !canciones.get(id)?.favorita });
export const borrar = (id: string) => cambiar(id, { borrada: Date.now() });
export const restaurar = (id: string) => cambiar(id, { borrada: null });

export async function borrarParaSiempre(ids: string[]): Promise<void> {
  await marcarBorradas(ids).catch((e: unknown) => console.error('No se pudo anotar el borrado', e));
  ids.forEach((id) => canciones.delete(id));
  avisarCambio();
  const tx = (await abrirDB()).transaction('canciones', 'readwrite');
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
  canal?.postMessage('cambio');
}

/** Lo que llegó de otros dispositivos. Falla si no se pudo guardar, para volver a pedirlo. */
export async function recibirDeLaNube(lista: Cancion[], quitar: string[]): Promise<void> {
  for (const c of lista) canciones.set(c.id, c);
  for (const id of quitar) canciones.delete(id);
  avisarCambio();
  const tx = (await abrirDB()).transaction('canciones', 'readwrite');
  await Promise.all([...lista.map((c) => tx.store.put(c)), ...quitar.map((id) => tx.store.delete(id)), tx.done]);
  canal?.postMessage('cambio');
}

/** Para recuperar un respaldo: guarda las canciones tal como vienen. */
export const guardarTalCual = (lista: Cancion[]) => escribir(lista);
