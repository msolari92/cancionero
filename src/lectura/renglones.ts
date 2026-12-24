/** Prepara cada verso para dibujarlo: cada acorde atado a su sílaba, sin huecos de más y sin pegarse al siguiente. */
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';
import { leerAcorde } from '../acordes/leerAcorde';
import type { Linea, Marca } from '../cancion/cuerpo';
import type { LineaDeTab } from './acomodar';

/** Ancho de un texto, medido en veces el tamaño de la letra. */
export type Medidor = (texto: string, esAcorde: boolean) => number;

export type Parte =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'acorde'; texto: string; esNota: boolean; propuesto: boolean }
  /** Lugar extra para que un acorde largo no se pegue al siguiente. */
  | { tipo: 'relleno'; ancho: number };

/** Un grupo nunca se corta al pasar de renglón. */
export type Pieza = { tipo: 'espacio' } | { tipo: 'texto'; texto: string } | { tipo: 'grupo'; partes: Parte[] };

/** Separación mínima entre dos acordes. */
const AIRE = 0.3;

/** Junta los espacios repetidos; si hay acordes sobre el hueco, cada uno conserva el suyo. */
function compactar(texto: string, marcas: Marca[]): { letra: string; marcas: Marca[] } {
  const orden = [...marcas].sort((a, b) => a.col - b.col);
  const salida: Marca[] = [];
  let letra = '';
  let m = 0;
  const hasta = Math.max(texto.length, (orden.at(-1)?.col ?? -1) + 1);
  for (let i = 0; i < hasta; ) {
    if ((texto[i] ?? ' ') !== ' ') {
      while (m < orden.length && orden[m]!.col === i) salida.push({ ...orden[m++]!, col: letra.length });
      letra += texto[i++];
      continue;
    }
    let fin = i;
    while (fin < hasta && (texto[fin] ?? ' ') === ' ') fin++;
    const propias: Marca[] = [];
    while (m < orden.length && orden[m]!.col < fin) propias.push(orden[m++]!);
    // El acorde que cae en el único espacio antes de una palabra se queda en ese espacio
    if (letra && !(propias.length && propias[0]!.col === i)) letra += ' ';
    for (const p of propias) {
      salida.push({ ...p, col: letra.length });
      letra += ' ';
    }
    i = fin;
  }
  return { letra, marcas: salida };
}

export function partirVerso(texto: string, originales: Marca[], formato: FormatoAcordes, medir: Medidor): Pieza[] {
  const { letra, marcas } = compactar(texto, originales);
  const acordes = marcas.map((m) => {
    const nombre = convertirAcorde(m.texto, formato);
    return { col: m.col, nombre, esNota: !leerAcorde(m.texto), propuesto: !!m.propuesto, ancho: medir(nombre, true) };
  });

  // Dónde hace falta lugar extra. Si se puede, al final de una palabra: ensanchar un espacio molesta menos
  const antesDe = new Map<number, number>();
  const trasAcorde = new Map<number, number>();
  acordes.forEach((a, i) => {
    const sig = acordes[i + 1]?.col ?? letra.length;
    const falta = a.ancho + (i + 1 < acordes.length ? AIRE : 0) - medir(letra.slice(a.col, sig), false);
    if (falta <= 0.02) return;
    const espacio = sig > a.col ? letra.lastIndexOf(' ', sig - 1) : -1;
    const lugar = espacio >= a.col ? espacio : sig;
    if (lugar > a.col) antesDe.set(lugar, falta);
    else trasAcorde.set(i, falta);
  });

  const finDePalabra = (desde: number) => {
    let i = desde;
    while (i < letra.length && letra[i] === ' ') i++;
    while (i < letra.length && letra[i] !== ' ') i++;
    return i;
  };
  const anchoDesde = (i: number, hasta: number) => {
    const desde = acordes[i]!.col;
    let w = medir(letra.slice(desde, hasta), false);
    for (const [lugar, extra] of antesDe) if (lugar > desde && lugar <= hasta) w += extra;
    for (const [k, extra] of trasAcorde) if (k >= i && acordes[k]!.col < hasta) w += extra;
    return w;
  };

  // Cada acorde forma un grupo con su palabra y las que tape hacia la derecha
  const grupos: { desde: number; hasta: number }[] = [];
  acordes.forEach((a, i) => {
    let desde = a.col;
    while (desde > 0 && letra[desde] !== ' ' && letra[desde - 1] !== ' ') desde--;
    let hasta = finDePalabra(a.col);
    while (hasta < letra.length && anchoDesde(i, hasta) < a.ancho) hasta = finDePalabra(hasta);
    const ultimo = grupos.at(-1);
    if (ultimo && desde < ultimo.hasta) ultimo.hasta = Math.max(ultimo.hasta, hasta);
    else grupos.push({ desde, hasta });
  });

  const piezas: Pieza[] = [];
  const sueltas = (desde: number, hasta: number) => {
    for (const p of letra.slice(desde, hasta).match(/ +|[^ ]+/g) ?? []) {
      piezas.push(p[0] === ' ' ? { tipo: 'espacio' } : { tipo: 'texto', texto: p });
    }
  };
  let aqui = 0;
  let n = 0;
  for (const g of grupos) {
    sueltas(aqui, g.desde);
    const partes: Parte[] = [];
    const cortes = new Set([g.desde, g.hasta]);
    for (const a of acordes) if (a.col >= g.desde && a.col < g.hasta) cortes.add(a.col);
    for (const lugar of antesDe.keys()) if (lugar > g.desde && lugar <= g.hasta) cortes.add(lugar);
    let desde = g.desde;
    for (const corte of [...cortes].sort((a, b) => a - b)) {
      if (corte > desde) partes.push({ tipo: 'texto', texto: letra.slice(desde, corte) });
      desde = corte;
      if (corte > g.desde && antesDe.has(corte)) partes.push({ tipo: 'relleno', ancho: antesDe.get(corte)! });
      for (; corte < g.hasta && acordes[n]?.col === corte; n++) {
        const { nombre, esNota, propuesto } = acordes[n]!;
        partes.push({ tipo: 'acorde', texto: nombre, esNota, propuesto });
        if (trasAcorde.has(n)) partes.push({ tipo: 'relleno', ancho: trasAcorde.get(n)! });
      }
    }
    piezas.push({ tipo: 'grupo', partes });
    aqui = g.hasta;
  }
  sueltas(aqui, letra.length);
  return piezas;
}

