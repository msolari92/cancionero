/** Canciones guardadas con el título y el artista mezclados: se vuelven a deducir del texto que se pegó. */
import { importar } from '../importar/importar';
import { normalizar } from '../util/texto';
import { cambiar } from './repositorio';
import type { Cancion } from './tipos';

export type Nombre = Pick<Cancion, 'titulo' | 'artista' | 'revisar'>;

export interface Arreglo {
  cancion: Cancion;
  nuevo: Nombre;
}

/** Solo las que no tienen artista. Lo que se escribió a mano no se toca, salvo que el artista haya quedado adentro del título. */
export function nombresParaArreglar(canciones: Cancion[]): Arreglo[] {
  const artistasConocidos = [...new Set(canciones.map((c) => c.artista))].filter(Boolean);
  return canciones.flatMap((c) => {
    if (c.artista || c.borrada !== null) return [];
    const r = importar(c.textoOriginal, { busqueda: c.titulo, enlace: c.enlace, artistasConocidos });
    if (r.tipo !== 'cancion' || !r.cancion.artista) return [];
    const { titulo, artista, revisar } = r.cancion;
    const mezclado = ` ${normalizar(c.titulo)} `.includes(` ${normalizar(artista)} `);
    if (!mezclado && !c.revisar.includes('artista')) return [];
    const deNombre = (d: string) => d === 'titulo' || d === 'artista';
    return [
      {
        cancion: c,
        nuevo: {
          titulo: mezclado || (c.revisar.includes('titulo') && !revisar.includes('titulo')) ? titulo : c.titulo,
          artista,
          revisar: [...revisar.filter(deNombre), ...c.revisar.filter((d) => !deNombre(d))],
        },
      },
    ];
  });
}

export async function arreglarNombres(arreglos: Arreglo[]): Promise<void> {
  for (const { cancion, nuevo } of arreglos) await cambiar(cancion.id, nuevo);
}

export async function volverAlNombreAnterior(arreglos: Arreglo[]): Promise<void> {
  for (const { cancion } of arreglos) {
    await cambiar(cancion.id, { titulo: cancion.titulo, artista: cancion.artista, revisar: cancion.revisar });
  }
}
