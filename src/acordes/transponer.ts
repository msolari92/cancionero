/** Subir o bajar el tono: cada acorde (y su bajo) se corre la misma cantidad de semitonos. */
import type { Linea } from '../cancion/cuerpo';
import { escribirAcorde, type FormatoAcordes } from './formatearAcorde';
import { leerAcorde } from './leerAcorde';

const correr = (nota: number, semitonos: number) => (((nota + semitonos) % 12) + 12) % 12;

/** Lo que no es un acorde (como "x2") queda igual. El resultado ya está en el formato elegido. */
export function transponerAcorde(texto: string, semitonos: number, formato: FormatoAcordes): string {
  const a = leerAcorde(texto);
  if (!a) return texto;
  return escribirAcorde({ ...a, raiz: correr(a.raiz, semitonos), bajo: a.bajo === null ? null : correr(a.bajo, semitonos) }, formato);
}

/** La canción con todos sus acordes corridos. Sin corrimiento, devuelve las mismas líneas. */
export function transponerLineas(lineas: Linea[], semitonos: number, formato: FormatoAcordes): Linea[] {
  if (!(semitonos % 12)) return lineas;
  return lineas.map((l) =>
    l.tipo === 'letra' || l.tipo === 'acordes'
      ? { ...l, marcas: l.marcas.map((m) => ({ ...m, texto: transponerAcorde(m.texto, semitonos, formato) })) }
      : l,
  );
}

/** "+2", "−3" o "" para el tono original. */
export function nombrarCorrimiento(semitonos: number): string {
  const n = ((semitonos % 12) + 12) % 12;
  const corto = n > 6 ? n - 12 : n;
  return corto === 0 ? '' : corto > 0 ? `+${corto}` : `−${-corto}`;
}
