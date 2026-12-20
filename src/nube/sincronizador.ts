/**
 * Mantiene iguales las canciones de este dispositivo y las de la nube.
 *
 * Todo se guarda primero acá. Para cada canción se recuerda cómo estaba la última vez que coincidió con la nube
 * (`base`) y qué número de cambio tenía (`rev`). Lo que difiere de la base está pendiente de subir.
 * La nube solo acepta un cambio hecho sobre el último: si otro dispositivo se adelantó, se combinan.
 *
 * No sabe nada de Firebase ni de pantallas, así se puede probar entero.
 */
import type { Cancion } from '../datos/tipos';
import { aCancion, combinar, contenidoDe, iguales, mismaMusica, mismoTema, otraVersion, type Contenido } from './combinar';

export interface Meta {
  id: string;
  rev: number;
  base: Contenido | null;
  /** Se borró para siempre en este dispositivo y falta avisarle a la nube. */
  borrar?: boolean;
}

export interface Remota {
  id: string;
  rev: number;
  /** Null: se borró para siempre. */
  contenido: Contenido | null;
}

export interface Lote {
  remotas: Remota[];
  /** Hora de la nube del último cambio recibido. */
  sello: number;
  /** La nube confirmó que no hay nada más nuevo. */
  alDia: boolean;
}

export interface Nube {
  escuchar(desde: number, alLlegar: (l: Lote) => void, alFallar: (e: unknown) => void): () => void;
  /** Escribe solo si la nube sigue en `rev`. Si no, devuelve lo que hay. */
  subir(id: string, contenido: Contenido | null, rev: number): Promise<{ rev: number } | { otra: Remota }>;
}

export interface Almacen {
  canciones(): ReadonlyMap<string, Cancion>;
  metas(): ReadonlyMap<string, Meta>;
  sello(): number;
  /** Cambia la memoria en el acto y después guarda en el dispositivo. */
  aplicar(c: { canciones: Cancion[]; quitar: string[]; metas: Meta[]; sello?: number }): Promise<void>;
}

export type Fase = 'conectando' | 'subiendo' | 'al-dia' | 'sin-conexion' | 'sin-permiso' | 'sin-cupo' | 'error';

export interface Estado {
  fase: Fase;
  pendientes: number;
  /** Canciones que la nube no aceptó, por ejemplo por ser demasiado largas. */
  rechazadas: number;
}

/** Se vuelve a pedir un poco de lo ya visto, por si dos dispositivos escribieron casi a la vez. */
const SOLAPE = 2 * 60 * 1000;
const DE_A = 10;

export function pendientes(a: Pick<Almacen, 'canciones' | 'metas'>): string[] {
  const ids: string[] = [];
  for (const c of a.canciones().values()) {
    const base = a.metas().get(c.id)?.base;
    if (!base || !iguales(c, base)) ids.push(c.id);
  }
  for (const m of a.metas().values()) if (m.borrar && !a.canciones().has(m.id)) ids.push(m.id);
  return ids;
}

function faseDelError(e: unknown): Fase {
  const codigo = String((e as { code?: unknown } | null)?.code ?? '');
  if (/permission-denied|unauthenticated/.test(codigo)) return 'sin-permiso';
  if (/resource-exhausted/.test(codigo)) return 'sin-cupo';
  if (/unavailable|deadline-exceeded|network|aborted|cancelled/.test(codigo)) return 'sin-conexion';
  return 'error';
}
const esRechazo = (e: unknown) => /invalid-argument|out-of-range/.test(String((e as { code?: unknown } | null)?.code ?? ''));

/** Los cambios de un lote se juntan y se guardan de una vez. */
class Trabajo {
  readonly canciones: Map<string, Cancion>;
  readonly metas: Map<string, Meta>;
  private cambiadas = new Set<string>();
  private conMeta = new Set<string>();
  readonly duplicadas: string[] = [];

