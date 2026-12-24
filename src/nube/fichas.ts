/**
 * Cómo estaba cada canción o lista la última vez que coincidió con la nube.
 * Va en una base aparte: si algo falla acá, las canciones no corren ningún riesgo.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { completar } from '../datos/tipos';
import type { Contenido } from './combinar';
import type { ContenidoDeLista } from './combinarListas';
import type { Meta } from './sincronizador';

interface Esquema<C> extends DBSchema {
  fichas: { key: string; value: Meta<C> };
  estado: { key: string; value: string | number };
}

export class Fichas<C> {
  private abierta: Promise<IDBPDatabase<Esquema<C>>> | null = null;
  private fichas = new Map<string, Meta<C>>();
  private sello = 0;

  constructor(
    private readonly nombre: string,
    /** Las copias guardadas antes de que existiera un dato, lo toman con su valor inicial. */
    private readonly completarBase: (c: C) => C = (c) => c,
  ) {}

  verFichas = (): ReadonlyMap<string, Meta<C>> => this.fichas;
  verSello = (): number => this.sello;

  /** Lee lo guardado. Si era de otra cuenta, empieza de cero: lo de este dispositivo se suma a la cuenta nueva. */
  async cargar(uid: string): Promise<void> {
    const db = await this.abrir();
    if ((await db.get('estado', 'uid')) !== uid) {
      const tx = db.transaction(['fichas', 'estado'], 'readwrite');
      await Promise.all([
        tx.objectStore('fichas').clear(),
        tx.objectStore('estado').clear(),
        tx.objectStore('estado').put(uid, 'uid'),
        tx.done,
      ]);
    }
    const guardadas = (await db.getAll('fichas')) as Meta<C>[];
    this.fichas = new Map(guardadas.map((m) => [m.id, m.base ? { ...m, base: this.completarBase(m.base) } : m]));
    this.sello = Number((await db.get('estado', 'sello')) ?? 0);
  }

  anotarEnMemoria(metas: Meta<C>[], sello?: number): void {
    for (const m of metas) this.fichas.set(m.id, m);
    if (sello !== undefined) this.sello = sello;
  }

  async guardar(metas: Meta<C>[], sello?: number): Promise<void> {
    const tx = (await this.abrir()).transaction(['fichas', 'estado'], 'readwrite');
    await Promise.all([
      ...metas.map((m) => tx.objectStore('fichas').put(m)),
      sello === undefined ? undefined : tx.objectStore('estado').put(sello, 'sello'),
      tx.done,
    ]);
  }

  /** Se borraron para siempre acá: hay que avisarle a la nube cuando se pueda, aunque hoy no haya sesión. */
  async marcarBorradas(ids: string[]): Promise<void> {
    const db = await this.abrir();
    const guardadas = (await Promise.all(ids.map((id) => db.get('fichas', id)))) as (Meta<C> | undefined)[];
    const metas = guardadas.flatMap((m) => (m ? [{ ...m, borrar: true }] : []));
    if (!metas.length) return;
    if (this.fichas.size) this.anotarEnMemoria(metas);
    await this.guardar(metas);
  }

  private abrir(): Promise<IDBPDatabase<Esquema<C>>> {
    this.abierta ??= openDB<Esquema<C>>(this.nombre, 1, {
      upgrade(db) {
        db.createObjectStore('fichas', { keyPath: 'id' });
        db.createObjectStore('estado');
      },
      blocking: () => {
        void this.abierta?.then((db) => db.close());
        this.abierta = null;
      },
      terminated: () => {
        this.abierta = null;
      },
    }).catch((e: unknown) => {
      this.abierta = null;
      throw e;
    });
    return this.abierta;
  }
}

export const fichasDeCanciones = new Fichas<Contenido>('cancionero-nube', completar);
export const fichasDeListas = new Fichas<ContenidoDeLista>('cancionero-nube-listas');
