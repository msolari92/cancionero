/** Decide, línea por línea, qué es acordes, qué es letra, qué es tablatura y qué es sección. */
import { leerAcorde, type Sistema } from '../acordes/leerAcorde';
import { esNotaSuelta, esTablatura, type Marca } from '../cancion/cuerpo';
import { leerSeccion } from '../cancion/secciones';

export type TipoLinea = 'vacia' | 'acordes' | 'letra' | 'tab' | 'seccion' | 'diagrama' | 'comentario';

export interface LineaDetectada {
  tipo: TipoLinea;
  texto: string;
  marcas: Marca[];
  /** Podría haber sido otra cosa: conviene que la persona la mire. */
  dudosa: boolean;
}

interface Ficha {
  col: number;
  texto: string;
  clase: 'acorde' | 'nota' | 'palabra';
  puntuada: boolean;
  entreParentesis: boolean;
}

type Estilo = 'mayusculas' | 'inicial' | 'minusculas';

interface Contexto {
  letraEnMayusculas: boolean;
  sistema: Sistema | null;
  estilo: Estilo | null;
}

/** "x02210": la posición de los dedos, no es parte de la canción. */
const DIAGRAMA = /^[x\d]{5,6}$|^(?:[x\d]{1,2}-){5}[x\d]{1,2}$/i;

