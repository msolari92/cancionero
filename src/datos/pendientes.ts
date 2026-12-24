/** Temas anotados para traer: cuál se tacha cuando llega una canción. */
import { normalizar, parecido } from '../util/texto';

/** Entre el tema y el artista: "Tema - Artista". */
export const GUION = /\s+[-–—]\s+/;

/**
 * La posición del pendiente que corresponde, o -1.
 * Decide el título: dos temas de un artista con nombre largo se parecen mucho si se compara todo junto.
 */
export function cualTachar(pendientes: string[], titulo: string, artista: string): number {
  const deArtista = new Set(normalizar(artista).split(' '));
  let mejor = -1;
  let nota = 0.7;
  pendientes.forEach((p, i) => {
    const sinArtista = normalizar(p).split(' ').filter((palabra) => !deArtista.has(palabra)).join(' ');
    const porTitulo = Math.max(...[p, sinArtista, ...p.split(GUION)].map((parte) => parecido(parte, titulo)));
    if (porTitulo < 0.7) return;
    // Si hay dos temas con el mismo nombre, el del artista que coincide
    const total = porTitulo + parecido(p, `${titulo} ${artista}`) / 100;
    if (total > nota) {
      mejor = i;
      nota = total;
    }
  });
  return mejor;
}
