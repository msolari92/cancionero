/**
 * Muchas páginas escriben los acordes solo la primera vez que aparece cada parte.
 * Acá se proponen para las partes que quedaron sin acordes, copiándolos de una parecida, verso por verso.
 *
 * Es una propuesta: se calcula al abrir la canción y nunca se guarda en la letra.
 */
import { leerAcorde } from '../acordes/leerAcorde';
import { normalizar, parecido } from '../util/texto';
import type { Linea, Marca } from './cuerpo';
import { silabasDe, type Silaba } from './silabas';

type LineaDeLetra = Extract<Linea, { tipo: 'letra' }>;

interface Verso {
  /** Lugar en la canción. */
  n: number;
  texto: string;
  limpio: string;
  acordes: Marca[];
  silabas: Silaba[];
}

type Clase = 'estrofa' | 'estribillo' | 'preestribillo' | 'puente' | '';

interface Estrofa {
  orden: number;
  clase: Clase;
  versos: Verso[];
  /** Tiene una tablatura o renglones de acordes sueltos: ya dice qué tocar. */
  conMusica: boolean;
}

function claseDe(seccion: string): Clase {
  const t = normalizar(seccion);
  if (/^pre/.test(t)) return 'preestribillo';
  if (/^(?:estribillo|coro)/.test(t)) return 'estribillo';
  if (/^(?:estrofa|verso|parte)/.test(t)) return 'estrofa';
  if (/^puente/.test(t)) return 'puente';
  return '';
}

function separar(lineas: Linea[]): Estrofa[] {
  const estrofas: Estrofa[] = [];
  let actual: Estrofa | null = null;
  let clase: Clase = '';
  const abrir = () => {
    if (!actual) {
      actual = { orden: estrofas.length, clase, versos: [], conMusica: false };
      estrofas.push(actual);
      // El nombre vale para la estrofa que sigue, no para todas las que vengan después
      clase = '';
    }
    return actual;
  };
  lineas.forEach((l, n) => {
    if (l.tipo === 'vacia') actual = null;
    else if (l.tipo === 'seccion') {
      actual = null;
      clase = claseDe(l.texto);
    } else if (l.tipo === 'letra') {
      abrir().versos.push({
        n,
        texto: l.texto,
        limpio: normalizar(l.texto),
        acordes: l.marcas.filter((m) => leerAcorde(m.texto)).sort((a, b) => a.col - b.col),
        silabas: silabasDe(l.texto),
      });
    } else abrir().conMusica = true;
  });
  return estrofas.filter((e) => e.versos.length > 0);
}

const sumar = (versos: Verso[]) => versos.reduce((s, v) => s + v.silabas.length, 0);
const todoElTexto = (e: Estrofa) => e.versos.map((v) => v.limpio).join(' ');

interface Pareja {
  destino: Verso[];
  origen: Verso[];
}

/** Un verso puede venir cortado en dos o tres renglones, o dos versos juntos en uno. */
const PASOS = [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [2, 3], [3, 2]] as const;
const UNIR = 1.5;

