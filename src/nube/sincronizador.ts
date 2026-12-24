/**
 * Mantiene iguales las canciones (o las listas) de este dispositivo y las de la nube.
 *
 * Todo se guarda primero acá. De cada una se recuerda cómo estaba la última vez que coincidió con la nube
 * (`base`) y qué número de cambio tenía (`rev`). Lo que difiere de la base está pendiente de subir.
 * La nube solo acepta un cambio hecho sobre el último: si otro dispositivo se adelantó, se combinan.
 *
 * Lo propio de las canciones está en canciones.ts y lo de las listas en combinarListas.ts.
 * No sabe nada de Firebase ni de pantallas, así se puede probar entero.
 */
export interface Cosa {
  id: string;
}
interface Fondo {
  borrada: number | null;
}

export interface Meta<C> {
  id: string;
  rev: number;
  base: C | null;
  /** Se borró para siempre en este dispositivo y falta avisarle a la nube. */
  borrar?: boolean;
}

export interface Remota<C> {
  id: string;
  rev: number;
  /** Null: se borró para siempre. */
  contenido: C | null;
}

export interface Lote<C> {
  remotas: Remota<C>[];
  /** Hora de la nube del último cambio recibido. */
  sello: number;
  /** La nube confirmó que no hay nada más nuevo. */
  alDia: boolean;
}

export interface Nube<C> {
  escuchar(desde: number, alLlegar: (l: Lote<C>) => void, alFallar: (e: unknown) => void): () => void;
  /** Escribe solo si la nube sigue en `rev`. Si no, devuelve lo que hay. */
  subir(id: string, contenido: C | null, rev: number): Promise<{ rev: number } | { otra: Remota<C> }>;
}

export interface Almacen<T, C> {
  cosas(): ReadonlyMap<string, T>;
  metas(): ReadonlyMap<string, Meta<C>>;
  sello(): number;
  /** Cambia la memoria en el acto y después guarda en el dispositivo. */
  aplicar(c: { poner: T[]; quitar: string[]; metas: Meta<C>[]; sello?: number }): Promise<void>;
}

/** Lo que cambia entre una canción y una lista. `C` es lo que se comparte; `T`, eso más lo propio del dispositivo. */
export interface Clase<T extends Cosa, C> {
  contenidoDe(x: T): C;
  /** Compara solo lo que se comparte. */
  iguales(a: C, b: C): boolean;
  /** Lo que cambió no alcanza para rescatar algo que se borró para siempre. */
  mismoFondo(a: C, b: C): boolean;
  armar(id: string, c: C, antes?: T): T;
  /** Cambió acá y en la nube. */
  juntar(local: T, base: C | null, remota: C, t: Trabajo<T, C>): void;
  /** Llegó una que acá no estaba. */
  estrenar(id: string, llega: C, t: Trabajo<T, C>): void;
}

export type Fase = 'conectando' | 'subiendo' | 'al-dia' | 'sin-conexion' | 'sin-permiso' | 'sin-cupo' | 'error';

export interface Estado {
  fase: Fase;
  pendientes: number;
  /** Las que la nube no aceptó, por ejemplo por ser demasiado largas. */
  rechazadas: number;
}

/** Se vuelve a pedir un poco de lo ya visto, por si dos dispositivos escribieron casi a la vez. */
const SOLAPE = 2 * 60 * 1000;
const DE_A = 10;

