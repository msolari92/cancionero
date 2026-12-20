/**
 * La canción en estrofas, para dibujarla. Con "resumir", un estribillo (o cualquier parte de dos versos o más)
 * que ya apareció igual se cambia por un renglón que lo nombra: entra más canción en la pantalla.
 */
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';
import type { Linea } from '../cancion/cuerpo';
import { normalizar } from '../util/texto';
import { armarBloques, type Bloque } from './renglones';

export type Estrofa = Bloque[];

/** Separa en estrofas: en cada renglón vacío y antes del nombre de cada parte. */
function separar(lineas: Linea[], formato: FormatoAcordes): Estrofa[] {
  const estrofas: Estrofa[] = [[]];
  for (const b of armarBloques(lineas, formato)) {
    const actual = estrofas.at(-1)!;
    if (b.tipo === 'vacia') {
      if (actual.length) estrofas.push([]);
    } else if (b.tipo === 'seccion' && actual.length) estrofas.push([b]);
    else actual.push(b);
  }
  return estrofas.filter((e) => e.length);
}

interface Huella {
  letra: string;
  musica: string[];
  nombre: string;
  muestra: string;
}

function huella(e: Estrofa, formato: FormatoAcordes): Huella | null {
  const versos = e.flatMap((b) => (b.tipo === 'letra' && b.texto.trim() ? [b] : []));
  if (versos.length < 2 || e.some((b) => b.tipo === 'tablatura')) return null;
  const musica = e.flatMap((b) =>
    b.tipo === 'letra' || b.tipo === 'acordes' ? [b.marcas.map((m) => convertirAcorde(m.texto, formato)).join(' ')] : [],
  );
  const primero = versos[0]!.texto.trim();
  return {
    letra: versos.map((v) => normalizar(v.texto)).join('\n'),
    musica,
    nombre: e[0]!.tipo === 'seccion' ? e[0]!.texto : '',
    muestra: primero.length > 40 ? `${primero.slice(0, 38).trimEnd()}…` : primero,
  };
}

/** Las estrofas, con las repetidas ya resumidas si se pide. */
export function estrofasDe(lineas: Linea[], formato: FormatoAcordes, resumir: boolean): Estrofa[] {
  const estrofas = separar(lineas, formato);
  if (!resumir) return estrofas;
  const vistas = new Map<string, Huella>();
  return estrofas.map((e) => {
    const h = huella(e, formato);
    if (!h) return e;
    const primera = vistas.get(h.letra);
    if (!primera) {
      vistas.set(h.letra, h);
      return e;
    }
    // Solo si no cambia lo que se toca: sin acordes o con los mismos
    const igual = h.musica.every((m) => !m) || h.musica.join('|') === primera.musica.join('|');
    if (!igual) return e;
    return [{ tipo: 'repite', nombre: h.nombre || primera.nombre || 'Se repite', muestra: primera.muestra }];
  });
}

/** Cuántas partes se pueden resumir. */
export function cuantasRepetidas(lineas: Linea[], formato: FormatoAcordes): number {
  return estrofasDe(lineas, formato, true).filter((e) => e[0]?.tipo === 'repite').length;
}
