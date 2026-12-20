/**
 * Corregir acordes tocando la letra: poner, cambiar, mover y borrar uno por uno.
 * Cada cambio reescribe solo el renglón tocado; el resto del cuerpo queda igual, letra por letra.
 */
import { escribirAcorde, convertirAcorde, nombreNota, type FormatoAcordes } from '../acordes/formatearAcorde';
import { leerAcorde } from '../acordes/leerAcorde';
import { escribirLinea, leerCuerpo, leerLinea, type Linea, type Marca } from './cuerpo';
import { silabasDe } from './silabas';

type ConMarcas = Extract<Linea, { tipo: 'letra' | 'acordes' }>;

export interface Celda {
  /** Dónde empieza en la letra. */
  col: number;
  texto: string;
  marca?: Marca;
}

/** Una palabra (que no se corta al pasar de renglón) o un espacio. */
export type Trozo = { tipo: 'palabra'; celdas: Celda[] } | { tipo: 'espacio'; celda: Celda };

/** Un acorde después de la última palabra queda separado por un espacio. */
export const alFinal = (texto: string): number => texto.length + 1;

/** El verso partido en sílabas, con el acorde de cada una. Los acordes fuera de una sílaba también tienen su lugar. */
export function trozosDe(texto: string, marcas: Marca[]): { trozos: Trozo[]; finales: Celda[] } {
  const cortes = new Set<number>([0]);
  for (const s of silabasDe(texto)) cortes.add(s.col);
  for (const m of texto.matchAll(/ +|[^ ]+/g)) cortes.add(m.index);
  for (const m of marcas) if (m.col < texto.length) cortes.add(m.col);
  const orden = [...cortes].filter((c) => c < texto.length).sort((a, b) => a - b);
  const porCol = new Map(marcas.map((m) => [m.col, m]));

  const trozos: Trozo[] = [];
  orden.forEach((col, i) => {
    const celda: Celda = { col, texto: texto.slice(col, orden[i + 1] ?? texto.length), marca: porCol.get(col) };
    const ultimo = trozos.at(-1);
    if (celda.texto[0] === ' ') trozos.push({ tipo: 'espacio', celda });
    else if (ultimo?.tipo === 'palabra' && texto[col - 1] !== ' ') ultimo.celdas.push(celda);
    else trozos.push({ tipo: 'palabra', celdas: [celda] });
  });
  const finales = marcas
    .filter((m) => m.col >= texto.length)
    .sort((a, b) => a.col - b.col)
    .map((marca) => ({ col: marca.col, texto: '', marca }));
  return { trozos, finales };
}

/** Lugares donde puede ir un acorde: el comienzo de cada sílaba y el final del verso. */
function lugares(l: ConMarcas): number[] {
  const todos = new Set([...silabasDe(l.texto).map((s) => s.col), ...l.marcas.map((m) => m.col), alFinal(l.texto)]);
  return [...todos].sort((a, b) => a - b);
}

function cambiarRenglon(cuerpo: string, n: number, cambio: (l: ConMarcas) => Marca[] | null): string {
  const renglones = cuerpo.split(/\r?\n/);
  const linea = leerLinea(renglones[n] ?? '');
  const base: ConMarcas = linea.tipo === 'letra' || linea.tipo === 'acordes' ? linea : { tipo: 'letra', texto: '', marcas: [] };
  if (linea.tipo !== 'letra' && linea.tipo !== 'acordes' && linea.tipo !== 'vacia') return cuerpo;
  const marcas = cambio(base);
  if (!marcas) return cuerpo;
  const nuevo = escribirLinea(base.texto, marcas.map(({ col, texto }) => ({ col, texto }))).trimEnd();
  // Un renglón que se queda sin nada desaparece, para no partir la estrofa
  if (!nuevo.trim() && base.tipo === 'acordes') renglones.splice(n, 1);
  else renglones[n] = nuevo;
  return renglones.join('\n');
}

/** Pone un acorde en ese lugar, o cambia el que había. */
export function ponerAcorde(cuerpo: string, n: number, col: number, acorde: string): string {
  return cambiarRenglon(cuerpo, n, (l) => [...l.marcas.filter((m) => m.col !== col), { col, texto: acorde }]);
}

