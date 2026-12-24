/** Una nube y varios dispositivos de mentira, para probar la sincronización sin Firebase. */
import type { Cancion, Lista } from '../src/datos/tipos';
import { CANCIONES } from '../src/nube/canciones';
import type { Contenido } from '../src/nube/combinar';
import { LISTAS, type ContenidoDeLista } from '../src/nube/combinarListas';
import {
  Sincronizador, type Almacen, type Clase, type Estado, type Lote, type Meta, type Nube, type Remota,
} from '../src/nube/sincronizador';

type Guardable = { borrada: number | null };
type Doc<C> = Remota<C> & { sello: number };

export class NubeDePrueba<C extends Guardable = Contenido> {
  docs = new Map<string, Doc<C>>();
  private oyentes = new Set<(d: Doc<C>) => void>();
  private hora = 10_000_000;
  escrituras = 0;

  para(dispositivo: { conectado: boolean }): Nube<C> {
    const sinSenal = () => Object.assign(new Error('sin señal'), { code: 'unavailable' });
    return {
      escuchar: (desde, alLlegar, alFallar) => {
        if (!dispositivo.conectado) {
          queueMicrotask(() => alFallar(sinSenal()));
          return () => {};
        }
        const lote = (docs: Doc<C>[]): Lote<C> => ({
          remotas: structuredClone(docs.map(({ id, rev, contenido }) => ({ id, rev, contenido }))),
          sello: Math.max(0, ...docs.map((d) => d.sello)),
          alDia: true,
        });
        alLlegar(lote([...this.docs.values()].filter((d) => d.sello > desde)));
        const oyente = (d: Doc<C>) => dispositivo.conectado && alLlegar(lote([d]));
        this.oyentes.add(oyente);
        return () => void this.oyentes.delete(oyente);
      },
      subir: async (id, contenido, rev) => {
        await Promise.resolve();
        if (!dispositivo.conectado) throw sinSenal();
        if (contenido && 'cuerpo' in contenido && String(contenido.cuerpo).length > 1000) throw Object.assign(new Error('muy larga'), { code: 'invalid-argument' });
        const actual = this.docs.get(id);
        if (actual && actual.rev !== rev) return { otra: structuredClone({ id, rev: actual.rev, contenido: actual.contenido }) };
        const nuevo = { id, rev: rev + 1, contenido: structuredClone(contenido), sello: (this.hora += 1000) };
        this.docs.set(id, nuevo);
        this.escrituras++;
        this.oyentes.forEach((f) => f(nuevo));
        return { rev: nuevo.rev };
      },
    };
  }
}

class Aparato<T extends C & { id: string; actualizada: number }, C extends Guardable> {
  conectado = true;
  lista = new Map<string, T>();
  private fichas = new Map<string, Meta<C>>();
  private ultimo = 0;
  estado: Estado | null = null;
  avisos: string[] = [];
  reemplazos: [string, string][] = [];
  sinc: Sincronizador<T, C>;

  constructor(
    private clase: Clase<T, C>,
    private nube: { para(d: { conectado: boolean }): Nube<C> },
  ) {
    this.sinc = this.armar();
  }
  private armar(): Sincronizador<T, C> {
    const almacen: Almacen<T, C> = {
      cosas: () => this.lista,
      metas: () => this.fichas,
      sello: () => this.ultimo,
      aplicar: async (c) => {
        c.poner.forEach((x) => this.lista.set(x.id, x));
        c.quitar.forEach((id) => this.lista.delete(id));
        c.metas.forEach((m) => this.fichas.set(m.id, m));
        this.ultimo = c.sello ?? this.ultimo;
      },
    };
    return new Sincronizador(
      this.clase, almacen, this.nube.para(this), (e) => (this.estado = e), (t) => this.avisos.push(...t),
      (r) => this.reemplazos.push(...r),
    );
  }
  /** Cerrar y volver a abrir la app. */
  reabrir(): void {
    this.sinc.cerrar();
    this.sinc = this.armar();
    this.sinc.conectar();
  }
  agregar(c: T): void {
    this.lista.set(c.id, c);
    void this.sinc.subir();
  }
  cambiar(id: string, cambios: Partial<T>): void {
    this.agregar({ ...this.lista.get(id)!, ...cambios, actualizada: (hora += 1000) });
  }
  borrarParaSiempre(id: string): void {
    this.lista.delete(id);
    const m = this.fichas.get(id);
    if (m) this.fichas.set(id, { ...m, borrar: true });
    void this.sinc.subir();
  }
  cortar(): void {
    this.conectado = false;
  }
  volver(): void {
    this.conectado = true;
    this.sinc.conectar();
  }
}

/** Un celular, una tablet o una PC, con sus canciones. */
export class Dispositivo extends Aparato<Cancion, Contenido> {
  constructor(nube: { para(d: { conectado: boolean }): Nube<Contenido> }) {
    super(CANCIONES, nube);
  }
  /** Lo que se ve, sin lo que es propio de cada dispositivo. */
  get ver(): string[] {
    return [...this.lista.values()].map((c) => `${c.titulo}|${c.cuerpo}${c.borrada ? '|papelera' : ''}`).sort();
  }
}

/** Lo mismo, con sus listas. */
export class ConListas extends Aparato<Lista, ContenidoDeLista> {
  constructor(nube: { para(d: { conectado: boolean }): Nube<ContenidoDeLista> }) {
    super(LISTAS, nube);
  }
}

let hora = 1_000_000;
let n = 0;
export function cancion(titulo: string, cuerpo: string, mas: Partial<Cancion> = {}): Cancion {
  const id = mas.id ?? `c${++n}`;
  hora += 1000;
  return {
    id, grupoVersion: id, titulo, artista: 'Los Inventados', cuerpo, textoOriginal: cuerpo, descartado: [], tono: '', cejilla: 0,
    enlace: '', notas: '', revisar: [], favorita: false, creada: hora, actualizada: hora, tocada: 0, borrada: null, semitonos: 0, cejillaUso: null, velocidad: 0, rasgueo: '', preferida: 0, ...mas,
  };
}

export function lista(nombre: string, temas: string[], mas: Partial<Lista> = {}): Lista {
  hora += 1000;
  return { id: `l${++n}`, nombre, dia: '', temas, creada: hora, actualizada: hora, borrada: null, ...mas };
}

export async function tranquilos(...d: { sinc: { tranquilo(): Promise<void> } }[]): Promise<void> {
  for (let i = 0; i < 6; i++) for (const x of d) await x.sinc.tranquilo();
}
