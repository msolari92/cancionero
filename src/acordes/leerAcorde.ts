/**
 * Lee un acorde escrito en cifrado latino (SOL, MIm, FA#m7) o americano (G, Em, F#m7)
 * y lo pasa a una forma común: nota 0-11 (0 = DO), si es menor, el tipo y el bajo.
 */
export type Sistema = 'latino' | 'americano';

export interface Acorde {
  raiz: number;
  menor: boolean;
  /** Lo que sigue a la nota, sin la "m" de menor: "7", "maj7", "7b5", "sus4"... */
  sufijo: string;
  bajo: number | null;
  sistema: Sistema;
  /** Escrito de una forma que puede significar dos cosas (por ejemplo "LAM"). */
  dudoso: boolean;
}

const NOTAS_LATINAS: Record<string, number> = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
const NOTAS_AMERICANAS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

const RAIZ_LATINA = /^(DO|RE|MI|FA|SOL|LA|SI|Do|Re|Mi|Fa|Sol|La|Si|do|re|mi|fa|sol|la|si)/;
const RAIZ_AMERICANA = /^[A-Ga-g]/;

interface Nota {
  valor: number;
  resto: string;
}

function leerNota(texto: string, sistema: Sistema): Nota | null {
  const hallado = (sistema === 'latino' ? RAIZ_LATINA : RAIZ_AMERICANA).exec(texto);
  if (!hallado) return null;
  const nombre = hallado[0];
  const base = (sistema === 'latino' ? NOTAS_LATINAS : NOTAS_AMERICANAS)[nombre.toLowerCase()]!;
  let resto = texto.slice(nombre.length);
  let valor = base;
  if (/^[#♯]/.test(resto)) {
    valor += 1;
    resto = resto.slice(1);
  } else if (/^[b♭]/.test(resto)) {
    valor -= 1;
    resto = resto.slice(1);
  } else if (sistema === 'latino' && nombre === nombre.toUpperCase() && /^B/.test(resto)) {
    // "MIB" escrito todo en mayúsculas
    valor -= 1;
    resto = resto.slice(1);
  }
  return { valor: (valor + 12) % 12, resto };
}

type Pieza = [RegExp, (m: RegExpExecArray) => string];

// El orden importa: primero lo más largo.
const PIEZAS: Pieza[] = [
  [/^(?:maj|MAJ|Maj|ma|M|Δ|△)(7|9|11|13)/, (m) => `maj${m[1]}`],
  [/^(?:Δ|△)/, () => 'maj7'],
  [/^7M/, () => 'maj7'],
  [/^(?:dim|DIM|Dim|º|°)(7?)/, (m) => `dim${m[1]}`],
  [/^o7/, () => 'dim7'],
  [/^(?:aug|AUG|Aug)/, () => 'aug'],
  [/^(?:sus|SUS|Sus)([24]?)/, (m) => `sus${m[1]}`],
  [/^(?:add|ADD|Add)(2|4|6|9|11|13)/, (m) => `add${m[1]}`],
  [/^(?:no|NO|omit|OMIT)(3|5)/, (m) => `no${m[1]}`],
  [/^alt/, () => 'alt'],
  [/^([#♯b♭+-])(11|13|2|4|5|6|9)/, (m) => m[1]!.replace('♯', '#').replace('♭', 'b') + m[2]],
  [/^(69|11|13|2|4|5|6|7|9)([+-]?)/, (m) => m[1]! + m[2]!],
  [/^\/(11|13|4|5|6|9)([+-]?)/, (m) => `/${m[1]}${m[2]}`],
  [/^\+/, () => 'aug'],
];

function leerPiezas(texto: string, dentroDeParentesis: boolean): string | null {
  let resto = texto;
  let salida = '';
  while (resto) {
    if (!dentroDeParentesis && resto[0] === '(') {
      const fin = resto.indexOf(')');
      if (fin < 2) return null;
      const adentro = leerPiezas(resto.slice(1, fin), true);
      if (adentro === null) return null;
      salida += `(${adentro})`;
      resto = resto.slice(fin + 1);
      continue;
    }
    if (dentroDeParentesis && salida && /^[,/ ]/.test(resto)) {
      salida += resto[0];
      resto = resto.slice(1);
      continue;
    }
    let avanzo = false;
    for (const [patron, escribir] of PIEZAS) {
      const m = patron.exec(resto);
      if (m) {
        salida += escribir(m);
        resto = resto.slice(m[0].length);
        avanzo = true;
        break;
      }
    }
    if (!avanzo) return null;
  }
  return salida;
}

function leerTipo(
  texto: string,
  sistema: Sistema,
): { menor: boolean; sufijo: string; dudoso: boolean } | null {
  let resto = texto;
  let menor = false;
  let dudoso = false;

  const semidisminuido = /^ø7?/.exec(resto);
  if (semidisminuido) {
    const cola = leerPiezas(resto.slice(semidisminuido[0].length), false);
    return cola === null ? null : { menor: true, sufijo: `7b5${cola}`, dudoso: false };
  }

  const marcaMenor = /^(?:min|MIN|Min|m(?!aj|a\d))/.exec(resto);
  if (marcaMenor) {
    menor = true;
    resto = resto.slice(marcaMenor[0].length);
    if (sistema === 'americano' && marcaMenor[0] === 'm' && /^i(?![a-z])/.test(resto)) resto = resto.slice(1);
  } else if (/^-(?!5|9|1[13])/.test(resto)) {
    // "MI-" y "MI-7" son formas de escribir menor
    menor = true;
    resto = resto.slice(1);
  } else if (/^M(?!AJ|IN)/.test(resto)) {
    dudoso = true;
    if (!/^M(?:7|9|11|13)/.test(resto)) resto = resto.slice(1);
  } else if (/^(?:maj|MAJ|Maj)(?!\d)/.test(resto)) {
    resto = resto.slice(3);
  }

  const sufijo = leerPiezas(resto, false);
  return sufijo === null ? null : { menor, sufijo, dudoso };
}

function leerCon(texto: string, sistema: Sistema): Acorde | null {
  const raiz = leerNota(texto, sistema);
  if (!raiz) return null;

  let cuerpo = raiz.resto;
  let bajo: number | null = null;
  const barra = cuerpo.lastIndexOf('/');
  if (barra >= 0) {
    const notaBajo = leerNota(cuerpo.slice(barra + 1), sistema);
    if (notaBajo && notaBajo.resto === '') {
      bajo = notaBajo.valor;
      cuerpo = cuerpo.slice(0, barra);
    }
  }
  const tipo = leerTipo(cuerpo, sistema);
  if (!tipo) return null;
  return { raiz: raiz.valor, ...tipo, bajo, sistema };
}

const memoria = new Map<string, Acorde | null>();

/** Devuelve el acorde, o null si el texto no es un acorde. */
export function leerAcorde(texto: string): Acorde | null {
  const conocido = memoria.get(texto);
  if (conocido !== undefined) return conocido;
  // Primero latino: "Do7" es DO7 y no un RE raro. "Fadd9" falla en latino y sale como F + add9.
  const acorde = texto.length > 16 ? null : (leerCon(texto, 'latino') ?? leerCon(texto, 'americano'));
  if (memoria.size > 5000) memoria.clear();
  memoria.set(texto, acorde);
  return acorde;
}
