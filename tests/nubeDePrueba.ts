/** Una nube y varios dispositivos de mentira, para probar la sincronización sin Firebase. */
import type { Cancion } from '../src/datos/tipos';
import { Sincronizador, type Almacen, type Estado, type Lote, type Meta, type Nube, type Remota } from '../src/nube/sincronizador';

export class NubeDePrueba {
  docs = new Map<string, Remota & { sello: number }>();
  private oyentes = new Set<(d: Remota & { sello: number }) => void>();
  private hora = 10_000_000;
  escrituras = 0;

  para(dispositivo: { conectado: boolean }): Nube {
    const sinSenal = () => Object.assign(new Error('sin señal'), { code: 'unavailable' });
    return {
      escuchar: (desde, alLlegar, alFallar) => {
        if (!dispositivo.conectado) {
          queueMicrotask(() => alFallar(sinSenal()));
          return () => {};
        }
        const lote = (docs: (Remota & { sello: number })[]): Lote => ({
          remotas: structuredClone(docs.map(({ id, rev, contenido }) => ({ id, rev, contenido }))),
          sello: Math.max(0, ...docs.map((d) => d.sello)),
          alDia: true,
        });
        alLlegar(lote([...this.docs.values()].filter((d) => d.sello > desde)));
        const oyente = (d: Remota & { sello: number }) => dispositivo.conectado && alLlegar(lote([d]));
        this.oyentes.add(oyente);
        return () => void this.oyentes.delete(oyente);
      },
      subir: async (id, contenido, rev) => {
        await Promise.resolve();
        if (!dispositivo.conectado) throw sinSenal();
        if (contenido && contenido.cuerpo.length > 1000) throw Object.assign(new Error('muy larga'), { code: 'invalid-argument' });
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

export class Dispositivo {
  conectado = true;
  lista = new Map<string, Cancion>();
  private fichas = new Map<string, Meta>();
  private ultimo = 0;
  estado: Estado | null = null;
  avisos: string[] = [];
  sinc: Sincronizador;

  constructor(private nube: { para(d: { conectado: boolean }): Nube }) {
    this.sinc = this.armar();
  }
  private armar(): Sincronizador {
    const almacen: Almacen = {
      canciones: () => this.lista,
      metas: () => this.fichas,
      sello: () => this.ultimo,
      aplicar: async (c) => {
        c.canciones.forEach((x) => this.lista.set(x.id, x));
        c.quitar.forEach((id) => this.lista.delete(id));
        c.metas.forEach((m) => this.fichas.set(m.id, m));
        this.ultimo = c.sello ?? this.ultimo;
      },
    };
    return new Sincronizador(almacen, this.nube.para(this), (e) => (this.estado = e), (t) => this.avisos.push(...t));
  }
  /** Cerrar y volver a abrir la app. */
  reabrir(): void {
    this.sinc.cerrar();
    this.sinc = this.armar();
    this.sinc.conectar();
  }
  agregar(c: Cancion): void {
    this.lista.set(c.id, c);
    void this.sinc.subir();
  }
  cambiar(id: string, cambios: Partial<Cancion>): void {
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
  /** Lo que se ve, sin lo que es propio de cada dispositivo. */
  get ver(): string[] {
    return [...this.lista.values()].map((c) => `${c.titulo}|${c.cuerpo}${c.borrada ? '|papelera' : ''}`).sort();
  }
}

let hora = 1_000_000;
let n = 0;
export function cancion(titulo: string, cuerpo: string, mas: Partial<Cancion> = {}): Cancion {
  const id = mas.id ?? `c${++n}`;
  hora += 1000;
  return {
    id, grupoVersion: id, titulo, artista: 'Los Inventados', cuerpo, textoOriginal: cuerpo, descartado: [], tono: '', cejilla: 0,
    enlace: '', notas: '', revisar: [], favorita: false, creada: hora, actualizada: hora, tocada: 0, borrada: null, semitonos: 0, cejillaUso: null, velocidad: 0, ...mas,
  };
}

export async function tranquilos(...d: Dispositivo[]): Promise<void> {
  for (let i = 0; i < 6; i++) for (const x of d) await x.sinc.tranquilo();
}
