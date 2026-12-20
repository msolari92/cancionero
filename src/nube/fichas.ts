/**
 * Cómo estaba cada canción la última vez que coincidió con la nube.
 * Va en una base aparte: si algo falla acá, las canciones no corren ningún riesgo.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { completar } from '../datos/tipos';
import type { Meta } from './sincronizador';

interface Esquema extends DBSchema {
  fichas: { key: string; value: Meta };
  estado: { key: string; value: string | number };
}

let abierta: Promise<IDBPDatabase<Esquema>> | null = null;
let fichas = new Map<string, Meta>();
let sello = 0;

function abrir(): Promise<IDBPDatabase<Esquema>> {
  abierta ??= openDB<Esquema>('cancionero-nube', 1, {
    upgrade(db) {
      db.createObjectStore('fichas', { keyPath: 'id' });
      db.createObjectStore('estado');
    },
    blocking() {
      void abierta?.then((db) => db.close());
      abierta = null;
    },
    terminated() {
      abierta = null;
    },
  }).catch((e: unknown) => {
    abierta = null;
    throw e;
  });
  return abierta;
}

export const verFichas = (): ReadonlyMap<string, Meta> => fichas;
export const verSello = (): number => sello;

/** Lee lo guardado. Si era de otra cuenta, empieza de cero: las canciones se suman a la cuenta nueva. */
export async function cargarFichas(uid: string): Promise<void> {
  const db = await abrir();
  if ((await db.get('estado', 'uid')) !== uid) {
    const tx = db.transaction(['fichas', 'estado'], 'readwrite');
    await Promise.all([
      tx.objectStore('fichas').clear(),
      tx.objectStore('estado').clear(),
      tx.objectStore('estado').put(uid, 'uid'),
      tx.done,
    ]);
  }
  // Las copias guardadas antes de que existieran los datos de cómo se toca, los toman con su valor inicial
  fichas = new Map((await db.getAll('fichas')).map((m) => [m.id, m.base ? { ...m, base: completar(m.base) } : m]));
  sello = Number((await db.get('estado', 'sello')) ?? 0);
}

export function anotarEnMemoria(metas: Meta[], nuevoSello?: number): void {
  for (const m of metas) fichas.set(m.id, m);
  if (nuevoSello !== undefined) sello = nuevoSello;
}

export async function guardarFichas(metas: Meta[], nuevoSello?: number): Promise<void> {
  const tx = (await abrir()).transaction(['fichas', 'estado'], 'readwrite');
  await Promise.all([
    ...metas.map((m) => tx.objectStore('fichas').put(m)),
    nuevoSello === undefined ? undefined : tx.objectStore('estado').put(nuevoSello, 'sello'),
    tx.done,
  ]);
}

/** Se borraron para siempre acá: hay que avisarle a la nube cuando se pueda, aunque hoy no haya sesión. */
export async function marcarBorradas(ids: string[]): Promise<void> {
  const db = await abrir();
  const guardadas = await Promise.all(ids.map((id) => db.get('fichas', id)));
  const metas = guardadas.flatMap((m) => (m ? [{ ...m, borrar: true }] : []));
  if (!metas.length) return;
  if (fichas.size) anotarEnMemoria(metas);
  await guardarFichas(metas);
}