function separar(linea: string): Ficha[] {
  const fichas: Ficha[] = [];
  let abierto = false;
  for (const m of linea.matchAll(/\S+/g)) {
    const crudo = m[0];
    const col = m.index;
    const entreParentesis = abierto || crudo.startsWith('(');
    if (/[()]/.test(crudo)) abierto = crudo.lastIndexOf('(') > crudo.lastIndexOf(')');
    const agregar = (texto: string, c: number, clase: Ficha['clase'], puntuada = false) =>
      fichas.push({ col: c, texto, clase, puntuada, entreParentesis });

    if (leerAcorde(crudo)) {
      agregar(crudo, col, 'acorde');
      continue;
    }
    if (esNotaSuelta(crudo)) {
      agregar(crudo, col, 'nota');
      continue;
    }
    const inicio = /^[("'“*|:]+/.exec(crudo)?.[0].length ?? 0;
    const centro = crudo.slice(inicio);
    // Saca de a un signo del final: así "(SIm7(b5))" conserva su paréntesis propio
    let fin = centro.length;
    while (fin > 0 && /[,.;:!?"'”*|)…]/.test(centro[fin - 1]!) && !leerAcorde(centro.slice(0, fin))) fin--;
    const limpio = centro.slice(0, fin);
    const signos = centro.slice(fin) + crudo.slice(0, inicio);
    if (limpio && leerAcorde(limpio)) {
      agregar(limpio, col + inicio, 'acorde', /[,.;!?"“”…]/.test(signos));
      continue;
    }
    // "Lam-FA-DO-SOL" o "Lam|FA|DO"
    const partes = [...limpio.matchAll(/[^-–|,]+/g)];
    if (partes.length > 1 && partes.every((p) => leerAcorde(p[0]))) {
      for (const p of partes) agregar(p[0], col + inicio + p.index, 'acorde');
      continue;
    }
    agregar(crudo, col, 'palabra');
  }
  return fichas;
}

const PALABRA_O_ACORDE = /^(?:la|si|sol|mi|do|re|fa|sim|mim)-?$/i;

/** ¿Este acorde también podría ser una palabra de la letra? */
function esDebil(texto: string, letraEnMayusculas: boolean): boolean {
  if (PALABRA_O_ACORDE.test(texto)) {
    const sinGuion = texto.replace('-', '');
    if (sinGuion === sinGuion.toUpperCase()) return letraEnMayusculas;
    return !/^(?:SI|MI)m$/.test(sinGuion);
  }
  return /^(?:[aeAE]|am|em)$/.test(texto);
}

function estiloDe(texto: string): Estilo | null {
  const esLatino = leerAcorde(texto)?.sistema === 'latino';
  const raiz = (esLatino ? /^(?:do|re|mi|fa|sol|la|si)/i : /^[a-g]/i).exec(texto)?.[0];
  if (!raiz) return null;
  if (raiz === raiz.toUpperCase()) return 'mayusculas';
  return raiz === raiz.toLowerCase() ? 'minusculas' : 'inicial';
}

function masComun<T>(valores: (T | null)[]): T | null {
  const cuenta = new Map<T, number>();
  for (const v of valores) if (v !== null) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  let mejor: T | null = null;
  for (const [v, n] of cuenta) if (mejor === null || n > cuenta.get(mejor)!) mejor = v;
  return mejor;
}

/** Puntaje de una línea hecha solo de palabras ambiguas ("la", "si", "sol"). Positivo: son acordes. */
function puntaje(fichas: Ficha[], linea: string, previa: TipoLinea | 'debil' | undefined, siguiente: TipoLinea | 'debil' | undefined, ctx: Contexto): number {
  const acordes = fichas.filter((f) => f.clase === 'acorde');
  let p = 0;

  const sistema = masComun(acordes.map((f) => leerAcorde(f.texto)!.sistema));
  if (ctx.sistema) p += sistema === ctx.sistema ? 2 : -5;

  const estilo = masComun(acordes.map((f) => estiloDe(f.texto)));
  if (ctx.estilo && estilo) p += estilo === ctx.estilo ? 2 : -3;
  else if (estilo === 'minusculas') p -= 1;

  // Los acordes van separados para caer sobre su sílaba; las palabras, con un solo espacio
  let separadas = /^\s{2}/.test(linea);
  let juntas = false;
  for (let k = 1; k < fichas.length; k++) {
    const hueco = fichas[k]!.col - (fichas[k - 1]!.col + fichas[k - 1]!.texto.length);
    if (hueco >= 3) separadas = true;
    else if (hueco === 1) juntas = true;
  }
  if (separadas) p += 2;
  else if (juntas) p -= acordes.length >= 3 ? 2 : 1;

  if (acordes.some((f, k) => k > 0 && f.texto.toLowerCase() === acordes[k - 1]!.texto.toLowerCase())) p -= 3;
  if (acordes.some((f) => f.puntuada)) p -= 4;
  if (acordes.some((f) => /^(?:re|fa)$/i.test(f.texto))) p += 1;
  if (fichas.some((f) => f.clase === 'nota')) p += 1;

  // Si justo arriba hay acordes, lo más probable es que esta sea su letra
  if (previa === 'acordes') p -= siguiente === 'letra' ? 1 : 4;
  else if (siguiente === 'letra') p += 1;
  if (siguiente === 'acordes') p -= 2;
  // Cierra una estrofa, con espacios simples: es un verso más
  if (!separadas && previa === 'letra' && siguiente !== 'letra') p -= 2;
  return p;
}

/** Separa "Intro: Lam FA" en dos líneas: la sección y sus acordes. */
function abrirSecciones(lineas: string[]): string[] {
  return lineas.flatMap((l) => {
    const s = leerSeccion(l);
    if (!s?.resto) return [l];
    const fichas = separar(s.resto);
    const sonAcordes =
      fichas.every((f) => f.clase !== 'palabra') && fichas.some((f) => f.clase === 'acorde' && !esDebil(f.texto, true));
    return sonAcordes || s.separada ? [`[${s.nombre}]`, s.resto] : [l];
  });
}

export function detectarLineas(entrada: string[]): LineaDetectada[] {
  const lineas = abrirSecciones(entrada);
  const fichas = lineas.map(separar);

  const deLetra = fichas.filter((f) => f.filter((x) => x.clase === 'palabra').length >= 3);
  const enMayusculas = deLetra.filter((f) => f.every((x) => x.texto === x.texto.toUpperCase())).length;
  const ctx: Contexto = {
    letraEnMayusculas: deLetra.length > 0 && enMayusculas / deLetra.length > 0.6,
    sistema: null,
    estilo: null,
  };

  const tipos = lineas.map((linea, i): TipoLinea | 'debil' => {
    if (!linea.trim()) return 'vacia';
    if (esTablatura(linea)) return 'tab';
    const s = leerSeccion(linea);
    if (s && !s.resto) return 'seccion';
    const acordes = fichas[i]!.filter((x) => x.clase === 'acorde');
    if (!acordes.length) return 'letra';
    const palabras = fichas[i]!.filter((x) => x.clase === 'palabra');
    const notas = fichas[i]!.filter((x) => x.clase === 'nota');
    if ([...palabras, ...notas].some((x) => DIAGRAMA.test(x.texto)) && palabras.every((x) => DIAGRAMA.test(x.texto))) {
      return 'diagrama';
    }
    const fuertes = acordes.filter((x) => !esDebil(x.texto, ctx.letraEnMayusculas));
    if (!palabras.length) {
      // La lista de los doce tonos para transportar, que algunos sitios muestran
      const distintos = new Set(acordes.map((x) => x.texto)).size;
      if (distintos >= 10 && acordes.every((x) => /^[A-G][#b♯♭]?$/.test(x.texto))) return 'diagrama';
      return fuertes.length ? 'acordes' : 'debil';
    }
    // "Lam  FA  (arpegio suave)"
    if (fuertes.length >= 2 && palabras.length <= 4 && palabras.every((x) => x.entreParentesis)) return 'acordes';
    return 'letra';
  });

  const seguros = fichas.flatMap((f, i) => (tipos[i] === 'acordes' ? f.filter((x) => x.clase === 'acorde') : []));
  ctx.sistema = masComun(seguros.map((x) => leerAcorde(x.texto)!.sistema));
  ctx.estilo = masComun(
    seguros.filter((x) => leerAcorde(x.texto)!.sistema === ctx.sistema).map((x) => estiloDe(x.texto)),
  );

  return lineas.map((linea, i) => {
    let dudosa = false;
    if (tipos[i] === 'debil') {
      const p = puntaje(fichas[i]!, linea, tipos[i - 1], tipos[i + 1], ctx);
      dudosa = p >= -1 && p <= 1;
      tipos[i] = p >= 1 ? 'acordes' : 'letra';
    }
    const tipo = tipos[i] as TipoLinea;
    if (tipo === 'seccion') return { tipo, texto: leerSeccion(linea)!.nombre, marcas: [], dudosa };
    if (tipo !== 'acordes') return { tipo, texto: linea, marcas: [], dudosa };
    const marcas = fichas[i]!.map(({ col, texto }) => ({ col, texto }));
    if (marcas.some((m) => leerAcorde(m.texto)?.dudoso)) dudosa = true;
    return { tipo, texto: linea, marcas, dudosa };
  });
}
