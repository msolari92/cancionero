/**
 * Dónde poner los dedos en la guitarra para cada acorde, con posiciones alternativas.
 * Los datos son de chords-db (licencia MIT, © 2016 David Rubert) y se bajan recién la primera vez que se piden.
 */
import { escribirAcorde, type FormatoAcordes } from './formatearAcorde';
import { leerAcorde, type Acorde } from './leerAcorde';

/** Cuerdas de la sexta (la más grave) a la primera. */
export interface Posicion {
  /** -1: no se toca; 0: al aire; si no, el traste. */
  trastes: number[];
  /** Qué dedo va en cada cuerda (1 índice ... 4 meñique), 0 si ninguno. */
  dedos: number[];
  /** Un dedo que aprieta varias cuerdas en el mismo traste. Cuerdas contadas desde la sexta (0). */
  cejillas: { traste: number; desde: number; hasta: number }[];
}

export interface Encontrado {
  posiciones: Posicion[];
  /** Si no está exactamente ese acorde: qué se muestra en su lugar. */
  aviso: string;
}

interface PosicionDeLaBase {
  frets: number[];
  fingers: number[];
  baseFret: number;
  barres: number[];
  capo?: boolean;
}
export interface BaseDeAcordes {
  chords: Record<string, { key: string; suffix: string; positions: PosicionDeLaBase[] }[]>;
}

export function convertirPosicion(p: PosicionDeLaBase): Posicion {
  const real = (f: number) => (f <= 0 ? f : f + p.baseFret - 1);
  const trastes = p.frets.map(real);
  const cejillas = p.barres.map((b) => {
    const traste = real(b);
    const dedo = p.fingers[trastes.indexOf(traste)] ?? 1;
    const cuerdas = trastes.flatMap((t, i) => (t === traste && p.fingers[i] === dedo ? [i] : []));
    if (!cuerdas.length) return [];
    const desde = p.capo ? trastes.findIndex((t) => t >= 0) : Math.min(...cuerdas);
    return [{ traste, desde, hasta: Math.max(...cuerdas) }];
  }).flat();
  return { trastes, dedos: p.fingers, cejillas };
}

/** Acordes de quinta: no están en la base, pero son fáciles de armar. */
function deQuinta(raiz: number): Posicion[] {
  const en = (cuerda: number, aire: number): Posicion => {
    const t = (raiz - aire + 12) % 12;
    const trastes = [-1, -1, -1, -1, -1, -1];
    trastes[cuerda] = t;
    trastes[cuerda + 1] = t + 2;
    trastes[cuerda + 2] = t + 2;
    const dedos = trastes.map((x, i) => (x < 0 ? 0 : i === cuerda ? (t ? 1 : 0) : t ? 3 + (i - cuerda - 1) : i - cuerda));
    return { trastes, dedos, cejillas: [] };
  };
  return [en(0, 4), en(1, 9)].sort((a, b) => Math.max(...a.trastes) - Math.max(...b.trastes));
}

const MAYOR: Record<string, string> = {
  '': 'major', '6': '6', '69': '69', '6/9': '69', '7': '7', '79': '9', '9': '9', '11': '11', '711': '11', '13': '13', '713': '13',
  maj7: 'maj7', maj9: 'maj9', maj79: 'maj9', maj11: 'maj11', maj13: 'maj13', maj7b5: 'maj7b5', 'maj7#5': 'maj7#5',
  sus: 'sus4', sus4: 'sus4', '4': 'sus4', sus2: 'sus2', '2': 'sus2', '7sus4': '7sus4', '7sus': '7sus4', '74': '7sus4', '47': '7sus4',
  add9: 'add9', add2: 'add9', dim: 'dim', dim7: 'dim7', aug: 'aug', '7b5': '7b5', '7#5': 'aug7', aug7: 'aug7', '7+5': 'aug7',
  '7b9': '7b9', '7#9': '7#9', '9b5': '9b5', '9#11': '9#11', alt: 'alt', '7alt': 'alt',
};
const MENOR: Record<string, string> = {
  '': 'minor', '6': 'm6', '69': 'm69', '6/9': 'm69', '7': 'm7', '79': 'm9', '9': 'm9', '11': 'm11', '711': 'm11',
  maj7: 'mmaj7', maj9: 'mmaj9', maj7b5: 'mmaj7b5', '7b5': 'm7b5', add9: 'madd9', add2: 'madd9',
};

