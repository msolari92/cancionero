/**
 * El "cuerpo" de una canción es texto simple, fácil de guardar, sincronizar y corregir:
 *
 *   {Estribillo}
 *   [FA]Quedate un rato [SOL]más
 *
 * El acorde va entre corchetes justo antes de la letra donde suena. Las secciones van entre llaves.
 * Las tablaturas quedan tal cual. Los comentarios de quien escribió los acordes empiezan con "> ".
 */
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';

export interface Marca {
  /** Posición en la letra, contando desde 0. */
  col: number;
  /** El acorde tal como se guardó, o una nota breve como "x2". */
  texto: string;
  /** Copiado de otra parte parecida: no está en la letra guardada. */
  propuesto?: boolean;
}

export type Linea =
  | { tipo: 'vacia' }
  | { tipo: 'seccion'; texto: string }
  | { tipo: 'tab'; texto: string }
  /** Explicación de quien pasó los acordes ("el riff va así"): no es letra y no lleva acordes. */
  | { tipo: 'comentario'; texto: string }
  | { tipo: 'acordes'; texto: string; marcas: Marca[] }
  | { tipo: 'letra'; texto: string; marcas: Marca[] };

const NOTA_SUELTA =
  /^(?:[()]|\|+:?|:?\|+|[-–—]+>?|\/+|%|\.{2,}|…|\*+|~+|>+|→|:|,|\+|x|\(?x\s?\d+\)?|\(?\d+\s?x\)?|\(?\d+|\(?bis\)?|\(?n\.?\s?c\.?\)?|\(?veces\)?)$/i;

/** Marcas que acompañan a los acordes sin serlo: "|", "x2", "(bis)". */
export function esNotaSuelta(texto: string): boolean {
  return NOTA_SUELTA.test(texto);
}

export function esTablatura(linea: string): boolean {
  const m = /^\s*(?:(?:mi|si|sol|re|la|[eadgb])[#b]?\d?)?\s*([|:\][)]{0,2}.*)$/i.exec(linea);
  if (!m) return false;
  const resto = m[1]!.trim().replace(/\s*\(?x?\d*\)?$/i, '');
  if (resto.length < 6) return false;
  const guiones = (resto.match(/-/g) ?? []).length;
  if (guiones < 4 || !/[|\d]/.test(resto)) return false;
  const propios = (resto.match(/[-\d|hpbrsx/\\~()^*=:.\s]/gi) ?? []).length;
  return propios / resto.length >= 0.9 && guiones / resto.length >= 0.3;
}

export function escribirLinea(texto: string, marcas: Marca[]): string {
  let completo = texto;
  let salida = '';
  let desde = 0;
  for (const m of [...marcas].sort((a, b) => a.col - b.col)) {
    if (m.col > completo.length) completo = completo.padEnd(m.col);
    salida += `${completo.slice(desde, m.col)}[${m.texto}]`;
    desde = m.col;
  }
  return salida + completo.slice(desde);
}

export function escribirCuerpo(lineas: Linea[]): string {
  return lineas
    .map((l) => {
      switch (l.tipo) {
        case 'vacia':
          return '';
        case 'seccion':
          return `{${l.texto}}`;
        case 'tab':
          return l.texto;
        case 'comentario':
          return `> ${l.texto}`.trimEnd();
        default:
          return escribirLinea(l.texto, l.marcas).trimEnd();
      }
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

export function leerLinea(cruda: string): Linea {
  const linea = cruda.trimEnd();
  if (!linea.trim()) return { tipo: 'vacia' };
  const seccion = /^\s*\{([^{}]+)\}$/.exec(linea);
  if (seccion) return { tipo: 'seccion', texto: seccion[1]!.trim() };
  if (esTablatura(linea)) return { tipo: 'tab', texto: linea };
  const comentario = /^\s*>\s?(.*)$/.exec(linea);
  if (comentario) return { tipo: 'comentario', texto: comentario[1]!.trim() };

  let texto = '';
  const marcas: Marca[] = [];
  let desde = 0;
  for (const m of linea.matchAll(/\[([^[\]]{1,24})\]/g)) {
    texto += linea.slice(desde, m.index);
    marcas.push({ col: texto.length, texto: m[1]!.trim() });
    desde = m.index + m[0].length;
  }
  texto = (texto + linea.slice(desde)).trimEnd();
  const soloAcordes = marcas.length > 0 && texto.split(/\s+/).every((p) => !p || esNotaSuelta(p));
  return { tipo: soloAcordes ? 'acordes' : 'letra', texto, marcas };
}

export function leerCuerpo(cuerpo: string): Linea[] {
  return cuerpo.split(/\r?\n/).map(leerLinea);
}

/** Reescribe todos los acordes del cuerpo en el formato elegido, sin mover ninguno. */
export function convertirCuerpo(cuerpo: string, formato: FormatoAcordes): string {
  return cuerpo
    .split('\n')
    .map((l) =>
      esTablatura(l)
        ? l
        : l.replace(/\[([^[\]]{1,24})\]/g, (_, acorde: string) => `[${convertirAcorde(acorde.trim(), formato)}]`),
    )
    .join('\n');
}

/** Solo la letra, para buscar. */
export function soloLetra(cuerpo: string): string {
  return leerCuerpo(cuerpo)
    .flatMap((l) => (l.tipo === 'letra' ? [l.texto] : []))
    .join('\n');
}