export function quitarAcorde(cuerpo: string, n: number, col: number): string {
  return cambiarRenglon(cuerpo, n, (l) => (l.marcas.some((m) => m.col === col) ? l.marcas.filter((m) => m.col !== col) : null));
}

/** Pasa el acorde a la sílaba de al lado que esté libre. Devuelve dónde quedó, o null si no se puede mover más. */
export function moverAcorde(cuerpo: string, n: number, col: number, hacia: -1 | 1): { cuerpo: string; col: number } | null {
  const l = leerLinea(cuerpo.split(/\r?\n/)[n] ?? '');
  if (l.tipo !== 'letra' && l.tipo !== 'acordes') return null;
  const marca = l.marcas.find((m) => m.col === col);
  if (!marca) return null;
  const ocupados = new Set(l.marcas.map((m) => m.col));

  if (l.tipo === 'acordes') {
    // En un renglón solo de acordes, mover es cambiar el orden con el vecino
    const orden = [...l.marcas].sort((a, b) => a.col - b.col);
    const i = orden.indexOf(marca);
    const vecino = orden[i + hacia];
    if (!vecino) return null;
    const nuevo = cambiarRenglon(cuerpo, n, (x) =>
      x.marcas.map((m) => (m.col === col ? { ...m, texto: vecino.texto } : m.col === vecino.col ? { ...m, texto: marca.texto } : m)),
    );
    return { cuerpo: nuevo, col: vecino.col };
  }

  const lista = lugares(l);
  let i = lista.indexOf(col) + hacia;
  while (i >= 0 && i < lista.length && ocupados.has(lista[i]!)) i += hacia;
  const destino = lista[i];
  if (destino === undefined) return null;
  const nuevo = cambiarRenglon(cuerpo, n, (x) => x.marcas.map((m) => (m.col === col ? { ...m, col: destino } : m)));
  return { cuerpo: nuevo, col: destino };
}

/** Suma un acorde al final de un renglón solo de acordes. */
export function agregarAlFinal(cuerpo: string, n: number, acorde: string): { cuerpo: string; col: number } {
  const l = leerLinea(cuerpo.split(/\r?\n/)[n] ?? '');
  const marcas = l.tipo === 'acordes' || l.tipo === 'letra' ? l.marcas : [];
  const texto = l.tipo === 'acordes' || l.tipo === 'letra' ? l.texto : '';
  const col = Math.max(texto.length, ...marcas.map((m) => m.col + m.texto.length)) + 2;
  return { cuerpo: ponerAcorde(cuerpo, n, col, acorde), col };
}

/** Los renglones de la misma parte: entre dos renglones vacíos o nombres de sección. */
function parteDe(lineas: Linea[], n: number): [number, number] {
  const corta = (l: Linea | undefined) => !l || l.tipo === 'vacia' || l.tipo === 'seccion';
  let desde = n;
  let hasta = n;
  while (!corta(lineas[desde - 1])) desde--;
  while (!corta(lineas[hasta + 1])) hasta++;
  return [desde, hasta];
}

/**
 * Pasa a la letra los acordes propuestos de la parte donde está el renglón n (o de toda la canción).
 * Se hace antes de corregir algo ahí, para que lo que se ve sea lo que se guarda.
 */
export function fijarPropuestos(cuerpo: string, conPropuestos: Linea[] | null, n: number | null = null): string {
  if (!conPropuestos) return cuerpo;
  const [desde, hasta] = n === null ? [0, conPropuestos.length - 1] : parteDe(leerCuerpo(cuerpo), n);
  let salida = cuerpo;
  for (let i = desde; i <= hasta; i++) {
    const l = conPropuestos[i];
    if (l?.tipo !== 'letra' || !l.marcas.some((m) => m.propuesto)) continue;
    salida = cambiarRenglon(salida, i, () => l.marcas);
  }
  return salida;
}

/** ¿Hay acordes propuestos en la parte del renglón n? */
export function hayPropuestosEnLaParte(conPropuestos: Linea[] | null, n: number): boolean {
  if (!conPropuestos) return false;
  const [desde, hasta] = parteDe(conPropuestos, n);
  return conPropuestos.slice(desde, hasta + 1).some((l) => l.tipo === 'letra' && l.marcas.some((m) => m.propuesto));
}

