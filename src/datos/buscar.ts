/** Búsqueda en el cancionero: por título, artista o letra, sin importar tildes ni errores chicos. */
import MiniSearch from 'minisearch';
import { soloLetra } from '../cancion/cuerpo';
import { normalizar } from '../util/texto';
import type { Cancion } from './tipos';

const palabras = (t: string) => normalizar(t).split(' ').filter(Boolean);

let indice: MiniSearch | null = null;
let indexadas: Cancion[] | null = null;

function preparar(canciones: Cancion[]): MiniSearch {
  if (indice && indexadas === canciones) return indice;
  indice = new MiniSearch({
    fields: ['titulo', 'artista', 'letra'],
    tokenize: palabras,
    processTerm: (t) => t,
    searchOptions: {
      boost: { titulo: 6, artista: 4, letra: 1 },
      prefix: true,
      fuzzy: (t) => (t.length >= 4 ? 0.25 : false),
      maxFuzzy: 2,
      weights: { fuzzy: 0.3, prefix: 0.6 },
    },
  });
  indice.addAll(
    canciones
      .filter((c) => c.borrada === null)
      .map((c) => ({ id: c.id, titulo: c.titulo, artista: c.artista, letra: soloLetra(c.cuerpo) })),
  );
  indexadas = canciones;
  return indice;
}

export function buscar(canciones: Cancion[], texto: string): Cancion[] {
  const buscadas = palabras(texto);
  if (!buscadas.length) return [];
  const motor = preparar(canciones);
  let hallados = motor.search(texto, { combineWith: 'AND' });
  if (!hallados.length && buscadas.length > 1) {
    // Alguna palabra no coincide: alcanza con que esté la mayoría de las importantes
    const largas = buscadas.filter((p) => p.length >= 4).length || buscadas.length;
    hallados = motor
      .search(texto, { combineWith: 'OR' })
      .filter((r) => r.queryTerms.filter((p) => p.length >= 4 || largas === buscadas.length).length >= Math.ceil(largas / 2));
  }
  const porId = new Map(canciones.map((c) => [c.id, c]));
  const frase = normalizar(texto);
  return hallados
    .map((r) => {
      const c = porId.get(r.id as string)!;
      const titulo = normalizar(c.titulo);
      const extra = titulo === frase ? 3 : titulo.startsWith(frase) ? 2 : 1;
      return { c, nota: r.score * extra * (c.favorita ? 1.15 : 1) };
    })
    .sort((a, b) => b.nota - a.nota)
    .map((r) => r.c);
}
