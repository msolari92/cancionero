/** Base de datos del dispositivo. La usan la app y el service worker (por eso acá no hay nada de pantalla). */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Cancion } from './tipos';

/** Texto recibido por Compartir, esperando que la app lo abra. */
export interface Recibido {
  id: string;
  titulo: string;
  texto: string;
  url: string;
  hora: number;
}

interface Esquema extends DBSchema {
  canciones: { key: string; value: Cancion };
  bandeja: { key: string; value: Recibido };
}

let abierta: Promise<IDBPDatabase<Esquema>> | null = null;

export function abrirDB(): Promise<IDBPDatabase<Esquema>> {
  abierta ??= openDB<Esquema>('cancionero', 1, {
    upgrade(db) {
      db.createObjectStore('canciones', { keyPath: 'id' });
      db.createObjectStore('bandeja', { keyPath: 'id' });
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

export async function dejarEnBandeja(r: Recibido): Promise<void> {
  await (await abrirDB()).put('bandeja', r);
}

export async function sacarDeBandeja(): Promise<Recibido | null> {
  const db = await abrirDB();
  const todos = (await db.getAll('bandeja')).sort((a, b) => b.hora - a.hora);
  await db.clear('bandeja');
  return todos[0] ?? null;
}
