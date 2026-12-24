import { describe, expect, it } from 'vitest';
import { FORMATO_INICIAL } from '../src/acordes/formatearAcorde';
import { leerCuerpo, leerLinea } from '../src/cancion/cuerpo';
import { cortarTablatura } from '../src/lectura/acomodar';
import { acordesEnColumnas, armarBloques, partirVerso, type Medidor, type Pieza } from '../src/lectura/renglones';

/** Cada letra mide medio y cada letra de acorde, seis décimos. */
const medir: Medidor = (t, esAcorde) => t.length * (esAcorde ? 0.6 : 0.5);

function piezas(linea: string): Pieza[] {
  const l = leerLinea(linea);
  if (l.tipo !== 'letra') throw new Error('no es letra');
  return partirVerso(l.texto, l.marcas, FORMATO_INICIAL, medir);
}
/** Texto legible: grupos entre llaves, acordes entre corchetes, "_" por cada lugar extra. */
const dibujo = (linea: string) =>
  piezas(linea)
    .map((p) => {
      if (p.tipo === 'espacio') return ' ';
      if (p.tipo === 'texto') return p.texto;
      return `{${p.partes.map((x) => (x.tipo === 'texto' ? x.texto : x.tipo === 'acorde' ? `[${x.texto}]` : '_')).join('')}}`;
    })
    .join('');

describe('acordes sobre la letra', () => {
  it('el acorde pasa por encima de lo que sigue, sin abrir huecos', () => {
    expect(dibujo('[Lam]si la noche no pre[FA]gunta')).toBe('{[Lam]si la} noche no {pre[FA]gunta}');
  });

  it('un nombre más largo no se pega al siguiente', () => {
    expect(dibujo('[G/B]la [Am]luz')).toBe('{[SOL/SI]la_ [Lam]luz_}');
    expect(dibujo('a[F#m7]zu[G]les')).toBe('{a[Fa#m7]zu_[SOL]les_}');
  });

  it('nunca hay dos acordes encimados', () => {
    for (const linea of [
      '[G/B]la [Am]luz', 'a[F#m7]zu[G]les', '[Bm7b5]y [E7b9]a [Am]mí', 'voz   [A]   [G]', '[Db7]lu[Gb]na [Abmaj7]de [Bb]a[Eb]gua',
      '[C] [G]sol', 'no[C][G]che',
    ]) {
      let x = 0;
      let libre = 0;
      for (const p of piezas(linea)) {
        if (p.tipo === 'espacio') x += 0.5;
        else if (p.tipo === 'texto') x += medir(p.texto, false);
        else {
          for (const parte of p.partes) {
            if (parte.tipo === 'texto') x += medir(parte.texto, false);
            else if (parte.tipo === 'relleno') x += parte.ancho;
            else {
              expect(x, linea).toBeGreaterThanOrEqual(libre - 0.03);
              libre = x + medir(parte.texto, true);
            }
          }
          // El grupo contiene enteros a sus acordes: al cortar el renglón, ninguno se sale
          expect(x, linea).toBeGreaterThanOrEqual(libre - 0.03);
        }
      }
    }
  });

  it('no pierde letras ni acordes', () => {
    for (const linea of ['[Am]Luna de car[F]tón [C]  sobre', 'voz [A]  [G]', '[C]a[D]b[E]c d [F]', 'hola   vos  [G]che']) {
      const l = leerLinea(linea) as { texto: string; marcas: { texto: string }[] };
      const partes = piezas(linea).flatMap((p) => (p.tipo === 'grupo' ? p.partes : p.tipo === 'texto' ? [p] : []));
      expect(partes.flatMap((p) => (p.tipo === 'texto' ? [p.texto] : [])).join('').replace(/ /g, '')).toBe(l.texto.replace(/ /g, ''));
      expect(partes.filter((p) => p.tipo === 'acorde')).toHaveLength(l.marcas.length);
    }
  });

  it('un acorde en el espacio antes de una palabra viaja con esa palabra', () => {
    expect(dibujo('camino[G] despacio')).toBe('camino{[SOL] despacio}');
  });
});

describe('tablaturas', () => {
  const tab = ['e|--0--1--|--3--5--|', 'B|--1--1--|--0--0--|'].map((texto) => ({ texto, esAcorde: false }));

  it('se corta en una barra y con todas las cuerdas juntas', () => {
    expect(cortarTablatura(tab, 14).map((t) => t.map((l) => l.texto))).toEqual([
      ['e|--0--1--|', 'B|--1--1--|'],
      ['--3--5--|', '--0--0--|'],
    ]);
  });

  it('si entra, no se corta', () => expect(cortarTablatura(tab, 40)).toHaveLength(1));

  it('los acordes de arriba van en su columna y se juntan en el mismo bloque', () => {
    const bloques = armarBloques(leerCuerpo('[Am]         [F]\ne|--0--1--|--3--5--|\nB|--1--1--|--0--0--|'), FORMATO_INICIAL);
    expect(bloques).toHaveLength(1);
    expect(acordesEnColumnas({ texto: '', marcas: [{ col: 0, texto: 'F#m7' }, { col: 3, texto: 'G' }] }, FORMATO_INICIAL)).toBe('Fa#m7 SOL');
  });
});

describe('comentarios', () => {
  it('los renglones cortos de un comentario se leen como un párrafo', () => {
    const bloques = armarBloques(leerCuerpo('> Luego\n> Viene la segunda parte\n> Del riff. Ojo\n> Que el LAm va\n> Con bajo\n[Lam]Luna'), FORMATO_INICIAL);
    expect(bloques[0]).toEqual({ tipo: 'comentario', texto: 'Luego viene la segunda parte del riff. Ojo que el LAm va con bajo' });
    expect(bloques[1]).toMatchObject({ tipo: 'letra', texto: 'Luna' });
  });
});
