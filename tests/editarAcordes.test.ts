import { describe, expect, it } from 'vitest';
import { FORMATO_INICIAL, type FormatoAcordes } from '../src/acordes/formatearAcorde';
import { leerAcorde } from '../src/acordes/leerAcorde';
import { leerCuerpo } from '../src/cancion/cuerpo';
import {
  acordesDeLaCancion, agregarAlFinal, alFinal, armarAcorde, fijarPropuestos, hayPropuestosEnLaParte, leerEscrito,
  lugarExtra, moverAcorde, notasEn, ponerAcorde, quitarAcorde, TIPOS, trozosDe,
} from '../src/cancion/editarAcordes';
import { proponerAcordes } from '../src/cancion/proponer';

/** Cómo se ve el verso en el editor: "|" separa sílabas, "·" separa palabras, el acorde va entre corchetes. */
function ver(renglon: string): string {
  const l = leerCuerpo(renglon)[0]!;
  if (l.tipo !== 'letra') throw new Error(l.tipo);
  const { trozos, finales } = trozosDe(l.texto, l.marcas);
  const celda = (c: { texto: string; marca?: { texto: string } }) => (c.marca ? `[${c.marca.texto}]` : '') + c.texto;
  return (
    trozos.map((t) => (t.tipo === 'espacio' ? (t.celda.marca ? celda(t.celda) : '·') : t.celdas.map(celda).join('|'))).join('') +
    finales.map((c) => ` ${celda(c)}`).join('')
  );
}

describe('el verso partido en sílabas', () => {
  it.each([
    ['Luna de cartón', 'Lu|na·de·car|tón'],
    ['[Lam]Luna de car[FA]tón', '[Lam]Lu|na·de·car|[FA]tón'],
    ['Lu[Lam]na', 'Lu|[Lam]na'],
    ['(oh) la noche', '(|oh)·la·no|che'],
    ['[Lam] Luna', '[Lam] Lu|na'],
    ['Luna [SOL]', 'Lu|na [SOL]'],
    ['Luna     [SOL]  [RE]', 'Lu|na [SOL] [RE]'],
    ['Lu[Lam]na', 'Lu|[Lam]na'],
  ])('%s', (renglon, esperado) => expect(ver(renglon)).toBe(esperado));

  it('cada celda empieza donde dice', () => {
    const { trozos } = trozosDe('Quedate un rato', []);
    const celdas = trozos.flatMap((t) => (t.tipo === 'palabra' ? t.celdas : [t.celda]));
    expect(celdas.map((c) => c.texto).join('')).toBe('Quedate un rato');
    for (const c of celdas) expect('Quedate un rato'.slice(c.col, c.col + c.texto.length)).toBe(c.texto);
  });
});

const CANCION = `{Estrofa}
[Lam]Luna de car[FA]tón
nadie apagó la luz
[DO]  [SOL]  x2

[MI]Tiza blanca`;