/** Empareja los versos de dos estrofas por su largo en sílabas. El costo es la diferencia por sílaba. */
function emparejar(destino: Verso[], origen: Verso[]): { costo: number; parejas: Pareja[] } {
  let mejor: { costo: number; parejas: Pareja[] } = { costo: Infinity, parejas: [] };
  const total = Math.max(1, sumar(destino));
  // Una estrofa el doble de larga suele dar dos vueltas a los mismos acordes
  for (let vueltas = 1; vueltas <= 4; vueltas++) {
    const fuente = Array.from({ length: vueltas }, () => origen).flat();
    const D = destino.length;
    const O = fuente.length;
    const tabla: { costo: number; a: number; b: number }[][] = Array.from({ length: D + 1 }, () =>
      Array.from({ length: O + 1 }, () => ({ costo: Infinity, a: 0, b: 0 })),
    );
    tabla[0]![0]!.costo = 0;
    for (let i = 0; i <= D; i++) {
      for (let j = 0; j <= O; j++) {
        const { costo } = tabla[i]![j]!;
        if (costo === Infinity) continue;
        const probar = (a: number, b: number, extra: number) => {
          const celda = tabla[i + a]?.[j + b];
          if (celda && costo + extra < celda.costo) Object.assign(celda, { costo: costo + extra, a, b });
        };
        for (const [a, b] of PASOS) {
          if (i + a > D || j + b > O) continue;
          const d = destino.slice(i, i + a);
          const o = fuente.slice(j, j + b);
          const igual = a === 1 && b === 1 && d[0]!.limpio === o[0]!.limpio;
          probar(a, b, igual ? -2 : Math.abs(sumar(d) - sumar(o)) + (a + b - 2) * UNIR);
        }
        // Un renglón de más se queda sin acordes
        if (i < D) probar(1, 0, destino[i]!.silabas.length + UNIR);
      }
    }
    for (let j = 1; j <= O; j++) {
      const sobra = sumar(fuente.slice(j));
      const costo = (tabla[D]![j]!.costo + sobra * 0.25 + (vueltas - 1)) / total;
      if (costo >= mejor.costo) continue;
      const parejas: Pareja[] = [];
      for (let i = D, k = j; i > 0 || k > 0; ) {
        const { a, b } = tabla[i]![k]!;
        if (b) parejas.unshift({ destino: destino.slice(i - a, i), origen: fuente.slice(k - b, k) });
        i -= a;
        k -= b;
      }
      mejor = { costo, parejas };
    }
    if (O >= D * 2) break;
  }
  return mejor;
}

/** Última sílaba fuerte del verso: ahí cae el golpe, termine como termine la palabra. */
function golpeFinal(silabas: Silaba[]): number {
  const i = silabas.findLastIndex((s) => s.acentuada);
  return i < 0 ? silabas.length - 1 : i;
}

/** Pasa los acordes de unos versos a otros, cada uno a la sílaba que ocupa el mismo lugar. */
function copiar({ destino, origen }: Pareja, poner: (v: Verso, m: Marca) => void): void {
  const hacia = destino.flatMap((v) => v.silabas.map((s, i) => ({ ...s, verso: v, primera: i === 0 })));
  const desde = origen.flatMap((v) => v.silabas);
  if (!hacia.length || !desde.length) return;
  const finOrigen = golpeFinal(desde);
  const finDestino = golpeFinal(hacia);

  let previa = -1;
  let cola = 0;
  const ultimo = destino.at(-1)!;
  const alFinal = (texto: string, separacion = 0) => {
    const col = Math.max(cola, ultimo.texto.length + 1 + separacion);
    poner(ultimo, { col, texto, propuesto: true });
    cola = col + texto.length + 1;
  };

  let antes = 0;
  origen.forEach((v, k) => {
    for (const m of v.acordes) {
      if (k === origen.length - 1 && m.col >= v.texto.length) {
        alFinal(m.texto, m.col - v.texto.length);
        continue;
      }
      // Sobre un espacio, el acorde es de la palabra que sigue
      const enEspacio = !/\S/.test(v.texto[m.col] ?? ' ');
      const propia = enEspacio
        ? v.silabas.findIndex((s) => s.col >= m.col)
        : Math.max(0, v.silabas.findLastIndex((s) => s.col <= m.col));
      const i = antes + (propia < 0 ? v.silabas.length : propia);
      let lugar =
        i >= finOrigen ? finDestino + i - finOrigen : Math.round((i * finDestino) / Math.max(1, finOrigen));
      if (i > 0 && desde[i]?.acentuada && !hacia[lugar]?.acentuada) {
        lugar = [lugar + 1, lugar - 1].find((p) => p > previa && hacia[p]?.acentuada) ?? lugar;
      }
      lugar = Math.max(previa + 1, Math.min(lugar, hacia.length - 1));
      const s = hacia[lugar];
      if (!s) {
        alFinal(m.texto);
        continue;
      }
      poner(s.verso, { col: s.primera ? 0 : s.col, texto: m.texto, propuesto: true });
      previa = lugar;
    }
    antes += v.silabas.length;
  });
}

