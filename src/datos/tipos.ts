import type { Descartado, Duda } from '../importar/importar';

export interface Cancion {
  id: string;
  /** Las versiones del mismo tema comparten este valor. */
  grupoVersion: string;
  titulo: string;
  artista: string;
  /** Letra con acordes, en el formato que explica src/cancion/cuerpo.ts */
  cuerpo: string;
  /** Lo que se pegó, sin tocar. */
  textoOriginal: string;
  descartado: Descartado[];
  tono: string;
  cejilla: number;
  enlace: string;
  notas: string;
  revisar: Duda[];
  favorita: boolean;
  creada: number;
  actualizada: number;
  /** Última vez que se abrió para tocar. */
  tocada: number;
  /** Cuándo fue a la papelera, o null. */
  borrada: number | null;
  /** Cuántos semitonos se subió (o bajó) para tocarla: cambia lo que suena. */
  semitonos: number;
  /** Cejilla con la que se toca, o null para usar la que dice la canción. Los acordes se acomodan para que suene igual. */
  cejillaUso: number | null;
  /** Velocidad del scroll automático, de 1 a 30, o 0 si nunca se eligió. */
  velocidad: number;
  /** Cómo se rasguea: "↓ ↓↑ ↑↓↑". Se ve arriba de la letra. */
  rasgueo: string;
  /** Cuándo se eligió como la preferida entre las versiones del tema, o 0. Manda la última elegida. */
  preferida: number;
}

type AlTocar = Pick<Cancion, 'semitonos' | 'cejillaUso' | 'velocidad' | 'rasgueo' | 'preferida'>;

/** Las canciones guardadas antes de que existieran los datos de cómo se toca, los toman con su valor inicial. */
export function completar<T extends object>(c: T): Omit<T, keyof AlTocar> & AlTocar {
  const o = c as Partial<AlTocar>;
  return {
    ...c,
    semitonos: o.semitonos ?? 0,
    cejillaUso: o.cejillaUso ?? null,
    velocidad: o.velocidad ?? 0,
    rasgueo: o.rasgueo ?? '',
    preferida: o.preferida ?? 0,
  };
}

/** Una lista de temas para tocar seguidos. */
export interface Lista {
  id: string;
  /** Vacío si es la lista de un día y no se le puso nombre. */
  nombre: string;
  /** "2027-01-05" si nació como la lista de ese día. */
  dia: string;
  /** Identificadores de canciones, en el orden en que se tocan. */
  temas: string[];
  creada: number;
  actualizada: number;
  /** Cuándo fue a la papelera, o null. */
  borrada: number | null;
}

/** Cuánto hay que correr los acordes escritos para mostrar los que se tocan. */
export function corrimiento(c: Pick<Cancion, 'semitonos' | 'cejilla' | 'cejillaUso'>): number {
  return c.semitonos + c.cejilla - (c.cejillaUso ?? c.cejilla);
}

export function nuevoId(): string {
  return crypto.randomUUID();
}