describe('poner, cambiar, mover y borrar', () => {
  it('pone un acorde en una sílaba sin tocar los demás renglones', () => {
    const nuevo = ponerAcorde(CANCION, 2, 6, 'SOL');
    expect(nuevo.split('\n')[2]).toBe('nadie [SOL]apagó la luz');
    expect(nuevo.split('\n').filter((_, i) => i !== 2)).toEqual(CANCION.split('\n').filter((_, i) => i !== 2));
  });

  it('cambia el acorde que ya estaba', () => {
    expect(ponerAcorde(CANCION, 1, 11, 'FA7').split('\n')[1]).toBe('[Lam]Luna de car[FA7]tón');
  });

  it('pone un acorde al final del verso, separado de la última palabra', () => {
    expect(ponerAcorde(CANCION, 2, alFinal('nadie apagó la luz'), 'MI').split('\n')[2]).toBe('nadie apagó la luz [MI]');
  });

  it('borra', () => {
    expect(quitarAcorde(CANCION, 1, 0).split('\n')[1]).toBe('Luna de car[FA]tón');
    expect(quitarAcorde(CANCION, 1, 3)).toBe(CANCION);
  });

  it('mueve de sílaba en sílaba, saltando las ocupadas', () => {
    let r = moverAcorde(CANCION, 1, 11, -1)!;
    expect(r.cuerpo.split('\n')[1]).toBe('[Lam]Luna de [FA]cartón');
    r = moverAcorde(r.cuerpo, 1, r.col, -1)!;
    expect(r.cuerpo.split('\n')[1]).toBe('[Lam]Luna [FA]de cartón');
    r = moverAcorde(r.cuerpo, 1, r.col, -1)!;
    // La primera sílaba está ocupada: no hay más lugar
    expect(r.cuerpo.split('\n')[1]).toBe('[Lam]Lu[FA]na de cartón');
    expect(moverAcorde(r.cuerpo, 1, r.col, -1)).toBeNull();
    // Y hacia la derecha llega hasta después de la última palabra
    let d = moverAcorde(CANCION, 1, 11, 1)!;
    expect(d.cuerpo.split('\n')[1]).toBe('[Lam]Luna de cartón [FA]');
    expect(moverAcorde(d.cuerpo, 1, d.col, 1)).toBeNull();
    d = moverAcorde(d.cuerpo, 1, d.col, -1)!;
    expect(d.cuerpo.split('\n')[1]).toBe('[Lam]Luna de car[FA]tón');
  });

  it('en un renglón solo de acordes, mover cambia el orden', () => {
    const r = moverAcorde(CANCION, 3, 0, 1)!;
    expect(r.cuerpo.split('\n')[3]).toBe('[SOL]  [DO]  x2');
    expect(moverAcorde(r.cuerpo, 3, r.col, 1)).toBeNull();
  });

  it('suma acordes al final de un renglón de acordes y lo saca si queda vacío', () => {
    const { cuerpo } = agregarAlFinal(CANCION, 3, 'MI');
    expect(leerCuerpo(cuerpo)[3]).toMatchObject({ tipo: 'acordes' });
    expect(cuerpo.split('\n')[3]).toMatch(/^\[DO\] {2}\[SOL\] {2}x2 +\[MI\]$/);
    const solo = 'uno\n[DO]\ndos';
    expect(quitarAcorde(solo, 1, 0)).toBe('uno\ndos');
  });

  it('no toca secciones ni tablaturas', () => {
    expect(ponerAcorde(CANCION, 0, 0, 'DO')).toBe(CANCION);
    const tab = 'e|---0---3---|\nB|---1---0---|';
    expect(ponerAcorde(tab, 0, 0, 'DO')).toBe(tab);
  });
});

describe('acordes propuestos', () => {
  const CON_HUECOS = `[Lam]Luna de car[FA]tón
[DO]nadie apagó la [SOL]luz

Luna de cartón
nadie apagó la luz

{Puente}
Otra cosa distinta`;
  const propuestos = proponerAcordes(leerCuerpo(CON_HUECOS));

  it('se pasan a la letra solo los de la parte que se corrige', () => {
    expect(propuestos).not.toBeNull();
    expect(hayPropuestosEnLaParte(propuestos, 3)).toBe(true);
    expect(hayPropuestosEnLaParte(propuestos, 0)).toBe(false);
    expect(hayPropuestosEnLaParte(propuestos, 7)).toBe(false);
    const fijado = fijarPropuestos(CON_HUECOS, propuestos, 4);
    expect(fijado.split('\n').slice(3, 5)).toEqual(['[Lam]Luna de car[FA]tón', '[DO]nadie apagó la [SOL]luz']);
    expect(fijado.split('\n').slice(0, 3)).toEqual(CON_HUECOS.split('\n').slice(0, 3));
    expect(proponerAcordes(leerCuerpo(fijado))).toBeNull();
  });

  it('o todos juntos', () => {
    expect(fijarPropuestos(CON_HUECOS, propuestos)).toBe(fijarPropuestos(CON_HUECOS, propuestos, 3));
    expect(fijarPropuestos(CON_HUECOS, null)).toBe(CON_HUECOS);
  });
});

