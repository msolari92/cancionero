/** Guardar todo en un archivo y recuperarlo, sin duplicar ni pisar sin avisar. */
import type { Descartado, Duda } from '../importar/importar';
import { normalizar } from '../util/texto';
import { nuevoId, type Cancion } from './tipos';

export interface Respaldo {
  app: 'cancionero';
  version: 1;
  fecha: string;
  canciones: Cancion[];
}

export function crearRespaldo(canciones: Cancion[], ahora = new Date()): Respaldo {
  return { app: 'cancionero', version: 1, fecha: ahora.toISOString(), canciones: canciones.filter((c) => c.borrada === null) };
}

export function nombreDeArchivo(ahora = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `cancionero-respaldo-${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}.json`;
}

const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const DUDAS: Duda[] = ['titulo', 'artista', 'acordes', 'sin-acordes'];

/** Lo que viene de un archivo o de la nube puede estar incompleto: se toma solo lo que tiene la forma esperada. */
export function sanear(v: unknown): Cancion | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!texto(o.cuerpo) && !texto(o.titulo)) return null;
  const id = texto(o.id) || nuevoId();
  return {
    id,
    grupoVersion: texto(o.grupoVersion) || id,
    titulo: texto(o.titulo) || 'Canción sin título',
    artista: texto(o.artista),
    cuerpo: texto(o.cuerpo),
    textoOriginal: texto(o.textoOriginal),
    descartado: Array.isArray(o.descartado)
      ? (o.descartado as Descartado[]).filter((d) => d && texto(d.texto) && ['antes', 'medio', 'despues'].includes(d.donde))
      : [],
    tono: texto(o.tono),
    cejilla: Math.min(12, Math.max(0, Math.round(numero(o.cejilla)))),
    enlace: /^https?:\/\//.test(texto(o.enlace)) ? texto(o.enlace) : '',
    notas: texto(o.notas),
    revisar: Array.isArray(o.revisar) ? DUDAS.filter((d) => (o.revisar as unknown[]).includes(d)) : [],
    favorita: o.favorita === true,
    creada: numero(o.creada) || Date.now(),
    actualizada: numero(o.actualizada) || Date.now(),
    tocada: numero(o.tocada),
    borrada: numero(o.borrada) || null,
    semitonos: Math.round(numero(o.semitonos)) % 12,
    cejillaUso: o.cejillaUso === null || o.cejillaUso === undefined ? null : Math.min(12, Math.max(0, Math.round(numero(o.cejillaUso)))),
    velocidad: Math.min(30, Math.max(0, Math.round(numero(o.velocidad)))),
  };
}

export function leerRespaldo(contenido: string): Respaldo {
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    throw new Error('Ese archivo no es un respaldo de Cancionero o está dañado.');
  }
  const r = datos as Partial<Respaldo> | null;
  if (r?.app !== 'cancionero' || !Array.isArray(r.canciones)) throw new Error('Ese archivo no es un respaldo de Cancionero.');
  if (r.version !== 1) throw new Error('Este respaldo es de una versión más nueva de la app. Actualizá Cancionero y probá de nuevo.');
  return { app: 'cancionero', version: 1, fecha: texto(r.fecha), canciones: r.canciones.flatMap((c) => sanear(c) ?? []).map((c) => ({ ...c, borrada: null })) };
}

export interface Comparacion {
  /** No están en este dispositivo, o están en la papelera. */
  nuevas: Cancion[];
  iguales: number;
  /** Es la misma canción, pero con cambios. */
  distintas: { mia: Cancion; delRespaldo: Cancion }[];
}

const contenido = (c: Cancion) =>
  JSON.stringify([c.titulo, c.artista, c.cuerpo, c.tono, c.cejilla, c.enlace, c.notas]);
const tema = (c: Cancion) => `${normalizar(c.titulo)}|${normalizar(c.artista)}|${c.cuerpo}`;

export function compararRespaldo(actuales: Cancion[], respaldo: Respaldo): Comparacion {
  const porId = new Map(actuales.map((c) => [c.id, c]));
  const vivas = actuales.filter((c) => c.borrada === null);
  const temas = new Set(vivas.map(tema));
  const contenidos = new Set(vivas.map(contenido));
  const r: Comparacion = { nuevas: [], iguales: 0, distintas: [] };
  for (const c of respaldo.canciones) {
    const mia = porId.get(c.id);
    if (mia && mia.borrada === null) {
      // También es igual si ya se trajo antes con "Conservar las dos versiones"
      if (contenidos.has(contenido(c))) r.iguales++;
      else r.distintas.push({ mia, delRespaldo: c });
    } else if (temas.has(tema(c))) r.iguales++;
    else r.nuevas.push(c);
  }
  return r;
}

export type Eleccion = 'las-dos' | 'respaldo' | 'mias';

/** Las canciones que hay que guardar según lo que se eligió para las distintas. */
export function resolverRespaldo(c: Comparacion, eleccion: Eleccion): Cancion[] {
  const deDistintas =
    eleccion === 'mias'
      ? []
      : c.distintas.map(({ mia, delRespaldo }) =>
          eleccion === 'respaldo' ? delRespaldo : { ...delRespaldo, id: nuevoId(), grupoVersion: mia.grupoVersion },
        );
  return [...c.nuevas, ...deDistintas];
}