  constructor(a: Almacen) {
    this.canciones = new Map(a.canciones());
    this.metas = new Map(a.metas());
  }
  poner(c: Cancion): void {
    this.canciones.set(c.id, c);
    this.cambiadas.add(c.id);
  }
  quitar(id: string): void {
    this.canciones.delete(id);
    this.cambiadas.add(id);
  }
  anotar(m: Meta): void {
    this.metas.set(m.id, m);
    this.conMeta.add(m.id);
  }
  resultado() {
    const ids = [...this.cambiadas];
    return {
      canciones: ids.flatMap((id) => this.canciones.get(id) ?? []),
      quitar: ids.filter((id) => !this.canciones.has(id)),
      metas: [...this.conMeta].map((id) => this.metas.get(id)!),
    };
  }
}

/** `manda`: la nube rechazó un cambio y esto es lo que tiene, aunque su número sea más bajo (por ejemplo, si se vació). */
function recibir(r: Remota, t: Trabajo, manda: boolean): void {
  const meta = t.metas.get(r.id);
  if (meta && r.rev <= meta.rev && !manda) return;
  const local = t.canciones.get(r.id);
  const alDia: Meta = { id: r.id, rev: r.rev, base: r.contenido };

  if (!r.contenido) {
    // Se borró para siempre en otro lado. Si acá tenía cambios sin subir, se conserva y vuelve a la nube
    const sinCambios = meta?.base && local && iguales(local, meta.base);
    if (local && (sinCambios || local.borrada !== null)) t.quitar(r.id);
    t.anotar(alDia);
    return;
  }
  if (local) {
    if (iguales(local, r.contenido) || (meta?.base && iguales(local, meta.base))) {
      if (!iguales(local, r.contenido)) t.poner(aCancion(r.id, r.contenido, local.tocada));
    } else {
      const { contenido, copia } = combinar(contenidoDe(local), meta?.base ?? null, r.contenido);
      t.poner(aCancion(r.id, contenido, local.tocada));
      if (copia) {
        t.poner(otraVersion(copia));
        t.duplicadas.push(copia.titulo);
      }
    }
    t.anotar(alDia);
    return;
  }
  if (meta?.borrar && meta.base && mismaMusica(meta.base, r.contenido)) {
    // Acá se borró para siempre y en el otro lado no se corrigió nada importante
    t.anotar({ ...alDia, borrar: true });
    return;
  }

  // Es nueva acá. Si ya estaba, traída por separado en cada dispositivo, quedan como una sola
  const sinSubir = [...t.canciones.values()].filter((c) => !t.metas.has(c.id) && mismoTema(c, r.contenido!));
  const gemela = sinSubir.find((c) => c.borrada === null && r.contenido!.borrada === null && c.cuerpo === r.contenido!.cuerpo);
  t.anotar(alDia);
  if (gemela) {
    const { contenido, copia } = combinar({ ...contenidoDe(gemela), titulo: r.contenido.titulo }, null, r.contenido);
    contenido.grupoVersion = r.contenido.grupoVersion;
    contenido.favorita = gemela.favorita || r.contenido.favorita;
    contenido.artista ||= gemela.artista;
    // Distinto tono o cejilla: son dos versiones
    if (!copia || (gemela.tono === r.contenido.tono && gemela.cejilla === r.contenido.cejilla)) {
      t.quitar(gemela.id);
      t.poner(aCancion(r.id, contenido, gemela.tocada));
      return;
    }
  }
  t.poner(aCancion(r.id, r.contenido));
  juntarVersiones(r.id, t);
}

/** Las versiones de un mismo tema comparten grupo, aunque se hayan traído en dispositivos distintos. */
function juntarVersiones(id: string, t: Trabajo): void {
  const nueva = t.canciones.get(id)!;
  const parientes = [...t.canciones.values()].filter((c) => c.id !== id && c.grupoVersion !== nueva.grupoVersion && mismoTema(c, nueva));
  if (!parientes.length || nueva.borrada !== null) return;
  const grupos = new Set([nueva, ...parientes].map((c) => c.grupoVersion));
  // Todos los dispositivos eligen el mismo, así no se corrigen unos a otros para siempre
  const elegido = [...grupos].sort()[0]!;
  for (const c of t.canciones.values()) {
    if (grupos.has(c.grupoVersion) && c.grupoVersion !== elegido) t.poner({ ...c, grupoVersion: elegido });
  }
}

