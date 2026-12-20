import { describe, expect, it } from 'vitest';
import { FORMATO_INICIAL } from '../src/acordes/formatearAcorde';
import { nombrarCorrimiento, transponerAcorde, transponerLineas } from '../src/acordes/transponer';
import { escribirCuerpo, leerCuerpo } from '../src/cancion/cuerpo';
import { sanear } from '../src/datos/respaldo';
import { completar, corrimiento } from '../src/datos/tipos';
import { contenidoDe, iguales } from '../src/nube/combinar';
import { cancion } from './nubeDePrueba';

const t = (acorde: string, n: number) => transponerAcorde(acorde, n, FORMATO_INICIAL);

describe('cambiar el tono', () => {
  it.each([
    ['DO', 2, 'RE'],
    ['Lam', 2, 'Sim'],
    ['SI', 1, 'DO'],
    ['DO', -1, 'SI'],
    ['Am7', 3, 'DOm7'.replace('DO', 'Do')],
    ['G/B', 2, 'LA/DO#'],
    ['Bm7b5', 1, 'DOm7b5'.replace('DO', 'Do')],
    ['E7b9', 5, 'LA7b9'],
    ['Fa#m', -6, 'DOm'.replace('DO', 'Do')],
    ['REsus4', 12, 'REsus4'],
    ['x2', 3, 'x2'],
    ['N.C.', 3, 'N.C.'],
  ])('%s con %i semitonos → %s', (acorde, n, esperado) => expect(t(acorde, n)).toBe(esperado));

  it('respeta el formato elegido, también los bemoles', () => {
    expect(transponerAcorde('C', 1, { cifrado: 'americano', alteraciones: 'bemoles' })).toBe('Db');
    expect(transponerAcorde('C', 1, { cifrado: 'latino', alteraciones: 'bemoles' })).toBe('REb');
    expect(transponerAcorde('Am/G', 1, { cifrado: 'americano', alteraciones: 'sostenidos' })).toBe('A#m/G#');
  });

  it('corre todos los acordes de la canción y deja la letra igual', () => {
    const lineas = leerCuerpo('{Intro}\n[Am]  [F]  x2\n[Am]Luna de car[F]tón\ne|--0--1--|--3--5--|');
    expect(escribirCuerpo(transponerLineas(lineas, 2, FORMATO_INICIAL))).toBe('{Intro}\n[Sim]  [SOL]  x2\n[Sim]Luna de car[SOL]tón\ne|--0--1--|--3--5--|');
    expect(transponerLineas(lineas, 12, FORMATO_INICIAL)).toBe(lineas);
  });

  it('nombra el corrimiento por el camino más corto', () => {
    expect([0, 1, 2, 6, 7, 11, -1, -7, 12].map(nombrarCorrimiento)).toEqual(['', '+1', '+2', '+6', '−5', '−1', '−1', '+5', '']);
  });
});

describe('cejilla', () => {
  it('poner cejilla baja los acordes para que suene igual; sacarla los sube', () => {
    expect(corrimiento({ semitonos: 0, cejilla: 0, cejillaUso: 2 })).toBe(-2);
    expect(corrimiento({ semitonos: 0, cejilla: 3, cejillaUso: 0 })).toBe(3);
    expect(corrimiento({ semitonos: 0, cejilla: 3, cejillaUso: null })).toBe(0);
    expect(corrimiento({ semitonos: 2, cejilla: 0, cejillaUso: 2 })).toBe(0);
  });
});

describe('canciones guardadas antes de que existieran el tono y la velocidad', () => {
  it('toman los valores iniciales y no cuentan como cambiadas', () => {
    const { semitonos: _s, cejillaUso: _c, velocidad: _v, ...vieja } = cancion('Vieja', '[Am]letra');
    const completa = completar(vieja);
    expect(completa).toMatchObject({ semitonos: 0, cejillaUso: null, velocidad: 0 });
    expect(iguales(contenidoDe(completa), completar(contenidoDe(vieja as never)))).toBe(true);
    expect(sanear({ ...vieja })).toMatchObject({ semitonos: 0, cejillaUso: null, velocidad: 0 });
  });

  it('lo que viene de afuera se acota', () => {
    expect(sanear({ cuerpo: 'x', semitonos: 14, cejillaUso: 40, velocidad: 99 })).toMatchObject({ semitonos: 2, cejillaUso: 12, velocidad: 30 });
    expect(sanear({ cuerpo: 'x', semitonos: -3, cejillaUso: 0 })).toMatchObject({ semitonos: -3, cejillaUso: 0 });
  });
});