/** Los acordes que ya usa la canción, del más usado al menos, con el formato elegido. */
export function acordesDeLaCancion(lineas: Linea[], formato: FormatoAcordes): string[] {
  const cuenta = new Map<string, number>();
  for (const l of lineas) {
    if (l.tipo !== 'letra' && l.tipo !== 'acordes') continue;
    for (const m of l.marcas) {
      if (!leerAcorde(m.texto)) continue;
      const nombre = convertirAcorde(m.texto, formato);
      cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
    }
  }
  // Ante el mismo uso, queda el orden en que aparecen
  return [...cuenta].sort((a, b) => b[1] - a[1]).map(([nombre]) => nombre);
}

export interface Tipo {
  nombre: string;
  menor: boolean;
  sufijo: string;
}

export const TIPOS: Tipo[] = [
  { nombre: 'Mayor', menor: false, sufijo: '' },
  { nombre: 'm', menor: true, sufijo: '' },
  { nombre: '7', menor: false, sufijo: '7' },
  { nombre: 'm7', menor: true, sufijo: '7' },
  { nombre: 'maj7', menor: false, sufijo: 'maj7' },
  { nombre: 'sus4', menor: false, sufijo: 'sus4' },
  { nombre: 'sus2', menor: false, sufijo: 'sus2' },
  { nombre: '5', menor: false, sufijo: '5' },
  { nombre: '6', menor: false, sufijo: '6' },
  { nombre: '9', menor: false, sufijo: '9' },
  { nombre: 'add9', menor: false, sufijo: 'add9' },
  { nombre: 'dim', menor: false, sufijo: 'dim' },
  { nombre: 'm7b5', menor: true, sufijo: '7b5' },
  { nombre: 'aug', menor: false, sufijo: 'aug' },
];

export const notasEn = (formato: FormatoAcordes): string[] => Array.from({ length: 12 }, (_, v) => nombreNota(v, formato));

/** Arma el nombre de un acorde con la nota, el tipo y el bajo elegidos. */
export function armarAcorde(raiz: number, tipo: Tipo, bajo: number | null, formato: FormatoAcordes): string {
  return escribirAcorde({ raiz, menor: tipo.menor, sufijo: tipo.sufijo, bajo, sistema: 'latino', dudoso: false }, formato);
}

/** Lo escrito a mano: un acorde (que se pasa al formato elegido) o una nota corta como "x2". Null si no sirve. */
export function leerEscrito(escrito: string, formato: FormatoAcordes): string | null {
  const t = escrito.trim().replace(/\s+/g, ' ');
  if (!t || t.length > 24 || /[[\]{}]/.test(t)) return null;
  return convertirAcorde(t, formato);
}

/** Ancho de un texto, medido en veces el tamaño de la letra. */
export type Medidor = (texto: string, esAcorde: boolean) => number;
const AIRE = 0.3;

/**
 * Cada acorde se escribe sobre su sílaba y puede pasar por encima de las siguientes.
 * Si no llega a entrar antes del acorde siguiente, se agrega lugar: en el espacio entre dos palabras si hay uno,
 * o justo antes del acorde siguiente. Devuelve dónde (columna) y cuánto (en veces el tamaño de la letra).
 */
export function lugarExtra(texto: string, marcas: Marca[], formato: FormatoAcordes, medir: Medidor): Map<number, number> {
  const orden = [...marcas].sort((a, b) => a.col - b.col);
  const extra = new Map<number, number>();
  orden.forEach((m, i) => {
    if (m.col >= texto.length) return;
    const sig = orden[i + 1]?.col;
    const hasta = Math.min(sig ?? texto.length, texto.length);
    const falta = medir(convertirAcorde(m.texto, formato), true) + AIRE - medir(texto.slice(m.col, hasta), false);
    if (falta <= 0.02) return;
    const espacio = texto.lastIndexOf(' ', hasta - 1);
    let lugar = espacio > m.col ? espacio : (sig ?? alFinal(texto));
    // El espacio entre dos palabras empieza en el primero de los espacios seguidos
    while (lugar > m.col + 1 && texto[lugar - 1] === ' ' && lugar < texto.length) lugar--;
    extra.set(lugar, Math.max(extra.get(lugar) ?? 0, falta));
  });
  return extra;
}