export class Sincronizador {
  private cola: Promise<void> = Promise.resolve();
  private soltar: (() => void) | null = null;
  private alDia = false;
  private cerrado = false;
  private rechazadas = new Map<string, Cancion | undefined>();
  private fase: Fase = 'conectando';

  constructor(
    private readonly almacen: Almacen,
    private readonly nube: Nube,
    private readonly alCambiar: (e: Estado) => void = () => {},
    /** Se guardaron dos versiones de estos temas porque cambiaron en dos dispositivos. */
    private readonly alDuplicar: (titulos: string[]) => void = () => {},
  ) {}

  /** Empieza, o vuelve a intentar después de un error. */
  conectar(): void {
    if (this.cerrado) return;
    this.soltar?.();
    this.alDia = false;
    this.pasarA('conectando');
    this.soltar = this.nube.escuchar(
      Math.max(0, this.almacen.sello() - SOLAPE),
      (lote) => void this.enFila(() => this.recibirLote(lote)),
      (e) => this.fallo(e),
    );
  }

  /** Cambió algo en este dispositivo. */
  subir(): Promise<void> {
    this.pasarA(this.fase);
    return this.enFila(() => this.subirPendientes());
  }

  cerrar(): void {
    this.cerrado = true;
    this.soltar?.();
    this.soltar = null;
  }

  /** Espera a que termine lo que está en marcha. */
  async tranquilo(): Promise<void> {
    let vista;
    do {
      vista = this.cola;
      await vista;
    } while (vista !== this.cola);
  }

  private enFila(tarea: () => Promise<void>): Promise<void> {
    this.cola = this.cola.then(async () => {
      if (this.cerrado) return;
      try {
        await tarea();
      } catch (e) {
        this.fallo(e);
      }
    });
    return this.cola;
  }

  private fallo(e: unknown): void {
    const fase = faseDelError(e);
    if (fase === 'error') console.error('Sincronización', e);
    this.pasarA(fase);
  }

  private pasarA(fase: Fase): void {
    if (this.cerrado) return;
    this.fase = fase;
    const porSubir = pendientes(this.almacen).length;
    this.alCambiar({ fase, pendientes: porSubir, rechazadas: this.rechazadas.size });
  }

  private async recibirLote({ remotas, sello, alDia }: Lote): Promise<void> {
    await this.incorporar(remotas, Math.max(sello, this.almacen.sello()));
    if (!alDia) return;
    this.alDia = true;
    await this.subirPendientes();
  }

  private async incorporar(remotas: Remota[], sello?: number, manda = false): Promise<void> {
    if (!remotas.length) return;
    const t = new Trabajo(this.almacen);
    for (const r of remotas) recibir(r, t, manda);
    await this.almacen.aplicar({ ...t.resultado(), sello });
    if (t.duplicadas.length) this.alDuplicar(t.duplicadas);
  }

  private async subirPendientes(): Promise<void> {
    // Antes de subir hay que saber qué hay en la nube, para no duplicar
    if (!this.alDia) return;
    for (;;) {
      const faltan = pendientes(this.almacen).filter(
        (id) => !this.rechazadas.has(id) || this.rechazadas.get(id) !== this.almacen.canciones().get(id),
      );
      if (!faltan.length || this.cerrado) break;
      this.pasarA('subiendo');
      const otras: Remota[] = [];
      const metas: Meta[] = [];
      let error: unknown = null;
      await Promise.all(
        faltan.slice(0, DE_A).map(async (id) => {
          const c = this.almacen.canciones().get(id);
          const contenido = c ? contenidoDe(c) : null;
          try {
            const r = await this.nube.subir(id, contenido, this.almacen.metas().get(id)?.rev ?? 0);
            if ('otra' in r) otras.push(r.otra);
            else metas.push({ id, rev: r.rev, base: contenido });
            this.rechazadas.delete(id);
          } catch (e) {
            if (esRechazo(e)) this.rechazadas.set(id, c);
            else error = e;
          }
        }),
      );
      if (metas.length) await this.almacen.aplicar({ canciones: [], quitar: [], metas });
      await this.incorporar(otras, undefined, true);
      if (error) throw error;
    }
    this.pasarA('al-dia');
  }
}
