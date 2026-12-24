/**
 * Quien pasa los acordes a veces escribe adentro de la canción: "esta es la figura de la intro",
 * "el riff se toca muteando", "y repite hasta el final". No es letra: se marca como comentario
 * para que se vea aparte, no reciba acordes y no se confunda con una estrofa.
 */
import { normalizar } from '../util/texto';
import type { LineaDetectada } from './detectarLineas';
import { esDescartable } from './limpiarPagina';

/** Palabras de músico: en una letra casi nunca aparecen. Valen 2 puntos. */
const FUERTES = new RegExp(
  '\\b(?:' +
    [
      'arpegios?', 'riffs?', 'tablaturas?', 'tabs?', 'punteos?', 'rasgueos?', 'rasguidos?', 'rasguea\\w*', 'mute\\w*',
      'palm mute', 'trastes?', 'cejilla', 'capo(?:traste)?', 'acordes?', 'afinacion', 'compas', 'compases', 'desplegad[oa]s?',
      'aclaracion', 'intro', 'outro', 'se repite', 'repite', 'repetir', 'repeticion', 'hasta el final', 'de oido',
      'saludos', 'les sirva', 'te sirva', 'corrijan', 'version', 'misma base', 'esta base', 'la base', 'bpm',
      'estribillo', 'estrofa', 'puente', '\\d+ veces', 'sigue el solo', 'el solo de guitarra',
    ].join('|') +
    ')\\b',
  'g',
);

/** Palabras que en un comentario son comunes, pero también pueden estar en una letra. Valen 1 punto. */
const DEBILES = new RegExp(
  '\\b(?:' +
    [
      'parte', 'partes', 'figura', 'cuerdas?', 'bajo', 'guitarra', 'notas?', 'dedos?', 'pua', 'toca', 'tocar', 'tocan',
      'tocando', 'toco', 'tocamos', 'luego', 'aca', 'aqui', 'sigue', 'siguiente', 'cierra', 'hace', 'similar', 'el solo',
      'base', 'tono', 'mismo', 'misma', 'final', 'principal', 'segunda', 'primera',
    ].join('|') +
    ')\\b',
  'g',
);

/** "un LAm", "un G", "el Do": hablar de un acorde, no cantarlo. */
const ACORDE_NOMBRADO =
  /(?:^|\s)(?:[Uu]n|[Ee]l|[Ee]n|[Cc]on|[Dd]el?|[Aa]l|[Yy]|[Oo])\s+(?:[A-G][#b]?(?:m|7|m7|maj7|sus[24]?|dim|5)?|(?:DO|RE|MI|FA|SOL|LA|SI)[#b]?(?:m|7|m7)?|(?:Do|Re|Mi|Fa|Sol|La|Si)[#b]?m7?)(?=[\s.,;:)]|$)/;

export interface Puntaje {
  puntos: number;
  /** Cuántas palabras de músico tiene. */
  fuertes: number;
}

export function puntuar(texto: string): Puntaje {
  const n = normalizar(texto);
  const fuertes = (n.match(FUERTES) ?? []).length + (ACORDE_NOMBRADO.test(texto) ? 1 : 0);
  const debiles = (n.match(DEBILES) ?? []).length;
  return { puntos: fuertes * 2 + debiles + (/:\s*$/.test(texto) ? 1 : 0), fuertes };
}

/** Un renglón suelto de texto: no tiene acordes encima ni adentro. */
const esTextoSuelto = (lineas: LineaDetectada[], i: number) =>
  lineas[i]!.tipo === 'letra' &&
  !lineas[i]!.marcas.length &&
  lineas[i - 1]?.tipo !== 'acordes' &&
  // Lo que es de la página (menús, avisos, el pie) se trata aparte
  !esDescartable(lineas[i]!.texto);

/** Devuelve las líneas con los comentarios marcados. No cambia nada más. */
export function marcarComentarios(lineas: LineaDetectada[]): LineaDetectada[] {
  const salida = lineas.map((l) => ({ ...l }));
  const marcar = (i: number) => (salida[i]!.tipo = 'comentario');

  for (let i = 0; i < lineas.length; i++) {
    if (!esTextoSuelto(lineas, i)) continue;
    // Un tramo: renglones de texto suelto seguidos, sin nada en el medio
    let fin = i;
    while (fin + 1 < lineas.length && esTextoSuelto(lineas, fin + 1)) fin++;
    const puntajes = lineas.slice(i, fin + 1).map((l) => puntuar(l.texto));
    const total = puntajes.reduce((s, p) => s + p.puntos, 0);
    const conAlgo = puntajes.filter((p) => p.puntos > 0).length;
    const fuertes = puntajes.reduce((s, p) => s + p.fuertes, 0);
    const antesDeMusica = ['tab', 'acordes'].includes(lineas[fin + 1]?.tipo ?? '');
    const cantidad = fin - i + 1;
    // Justo después del nombre de una parte, es la letra de esa parte
    const trasSeccion = lineas[i - 1]?.tipo === 'seccion';

    // Una sola palabra de músico en una estrofa larga puede ser casualidad: tiene que haber más
    const todo =
      !trasSeccion &&
      fuertes > 0 &&
      conAlgo * 2 >= cantidad &&
      ((total >= 4 && (fuertes >= 2 || total >= cantidad * 1.5)) || (antesDeMusica && total >= 3 && cantidad <= 2));
    if (todo) {
      for (let k = i; k <= fin; k++) marcar(k);
    } else if (cantidad > 1) {
      // Una explicación pegada al principio o al final de una estrofa
      const borde = (p: Puntaje) => p.fuertes > 0 && p.puntos >= 4;
      if (!trasSeccion && borde(puntajes[0]!)) marcar(i);
      if (borde(puntajes.at(-1)!) && !antesDeMusica) marcar(fin);
    }
    i = fin;
  }
  return salida;
}
