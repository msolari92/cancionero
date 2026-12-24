/** Qué hacer cuando la misma canción cambió en este dispositivo y en otro. Nunca se pierde una corrección. */
import { nuevoId, type Cancion } from '../datos/tipos';
import { normalizar } from '../util/texto';

/** Lo que se comparte entre dispositivos. Cuándo se tocó por última vez es de cada uno. */
export type Contenido = Omit<Cancion, 'id' | 'tocada'>;

type Campo = keyof Contenido;

/** Si cambian en los dos lados, se conservan las dos versiones. */
const IMPORTANTES: Campo[] = ['titulo', 'artista', 'cuerpo', 'tono', 'cejilla'];
/** Si cambian en los dos lados, alcanza con quedarse con el cambio más nuevo. */
const OTROS: Campo[] = [
  'grupoVersion', 'textoOriginal', 'descartado', 'enlace', 'notas', 'revisar', 'favorita', 'creada', 'actualizada', 'borrada',
  'semitonos', 'cejillaUso', 'velocidad', 'rasgueo', 'preferida',
];
const CAMPOS = [...IMPORTANTES, ...OTROS];

const mismo = (a: unknown, b: unknown): boolean =>
  a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

export function contenidoDe(c: Cancion): Contenido {
  return Object.fromEntries(CAMPOS.map((k) => [k, c[k]])) as Contenido;
}

/** Compara solo lo que se comparte: sirve igual para canciones enteras. */
export function iguales(a: Contenido, b: Contenido, campos: Campo[] = CAMPOS): boolean {
  return campos.every((k) => mismo(a[k], b[k]));
}

export const mismaMusica = (a: Contenido, b: Contenido): boolean => iguales(a, b, IMPORTANTES);

/** El mismo tema, aunque a una le falte el artista. */
export function mismoTema(a: Pick<Cancion, 'titulo' | 'artista'>, b: Pick<Cancion, 'titulo' | 'artista'>): boolean {
  const x = normalizar(a.artista);
  const y = normalizar(b.artista);
  return normalizar(a.titulo) === normalizar(b.titulo) && (x === y || !x || !y);
}

export interface Combinada {
  contenido: Contenido;
  /** Lo de este dispositivo, si no se pudo juntar: queda como otra versión del tema. */
  copia: Contenido | null;
}

/**
 * Junta los dos cambios campo por campo mirando cómo era la canción antes (`base`).
 * Si los dos tocaron la letra o los acordes, se queda lo de la nube y lo local pasa a ser otra versión.
 */
export function combinar(local: Contenido, base: Contenido | null, remota: Contenido): Combinada {
  const masNueva = local.actualizada >= remota.actualizada ? local : remota;
  const cambio = (c: Contenido, k: Campo) => !base || !mismo(c[k], base[k]);
  const elegir = <K extends Campo>(k: K): Contenido[K] => {
    if (mismo(local[k], remota[k]) || !cambio(remota, k)) return local[k];
    return cambio(local, k) ? masNueva[k] : remota[k];
  };
  const contenido = Object.fromEntries(CAMPOS.map((k) => [k, elegir(k)])) as Contenido;

  contenido.actualizada = Math.max(local.actualizada, remota.actualizada);
  contenido.creada = Math.min(local.creada, remota.creada);
  if (local.grupoVersion !== remota.grupoVersion && cambio(local, 'grupoVersion') && cambio(remota, 'grupoVersion')) {
    contenido.grupoVersion = [local.grupoVersion, remota.grupoVersion].sort()[0]!;
  }
  if (local.notas !== remota.notas && cambio(local, 'notas') && cambio(remota, 'notas')) {
    contenido.notas = [remota.notas, local.notas].filter(Boolean).join('\n\n');
  }

  const choca = IMPORTANTES.some((k) => !mismo(local[k], remota[k]) && cambio(local, k) && cambio(remota, k));
  const corrigio = (c: Contenido) => IMPORTANTES.some((k) => cambio(c, k));
  // Si en un lado se borró y en el otro se corrigió, gana la corrección
  if (base && contenido.borrada !== null) {
    if ((remota.borrada === null && corrigio(remota)) || (local.borrada === null && corrigio(local))) contenido.borrada = null;
  }
  if (!choca) return { contenido, copia: null };
  for (const k of IMPORTANTES) Object.assign(contenido, { [k]: remota[k] });
  return { contenido, copia: { ...local, grupoVersion: contenido.grupoVersion } };
}

export const aCancion = (id: string, c: Contenido, tocada = 0): Cancion => ({ ...c, id, tocada });
export const otraVersion = (c: Contenido): Cancion => aCancion(nuevoId(), c);