describe('elegir un acorde', () => {
  it('ofrece primero los que más usa la canción, en el formato elegido', () => {
    const lineas = leerCuerpo('[Am]uno [F]dos [Am]tres\n[C]  [Am]  x2\n[G]cuatro');
    expect(acordesDeLaCancion(lineas, FORMATO_INICIAL)).toEqual(['Lam', 'FA', 'DO', 'SOL']);
    expect(acordesDeLaCancion(lineas, { cifrado: 'americano', alteraciones: 'sostenidos' })).toEqual(['Am', 'F', 'C', 'G']);
  });

  const formatos: FormatoAcordes[] = [
    FORMATO_INICIAL,
    { cifrado: 'latino', alteraciones: 'bemoles' },
    { cifrado: 'americano', alteraciones: 'sostenidos' },
    { cifrado: 'americano', alteraciones: 'bemoles' },
  ];
  it.each(formatos.map((f) => [`${f.cifrado} con ${f.alteraciones}`, f] as const))('todo lo que se arma se vuelve a leer igual (%s)', (_, formato) => {
    for (let raiz = 0; raiz < 12; raiz++) {
      for (const tipo of TIPOS) {
        for (const bajo of [null, (raiz + 7) % 12]) {
          const nombre = armarAcorde(raiz, tipo, bajo, formato);
          expect(leerAcorde(nombre), nombre).toMatchObject({ raiz, menor: tipo.menor, sufijo: tipo.sufijo, bajo });
        }
      }
    }
  });

  it.each([
    [0, 'Mayor', null, 'DO'],
    [9, 'm', null, 'Lam'],
    [6, 'm7', null, 'Fa#m7'],
    [11, 'm7b5', null, 'Sim7b5'],
    [9, 'm', 7, 'Lam/SOL'],
    [2, 'sus4', null, 'REsus4'],
  ])('nota %i, tipo %s, bajo %s → %s', (raiz, tipo, bajo, esperado) => {
    expect(armarAcorde(raiz, TIPOS.find((t) => t.nombre === tipo)!, bajo, FORMATO_INICIAL)).toBe(esperado);
  });

  it('las doce notas', () => {
    expect(notasEn(FORMATO_INICIAL)).toEqual(['DO', 'DO#', 'RE', 'RE#', 'MI', 'FA', 'FA#', 'SOL', 'SOL#', 'LA', 'LA#', 'SI']);
  });

  it('lo escrito a mano', () => {
    expect(leerEscrito(' am7 ', FORMATO_INICIAL)).toBe('Lam7');
    expect(leerEscrito('Bb', FORMATO_INICIAL)).toBe('LA#');
    expect(leerEscrito('x2', FORMATO_INICIAL)).toBe('x2');
    expect(leerEscrito('', FORMATO_INICIAL)).toBeNull();
    expect(leerEscrito('[DO]', FORMATO_INICIAL)).toBeNull();
    expect(leerEscrito('a'.repeat(30), FORMATO_INICIAL)).toBeNull();
  });
});

describe('lugar para que los acordes no se pisen', () => {
  /** Cada letra mide 0,5 y cada letra de un acorde, 0,6. */
  const medir = (t: string, esAcorde: boolean) => t.length * (esAcorde ? 0.6 : 0.5);
  const extra = (renglon: string) => {
    const l = leerCuerpo(renglon)[0]!;
    if (l.tipo !== 'letra') throw new Error(l.tipo);
    return Object.fromEntries([...lugarExtra(l.texto, l.marcas, FORMATO_INICIAL, medir)].map(([c, e]) => [c, Math.round(e * 100) / 100]));
  };
  it('un acorde corto sobre una palabra larga no necesita nada', () => expect(extra('[DO]Quedate un rato')).toEqual({}));
  it('si choca con el siguiente, se agranda el espacio entre palabras', () => {
    // "Fa#m7" mide 3 + 0,3 de aire; hasta "rato" hay "un " = 1,5
    expect(extra('[Fa#m7]un [SOL]rato')).toEqual({ 2: 1.8, 8: 0.1 });
  });
  it('dentro de una palabra, el lugar va justo antes del acorde siguiente', () => {
    expect(extra('[Lam]ca[SOL]sa')).toEqual({ 2: 1.1, 5: 1.1 });
  });
  it('el último acorde deja lugar antes del final del verso', () => {
    expect(extra('casa [Lam7]sol')).toEqual({ 9: 1.2 });
  });
});
