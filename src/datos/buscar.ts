/** Búsqueda en el cancionero: por título, artista o letra, sin importar tildes ni errores chicos. */
import MiniSearch from 'minisearch';
import { soloLetra } from '../cancion/cuerpo';
import { normalizar } from '../util/texto';
import type { Cancion } from './tipos';

const palabras = (t: string) => normalizar(t).split(' ').filter(Boolean);

const motor = new MiniSearch({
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
/** Cómo estaba cada canción cuando se anotó en el buscador. */
const anotadas = new Map<string, Cancion>();
let alDia: Cancion[] | null = null;

/**
 * Pone el buscador al día, tocando solo las canciones que cambiaron.
 * Con `sigo` se puede hacer de a ratos: devuelve false si quedó algo para después.
 */
export function prepararBuscador(canciones: Cancion[], sigo: () => boolean = () => true): boolean {
  if (alDia === canciones) return true;
  const vivas = new Set<string>();
  for (const c of canciones) {
    if (c.borrada !== null) continue;
    vivas.add(c.id);
    const antes = anotadas.get(c.id);
    if (antes && antes.titulo === c.titulo && antes.artista === c.artista && antes.cuerpo === c.cuerpo) continue;
    if (!sigo()) return false;
    const ficha = { id: c.id, titulo: c.titulo, artista: c.artista, letra: soloLetra(c.cuerpo) };
    if (antes) motor.replace(ficha);
    else motor.add(ficha);
    anotadas.set(c.id, c);
  }
  for (const id of [...anotadas.keys()]) {
    if (vivas.has(id)) continue;
    motor.discard(id);
    anotadas.delete(id);
  }
  alDia = canciones;
  return true;
}

export function buscar(canciones: Cancion[], texto: string): Cancion[] {
  const buscadas = palabras(texto);
  if (!buscadas.length) return [];
  prepararBuscador(canciones);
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