/** Datos de contacto, fechas y enlaces: comentarios de quien subió la canción, no letra. */
const esComentario = (v: Verso) => /@|https?:|www\.|\d{3}/i.test(v.texto);

const REPETIDA = 0.6;
const TOPE = 0.4;

/** Qué tan buena fuente es una estrofa para otra: cuanto más bajo, mejor. Null si no corresponde. */
function comparar(destino: Estrofa, origen: Estrofa, seRepite: boolean): { puntos: number; parejas: Pareja[] } | null {
  const mismoTexto = parecido(todoElTexto(destino), todoElTexto(origen));
  const { costo, parejas } = emparejar(destino.versos, origen.versos);
  if (mismoTexto >= REPETIDA) return { puntos: -mismoTexto, parejas };

  let puntos = costo;
  if (destino.clase && destino.clase === origen.clase) puntos -= 0.3;
  else if (destino.clase && origen.clase) return null;
  // Un estribillo o un puente no se parece a cualquier estrofa, aunque mida lo mismo
  else if (destino.clase && destino.clase !== 'estrofa') return null;
  else if (origen.clase && origen.clase !== 'estrofa') puntos += 0.2;
  if (seRepite) puntos += 0.15;
  // Los acordes se escriben la primera vez que aparece cada parte
  if (origen.orden > destino.orden) puntos += 0.25;
  return puntos <= TOPE ? { puntos, parejas } : null;
}

/** Devuelve la canción con los acordes propuestos, o null si no hay nada para proponer. */
export function proponerAcordes(lineas: Linea[]): Linea[] | null {
  const estrofas = separar(lineas);
  const cantidad = (e: Estrofa) => e.versos.reduce((s, v) => s + v.acordes.length, 0);
  const fuentes = estrofas.filter(
    (e) => cantidad(e) >= 2 && e.versos.filter((v) => v.acordes.length).length * 3 >= e.versos.length,
  );
  const vacias = estrofas.filter((e) => !e.conMusica && !cantidad(e) && !e.versos.some(esComentario));
  if (!fuentes.length || !vacias.length) return null;

  const textos = new Map(estrofas.map((e) => [e, todoElTexto(e)]));
  const repetidas = new Set(
    fuentes.filter((f) => estrofas.some((e) => e !== f && parecido(textos.get(e)!, textos.get(f)!) >= REPETIDA)),
  );
  const versosConAcordes = new Map<string, Verso>();
  for (const v of fuentes.flatMap((f) => f.versos)) {
    if (v.acordes.length && v.limpio.includes(' ') && !versosConAcordes.has(v.limpio)) versosConAcordes.set(v.limpio, v);
  }

  const propuestas = new Map<number, Marca[]>();
  const poner = (v: Verso, m: Marca) => propuestas.set(v.n, [...(propuestas.get(v.n) ?? []), m]);
  for (const e of vacias) {
    const mejor = fuentes
      .flatMap((f) => comparar(e, f, repetidas.has(f)) ?? [])
      .sort((a, b) => a.puntos - b.puntos)[0];
    // Un renglón suelto solo se completa si ya apareció igual en otro lado
    if (mejor && (e.versos.length > 1 || mejor.puntos <= -REPETIDA)) mejor.parejas.forEach((p) => copiar(p, poner));
    for (const v of e.versos) {
      const igual = versosConAcordes.get(v.limpio);
      if (!igual) continue;
      propuestas.delete(v.n);
      copiar({ destino: [v], origen: [igual] }, poner);
    }
  }
  if (!propuestas.size) return null;
  return lineas.map((l, n) => {
    const nuevas = propuestas.get(n);
    return nuevas ? { ...(l as LineaDeLetra), marcas: [...(l as LineaDeLetra).marcas, ...nuevas] } : l;
  });
}
