/** Guardar todo en un archivo y recuperarlo, sin duplicar ni pisar sin avisar. */
import type { Descartado, Duda } from '../importar/importar';
import { normalizar } from '../util/texto';
import { limpiarDominio, ponerSitiosAlDia, type Ajustes, type Sitio } from './ajustes';
import { nuevoId, type Cancion, type Lista } from './tipos';

/** El tamaño mínimo de letra no va: es de cada dispositivo. */
export type AjustesGuardados = Omit<Ajustes, 'letraMinima'>;

export interface Respaldo {
  app: 'cancionero';
  /** La 1 tenía solo canciones. Se sigue pudiendo recuperar. */
  version: 2;
  fecha: string;
  canciones: Cancion[];
  listas: Lista[];
  ajustes: AjustesGuardados | null;
}

export function crearRespaldo(canciones: Cancion[], listas: Lista[], a: Ajustes, ahora = new Date()): Respaldo {
  return {
    app: 'cancionero',
    version: 2,
    fecha: ahora.toISOString(),
    canciones: canciones.filter((c) => c.borrada === null),
    listas: listas.filter((l) => l.borrada === null),
    ajustes: { formato: a.formato, tema: a.tema, sitios: a.sitios, resumir: a.resumir },
  };
}

/** Cuántas canciones y listas cambiaron desde esa hora. */
export const cambiosDesde = (hora: number, cosas: Pick<Cancion | Lista, 'actualizada' | 'borrada'>[]): number =>
  cosas.filter((x) => x.borrada === null && x.actualizada > hora).length;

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
    rasgueo: texto(o.rasgueo).slice(0, 200),
    preferida: Math.max(0, numero(o.preferida)),
  };
}

export function sanearLista(v: unknown): Lista | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.temas)) return null;
  const ahora = Date.now();
  return {
    id: texto(o.id) || nuevoId(),
    nombre: texto(o.nombre).slice(0, 100),
    dia: /^\d{4}-\d\d-\d\d$/.test(texto(o.dia)) ? texto(o.dia) : '',
    temas: [...new Set(o.temas.filter((t): t is string => typeof t === 'string' && t !== ''))],
    creada: numero(o.creada) || ahora,
    actualizada: numero(o.actualizada) || ahora,
    borrada: numero(o.borrada) || null,
  };
}

function sanearAjustes(v: unknown): AjustesGuardados | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const formato = (o.formato ?? {}) as Record<string, unknown>;
  const sitios = (Array.isArray(o.sitios) ? o.sitios : []).flatMap((s: unknown): Sitio[] => {
    const x = (s ?? {}) as Record<string, unknown>;
    const nombre = texto(x.nombre).slice(0, 60);
    const dominio = limpiarDominio(texto(x.dominio));
    // Sin dirección solo puede ser "Toda la web"
    if (!texto(x.id) || !nombre || (!dominio && x.id !== 'web')) return [];
    return [{ id: texto(x.id), nombre, dominio, activo: x.activo === true }];
  });
  return {
    formato: {
      cifrado: formato.cifrado === 'americano' ? 'americano' : 'latino',
      alteraciones: formato.alteraciones === 'bemoles' ? 'bemoles' : 'sostenidos',
    },
    tema: o.tema === 'oscuro' ? 'oscuro' : 'claro',
    sitios: ponerSitiosAlDia(sitios.length ? sitios : undefined),
    resumir: o.resumir === true,
  };
}

export function leerRespaldo(contenido: string): Respaldo {
  let datos: unknown;
  try {
    datos = JSON.parse(contenido);
  } catch {
    throw new Error('Ese archivo no es un respaldo de Cancionero o está dañado.');
  }
  const r = datos as (Partial<Omit<Respaldo, 'version'>> & { version?: number }) | null;
  if (r?.app !== 'cancionero' || !Array.isArray(r.canciones)) throw new Error('Ese archivo no es un respaldo de Cancionero.');
  if (r.version !== 1 && r.version !== 2) throw new Error('Este respaldo es de una versión más nueva de la app. Actualizá Cancionero y probá de nuevo.');
  return {
    app: 'cancionero',
    version: 2,
    fecha: texto(r.fecha),
    canciones: r.canciones.flatMap((c) => sanear(c) ?? []).map((c) => ({ ...c, borrada: null })),
    listas: (Array.isArray(r.listas) ? r.listas : []).flatMap((l) => sanearLista(l) ?? []).map((l) => ({ ...l, borrada: null })),
    ajustes: sanearAjustes(r.ajustes),
  };
}

export interface Comparacion {
  /** No están en este dispositivo, o están en la papelera. */
  nuevas: Cancion[];
  iguales: number;
  /** Es la misma canción, pero con cambios. */
  distintas: { mia: Cancion; delRespaldo: Cancion }[];
}

export interface ComparacionDeListas {
  nuevas: Lista[];
  iguales: number;
  distintas: { mia: Lista; delRespaldo: Lista }[];
}

const contenido = (c: Cancion) =>
  JSON.stringify([c.titulo, c.artista, c.cuerpo, c.tono, c.cejilla, c.enlace, c.notas, c.rasgueo]);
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

export function compararListas(actuales: Lista[], respaldo: Respaldo): ComparacionDeListas {
  const vivas = actuales.filter((l) => l.borrada === null);
  const porId = new Map(vivas.map((l) => [l.id, l]));
  const deAdentro = (l: Lista) => JSON.stringify([l.nombre, l.dia, l.temas]);
  const contenidos = new Set(vivas.map(deAdentro));
  const r: ComparacionDeListas = { nuevas: [], iguales: 0, distintas: [] };
  for (const l of respaldo.listas) {
    const mia = porId.get(l.id);
    const copia = { ...l, nombre: nombreDeCopia(l), dia: '' };
    // También es igual si ya se trajo antes con "Conservar las dos versiones"
    if (contenidos.has(deAdentro(l)) || (mia && contenidos.has(deAdentro(copia)))) r.iguales++;
    else if (mia) r.distintas.push({ mia, delRespaldo: l });
    else r.nuevas.push(l);
  }
  return r;
}

const nombreDeCopia = (l: Lista): string => `${l.nombre || `Lista del ${l.dia.split('-').reverse().join('/')}`} (del respaldo)`;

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

export function resolverListas(c: ComparacionDeListas, eleccion: Eleccion): Lista[] {
  const deDistintas =
    eleccion === 'mias'
      ? []
      : c.distintas.map(({ delRespaldo }) =>
          eleccion === 'respaldo' ? delRespaldo : { ...delRespaldo, id: nuevoId(), nombre: nombreDeCopia(delRespaldo), dia: '' },
        );
  return [...c.nuevas, ...deDistintas];
}
