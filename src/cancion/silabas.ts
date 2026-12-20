/** Separa un verso en sílabas para saber dónde puede ir un acorde. Con palabras de otros idiomas, aproxima. */
export interface Silaba {
  /** Dónde empieza, contando letras desde 0. */
  col: number;
  acentuada: boolean;
}

const FUERTE = /[aeoáéíóúàèìòùâêôãõ]/i;
const VOCAL = /[aeiouáéíóúüàèìòùâêôãõ]/i;
const JUNTAS = /^(?:[pbtdcgfk]r|[pbcgfk]l|ch|ll|rr|qu|gu|sh|th)$/i;

/** Dónde empieza cada sílaba de una palabra. */
function cortes(palabra: string): number[] {
  const esVocal = (i: number) =>
    VOCAL.test(palabra[i] ?? '') || (/y/i.test(palabra[i] ?? '') && !VOCAL.test(palabra[i + 1] ?? ''));
  const nucleos: { desde: number; hasta: number }[] = [];
  for (let i = 0; i < palabra.length; i++) {
    if (!esVocal(i)) continue;
    const previo = nucleos.at(-1);
    // Dos vocales seguidas son una sola sílaba, salvo que las dos sean fuertes: "le-ón", "dí-a"
    const pegadas = previo?.hasta === i && !(FUERTE.test(palabra[i - 1]!) && FUERTE.test(palabra[i]!));
    if (pegadas) previo!.hasta = i + 1;
    else nucleos.push({ desde: i, hasta: i + 1 });
  }
  return nucleos.map((n, k) => {
    if (!k) return 0;
    const medio = palabra.slice(nucleos[k - 1]!.hasta, n.desde);
    if (medio.length < 2) return n.desde - medio.length;
    return n.desde - (JUNTAS.test(medio.slice(-2)) ? 2 : 1);
  });
}

function acentuada(palabra: string, inicios: number[]): number {
  const tilde = palabra.search(/[áéíóú]/i);
  if (tilde >= 0) return inicios.findLastIndex((c) => c <= tilde);
  return /[aeiouns]$/i.test(palabra) ? Math.max(0, inicios.length - 2) : inicios.length - 1;
}

/** Palabras cortas que casi nunca llevan el golpe. */
const DEBILES = new Set(
  'a al con de del e el en la las le les lo los me mi mis ni nos o os para por que se si sin su sus te tu tus un una y'.split(' '),
);

export function silabasDe(verso: string): Silaba[] {
  return [...verso.matchAll(/\p{L}+/gu)].flatMap((m) => {
    const inicios = cortes(m[0]);
    // Sin vocales no hay sílaba propia ("mm", "shh"), pero se canta igual
    if (!inicios.length) return [{ col: m.index, acentuada: false }];
    const golpe = DEBILES.has(m[0].toLowerCase()) ? -1 : acentuada(m[0], inicios);
    return inicios.map((c, i) => ({ col: m.index + c, acentuada: i === golpe }));
  });
}
