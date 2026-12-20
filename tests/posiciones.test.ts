import { describe, expect, it } from 'vitest';
import base from '@tombatossals/chords-db/lib/guitar.json';
import { FORMATO_INICIAL } from '../src/acordes/formatearAcorde';
import { armarIndice, buscarEn, convertirPosicion, tipoEnLaBase } from '../src/acordes/posiciones';

const indice = armarIndice(base);
const buscar = (acorde: string) => buscarEn(indice, acorde, FORMATO_INICIAL);
const primera = (acorde: string) => buscar(acorde)?.posiciones[0]?.trastes;

describe('diagramas de acordes', () => {
  it('encuentra los acordes de siempre, en latino y en americano', () => {
    expect(primera('DO')).toEqual([-1, 3, 2, 0, 1, 0]);
    expect(primera('C')).toEqual([-1, 3, 2, 0, 1, 0]);
    expect(primera('Lam')).toEqual([-1, 0, 2, 2, 1, 0]);
    expect(primera('MI')).toEqual([0, 2, 2, 1, 0, 0]);
    expect(primera('Rem')).toEqual([-1, -1, 0, 2, 3, 1]);
    expect(primera('SOL7')).toEqual([3, 2, 0, 0, 0, 1]);
  });

  it('trae varias posiciones para elegir', () => {
    expect(buscar('LA')!.posiciones.length).toBeGreaterThanOrEqual(3);
  });

  it('los sostenidos y bemoles son el mismo acorde', () => {
    expect(primera('FA#m')).toEqual(primera('SOLbm'));
    expect(primera('LA#')).toEqual(primera('Bb'));
    expect(primera('DO#')).toEqual(primera('Db'));
  });

  it('pasa los trastes a la posición real del mástil y marca la cejilla', () => {
    // FA con cejilla en el primer traste
    expect(buscar('FA')!.posiciones[0]).toEqual({
      trastes: [1, 3, 3, 2, 1, 1],
      dedos: [1, 3, 4, 2, 1, 1],
      cejillas: [{ traste: 1, desde: 0, hasta: 5 }],
    });
    const alto = convertirPosicion({ frets: [-1, -1, 1, 1, 1, 4], fingers: [0, 0, 1, 1, 1, 4], barres: [1], baseFret: 5 });
    expect(alto).toEqual({ trastes: [-1, -1, 5, 5, 5, 8], dedos: [0, 0, 1, 1, 1, 4], cejillas: [{ traste: 5, desde: 2, hasta: 4 }] });
  });

  it('acordes con bajo', () => {
    expect(buscar('SOL/SI')).toMatchObject({ aviso: '' });
    expect(primera('SOL/SI')).toEqual([-1, 2, 0, 0, 3, 3]);
    expect(primera('Lam/SOL')).toEqual(primera('Am/G'));
    expect(buscar('MI7/SOL#')!.aviso).toBe('Se muestra MI7, sin el bajo SOL#');
  });

  it('los tipos poco comunes muestran el más parecido y lo avisan', () => {
    expect(buscar('Sim7b5')!.aviso).toBe('');
    expect(buscar('REsus4')!.aviso).toBe('');
    expect(buscar('LA7(9)')!.aviso).toBe('');
    expect(buscar('DO7b9')!.aviso).toBe('');
    expect(buscar('LA7#11')!.aviso).toBe('Se muestra LA7');
    expect(buscarEn(indice, 'A7#11', { cifrado: 'americano', alteraciones: 'sostenidos' })!.aviso).toBe('Se muestra A7');
  });

  it('arma los de quinta, que no están en la base', () => {
    expect(primera('MI5')).toEqual([0, 2, 2, -1, -1, -1]);
    expect(primera('LA5')).toEqual([-1, 0, 2, 2, -1, -1]);
    expect(buscar('SOL5')!.posiciones.map((p) => p.trastes)).toEqual([
      [3, 5, 5, -1, -1, -1],
      [-1, 10, 12, 12, -1, -1],
    ]);
  });

  it('lo que no es un acorde no tiene diagrama', () => {
    expect(buscar('x2')).toBeNull();
    expect(buscar('N.C.')).toBeNull();
  });

  it('nombres de la base', () => {
    expect(tipoEnLaBase(true, '7')).toMatchObject({ tipo: 'm7', exacto: true });
    expect(tipoEnLaBase(false, 'maj7')).toMatchObject({ tipo: 'maj7', exacto: true });
    expect(tipoEnLaBase(false, '(9)')).toMatchObject({ tipo: 'add9', exacto: true });
  });

  it('todos los acordes de la base quedan en el índice', () => {
    // 12 notas por todos los tipos, más los acordes con bajo
    expect(indice.size).toBeGreaterThan(500);
    for (const lista of indice.values()) for (const p of lista) expect(p.trastes).toHaveLength(6);
  });
});