/** Renglón de acordes sin letra: "Lam  FA  DO  SOL  x2", juntos para no gastar lugar. */
export function partirAcordes(texto: string, marcas: Marca[], formato: FormatoAcordes): { texto: string; esAcorde: boolean }[] {
  const piezas = marcas.map((m) => ({ col: m.col, texto: convertirAcorde(m.texto, formato), esAcorde: !!leerAcorde(m.texto) }));
  for (const n of texto.matchAll(/\S+/g)) piezas.push({ col: n.index + 0.5, texto: n[0], esAcorde: false });
  return piezas.sort((a, b) => a.col - b.col).map(({ texto: t, esAcorde }) => ({ texto: t, esAcorde }));
}

/** Para poner los acordes sobre una tablatura, cada uno en su columna exacta. */
export function acordesEnColumnas(l: { texto: string; marcas: Marca[] }, formato: FormatoAcordes): string {
  let salida = '';
  const piezas = [
    ...l.marcas.map((m) => ({ col: m.col, texto: convertirAcorde(m.texto, formato) })),
    ...[...l.texto.matchAll(/\S+/g)].map((m) => ({ col: m.index, texto: m[0] })),
  ].sort((a, b) => a.col - b.col);
  for (const p of piezas) {
    if (salida && salida.length >= p.col) salida += ' ';
    salida = salida.padEnd(p.col) + p.texto;
  }
  return salida;
}

export type Bloque =
  | Exclude<Linea, { tipo: 'tab' }>
  | { tipo: 'tablatura'; lineas: LineaDeTab[] }
  /** Una parte que se repite igual, resumida en un renglón. */
  | { tipo: 'repite'; nombre: string; muestra: string };

/**
 * Los comentarios vienen partidos en renglones cortos ("Luego", "viene la segunda parte"): se leen como un párrafo.
 * La palabra que sigue a un corte en medio de una frase va en minúscula, salvo que sea un acorde o una sigla.
 */
function seguirComentario(previo: string, texto: string): string {
  if (/[.!?:;…)]$/.test(previo)) return `${previo} ${texto}`;
  const [primera = '', ...resto] = texto.split(' ');
  const comun = /^\p{Lu}\p{Ll}+$/u.test(primera) && !leerAcorde(primera);
  return `${previo} ${[comun ? primera.toLowerCase() : primera, ...resto].join(' ')}`;
}

/** Junta las cuerdas de cada tablatura (y los acordes que tenga encima) en un solo bloque. */
export function armarBloques(lineas: Linea[], formato: FormatoAcordes): Bloque[] {
  const bloques: Bloque[] = [];
  for (const l of lineas) {
    if (l.tipo === 'comentario') {
      const ultimo = bloques.at(-1);
      if (ultimo?.tipo === 'comentario') ultimo.texto = seguirComentario(ultimo.texto, l.texto);
      else bloques.push({ ...l });
      continue;
    }
    if (l.tipo !== 'tab') {
      // Dos renglones vacíos seguidos no aportan nada
      if (l.tipo === 'vacia' && (!bloques.length || bloques.at(-1)!.tipo === 'vacia')) continue;
      bloques.push(l);
      continue;
    }
    const ultimo = bloques.at(-1);
    if (ultimo?.tipo === 'tablatura') {
      ultimo.lineas.push({ texto: l.texto, esAcorde: false });
      continue;
    }
    const nuevo: LineaDeTab[] = [{ texto: l.texto, esAcorde: false }];
    if (ultimo?.tipo === 'acordes') {
      bloques.pop();
      nuevo.unshift({ texto: acordesEnColumnas(ultimo, formato), esAcorde: true });
    }
    bloques.push({ tipo: 'tablatura', lineas: nuevo });
  }
  return bloques;
}
