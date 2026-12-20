/** Minúsculas, sin tildes ni signos, con espacios simples. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(previa[j]! + 1, fila[j - 1]! + 1, previa[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = fila;
  }
  return previa[b.length]!;
}

/** Qué tan parecidos son dos textos, de 0 a 1, palabra por palabra y perdonando errores de tipeo. */
export function parecido(a: string, b: string): number {
  const x = normalizar(a).split(' ').filter(Boolean);
  const y = normalizar(b).split(' ').filter(Boolean);
  if (!x.length || !y.length) return 0;
  const libres = [...y];
  let comunes = 0;
  for (const p of x) {
    const tolerancia = p.length >= 8 ? 2 : p.length >= 4 ? 1 : 0;
    const i = libres.findIndex((q) => Math.abs(p.length - q.length) <= tolerancia && distancia(p, q) <= tolerancia);
    if (i >= 0) {
      comunes++;
      libres.splice(i, 1);
    }
  }
  return (2 * comunes) / (x.length + y.length);
}

const ENLACES = new Set([
  'de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'o', 'a', 'en', 'con', 'the', 'of', 'and', 'da', 'do', 'dos',
]);

/** Si el texto vino TODO EN MAYÚSCULAS o todo en minúsculas, lo deja legible. */
export function arreglarMayusculas(texto: string, esNombre: boolean): string {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const parejo = limpio === limpio.toUpperCase() || limpio === limpio.toLowerCase();
  if (!parejo || !/\p{L}{2}/u.test(limpio)) return limpio;
  const bajo = limpio.toLowerCase();
  const inicial = (p: string) => p.replace(/\p{L}/u, (l) => l.toUpperCase());
  if (!esNombre) return inicial(bajo);
  return bajo
    .split(' ')
    .map((p, i) => (i > 0 && ENLACES.has(p) ? p : inicial(p)))
    .join(' ');
}