function pendientes<T extends C & Cosa, C>(clase: Clase<T, C>, a: Almacen<T, C>): string[] {
  const ids: string[] = [];
  for (const c of a.cosas().values()) {
    const base = a.metas().get(c.id)?.base;
    if (!base || !clase.iguales(c, base)) ids.push(c.id);
  }
  for (const m of a.metas().values()) if (m.borrar && !a.cosas().has(m.id)) ids.push(m.id);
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
export class Trabajo<T extends Cosa, C> {
  readonly cosas: Map<string, T>;
  readonly metas: Map<string, Meta<C>>;
  private cambiadas = new Set<string>();
  private conMeta = new Set<string>();
  readonly duplicadas: string[] = [];
  readonly reemplazos: [viejo: string, nuevo: string][] = [];

  constructor(a: Almacen<T, C>) {
    this.cosas = new Map(a.cosas());
    this.metas = new Map(a.metas());
  }
  poner(c: T): void {
    this.cosas.set(c.id, c);
    this.cambiadas.add(c.id);
  }
  quitar(id: string): void {
    this.cosas.delete(id);
    this.cambiadas.add(id);
  }
  anotar(m: Meta<C>): void {
    this.metas.set(m.id, m);
    this.conMeta.add(m.id);
  }
  resultado() {
    const ids = [...this.cambiadas];
    return {
      poner: ids.flatMap((id) => this.cosas.get(id) ?? []),
      quitar: ids.filter((id) => !this.cosas.has(id)),
      metas: [...this.conMeta].map((id) => this.metas.get(id)!),
    };
  }
}

/** `manda`: la nube rechazó un cambio y esto es lo que tiene, aunque su número sea más bajo (por ejemplo, si se vació). */
function recibir<T extends C & Cosa, C extends Fondo>(clase: Clase<T, C>, r: Remota<C>, t: Trabajo<T, C>, manda: boolean): void {
  const meta = t.metas.get(r.id);
  if (meta && r.rev <= meta.rev && !manda) return;
  const local = t.cosas.get(r.id);
  const alDia: Meta<C> = { id: r.id, rev: r.rev, base: r.contenido };

  if (!r.contenido) {
    // Se borró para siempre en otro lado. Si acá tenía cambios sin subir, se conserva y vuelve a la nube
    const sinCambios = meta?.base && local && clase.iguales(local, meta.base);
    if (local && (sinCambios || local.borrada !== null)) t.quitar(r.id);
    t.anotar(alDia);
    return;
  }
  if (local) {
    if (clase.iguales(local, r.contenido) || (meta?.base && clase.iguales(local, meta.base))) {
      if (!clase.iguales(local, r.contenido)) t.poner(clase.armar(r.id, r.contenido, local));
    } else clase.juntar(local, meta?.base ?? null, r.contenido, t);
    t.anotar(alDia);
    return;
  }
  if (meta?.borrar && meta.base && clase.mismoFondo(meta.base, r.contenido)) {
    // Acá se borró para siempre y en el otro lado no se corrigió nada importante
    t.anotar({ ...alDia, borrar: true });
    return;
  }
  clase.estrenar(r.id, r.contenido, t);
  t.anotar(alDia);
}

export class Sincronizador<T extends C & Cosa, C extends Fondo> {
  private cola: Promise<void> = Promise.resolve();
  private soltar: (() => void) | null = null;
  private alDia = false;
  private cerrado = false;
  private rechazadas = new Map<string, T | undefined>();
  private fase: Fase = 'conectando';

  constructor(
    private readonly clase: Clase<T, C>,
    private readonly almacen: Almacen<T, C>,
    private readonly nube: Nube<C>,
    private readonly alCambiar: (e: Estado) => void = () => {},
    /** Se guardaron dos versiones de estos temas porque cambiaron en dos dispositivos. */
    private readonly alDuplicar: (titulos: string[]) => void = () => {},
    /** La misma, traída en dos dispositivos, quedó con el nombre interno de la que ya estaba en la nube. */
    private readonly alReemplazar: (cambios: [viejo: string, nuevo: string][]) => void = () => {},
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
    const porSubir = pendientes(this.clase, this.almacen).length;
    this.alCambiar({ fase, pendientes: porSubir, rechazadas: this.rechazadas.size });
  }

  private async recibirLote({ remotas, sello, alDia }: Lote<C>): Promise<void> {
    await this.incorporar(remotas, Math.max(sello, this.almacen.sello()));
    if (!alDia) return;
    this.alDia = true;
    await this.subirPendientes();
  }

  private async incorporar(remotas: Remota<C>[], sello?: number, manda = false): Promise<void> {
    if (!remotas.length) return;
    const t = new Trabajo<T, C>(this.almacen);
    for (const r of remotas) recibir(this.clase, r, t, manda);
    await this.almacen.aplicar({ ...t.resultado(), sello });
    if (t.reemplazos.length) this.alReemplazar(t.reemplazos);
    if (t.duplicadas.length) this.alDuplicar(t.duplicadas);
  }

  private async subirPendientes(): Promise<void> {
    // Antes de subir hay que saber qué hay en la nube, para no duplicar
    if (!this.alDia) return;
    for (;;) {
      const faltan = pendientes(this.clase, this.almacen).filter(
        (id) => !this.rechazadas.has(id) || this.rechazadas.get(id) !== this.almacen.cosas().get(id),
      );
      if (!faltan.length || this.cerrado) break;
      this.pasarA('subiendo');
      const otras: Remota<C>[] = [];
      const metas: Meta<C>[] = [];
      let error: unknown = null;
      await Promise.all(
        faltan.slice(0, DE_A).map(async (id) => {
          const c = this.almacen.cosas().get(id);
          const contenido = c ? this.clase.contenidoDe(c) : null;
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
      if (metas.length) await this.almacen.aplicar({ poner: [], quitar: [], metas });
      await this.incorporar(otras, undefined, true);
      if (error) throw error;
    }
    this.pasarA('al-dia');
  }
}
