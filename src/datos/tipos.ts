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
}

export function nuevoId(): string {
  return crypto.randomUUID();
}
