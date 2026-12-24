/** Las versiones de un mismo tema. Si se eligió una preferida, es la que aparece al buscar. */
import type { Cancion } from './tipos';

/** Se recalcula solo cuando cambian las canciones. */
const calculadas = new WeakMap<Cancion[], Map<string, Cancion[]>>();

function porGrupo(todas: Cancion[]): Map<string, Cancion[]> {
  let grupos = calculadas.get(todas);
  if (!grupos) {
    grupos = new Map();
    for (const c of todas) {
      if (c.borrada !== null) continue;
      const g = grupos.get(c.grupoVersion);
      if (g) g.push(c);
      else grupos.set(c.grupoVersion, [c]);
    }
    for (const g of grupos.values()) g.sort((a, b) => a.creada - b.creada || (a.id < b.id ? -1 : 1));
    calculadas.set(todas, grupos);
  }
  return grupos;
}

/** Todas las del tema, de la más vieja a la más nueva, sin las de la papelera. */
export const versionesDe = (c: Cancion, todas: Cancion[]): Cancion[] => porGrupo(todas).get(c.grupoVersion) ?? [];

/** La que se eligió, o null si nunca se eligió ninguna. */
export function preferidaDe(c: Cancion, todas: Cancion[]): Cancion | null {
  const versiones = versionesDe(c, todas);
  if (versiones.length < 2) return null;
  const mejor = versiones.reduce((a, b) => (b.preferida > a.preferida ? b : a));
  return mejor.preferida ? mejor : null;
}

/** Cambia cada una por la preferida de su tema, sin repetir. Los temas sin preferida quedan como están. */
export function conPreferidas(canciones: Cancion[], todas: Cancion[]): Cancion[] {
  return [...new Set(canciones.map((c) => preferidaDe(c, todas) ?? c))];
}