/** El tipo de acorde como lo llama la base, o el más parecido que tenga (y cómo se escribe ese). */
export function tipoEnLaBase(menor: boolean, sufijo: string): { tipo: string; exacto: boolean; sufijo: string } {
  const tabla = menor ? MENOR : MAYOR;
  // "LA(9)" suele ser LAadd9; "LA7(9)", LA9
  if (/^\((?:9|2)\)$/.test(sufijo)) return { tipo: tabla.add9!, exacto: true, sufijo: 'add9' };
  const limpio = sufijo.replace(/[()]/g, '').replace(/,/g, '');
  if (limpio in tabla) return { tipo: tabla[limpio]!, exacto: true, sufijo: limpio };
  for (let largo = limpio.length - 1; largo > 0; largo--) {
    const parte = limpio.slice(0, largo);
    if (parte in tabla) return { tipo: tabla[parte]!, exacto: false, sufijo: parte };
  }
  return { tipo: tabla['']!, exacto: false, sufijo: '' };
}

let indice: Map<string, Posicion[]> | null = null;
const clave = (raiz: number, tipo: string, bajo: number | null = null) => `${raiz}|${tipo}|${bajo ?? ''}`;

export function armarIndice(base: BaseDeAcordes): Map<string, Posicion[]> {
  const mapa = new Map<string, Posicion[]>();
  for (const lista of Object.values(base.chords)) {
    for (const acorde of lista) {
      const raiz = leerAcorde(acorde.key)?.raiz;
      if (raiz === undefined) continue;
      const barra = acorde.suffix.indexOf('/');
      const posiciones = acorde.positions.map(convertirPosicion);
      if (barra < 0) mapa.set(clave(raiz, acorde.suffix), posiciones);
      else {
        const bajo = leerAcorde(acorde.suffix.slice(barra + 1))?.raiz;
        if (bajo !== undefined) mapa.set(clave(raiz, acorde.suffix.startsWith('m') ? 'minor' : 'major', bajo), posiciones);
      }
    }
  }
  return mapa;
}

async function cargar(): Promise<Map<string, Posicion[]>> {
  indice ??= armarIndice((await import('@tombatossals/chords-db/lib/guitar.json')).default);
  return indice;
}

/** Busca en un índice ya cargado. Sirve para probar sin bajar nada. */
export function buscarEn(mapa: Map<string, Posicion[]>, texto: string, formato: FormatoAcordes): Encontrado | null {
  const a = leerAcorde(texto);
  if (!a) return null;
  const nombre = (x: Acorde) => escribirAcorde(x, formato);
  const { tipo, exacto, sufijo } = tipoEnLaBase(a.menor, a.sufijo);
  const conBajo = a.bajo !== null && a.bajo !== a.raiz;
  if (a.sufijo === '5' && !a.menor && !conBajo) return { posiciones: deQuinta(a.raiz), aviso: '' };

  let posiciones = conBajo && exacto && (tipo === 'major' || tipo === 'minor') ? mapa.get(clave(a.raiz, tipo, a.bajo)) : undefined;
  const sinElBajo = conBajo && !posiciones;
  posiciones ??= mapa.get(clave(a.raiz, tipo));
  if (!posiciones) return null;
  if (exacto && !sinElBajo) return { posiciones, aviso: '' };
  const muestra = nombre({ ...a, sufijo, bajo: null });
  const bajo = sinElBajo ? `, sin el bajo ${nombre({ ...a, raiz: a.bajo!, menor: false, sufijo: '', bajo: null })}` : '';
  return { posiciones, aviso: `Se muestra ${muestra}${bajo}` };
}

export async function buscarPosiciones(texto: string, formato: FormatoAcordes): Promise<Encontrado | null> {
  return buscarEn(await cargar(), texto, formato);
}
