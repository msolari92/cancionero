import { describe, expect, it } from 'vitest';
import { convertirAcorde, type FormatoAcordes } from '../src/acordes/formatearAcorde';
import { leerAcorde } from '../src/acordes/leerAcorde';

const casos = (lista: [string, string][], formato?: FormatoAcordes) =>
  it.each(lista)('%s → %s', (entrada, salida) => expect(convertirAcorde(entrada, formato)).toBe(salida));

describe('formato por defecto: latino con sostenidos', () => {
  describe('las doce notas en americano', () =>
    casos([
      ['C', 'DO'], ['C#', 'DO#'], ['D', 'RE'], ['D#', 'RE#'], ['E', 'MI'], ['F', 'FA'],
      ['F#', 'FA#'], ['G', 'SOL'], ['G#', 'SOL#'], ['A', 'LA'], ['A#', 'LA#'], ['B', 'SI'],
    ]));

  describe('bemoles a la nota equivalente', () =>
    casos([
      ['REb', 'DO#'], ['MIb', 'RE#'], ['SOLb', 'FA#'], ['LAb', 'SOL#'], ['SIb', 'LA#'], ['DOb', 'SI'], ['FAb', 'MI'],
      ['Db', 'DO#'], ['Eb', 'RE#'], ['Gb', 'FA#'], ['Ab', 'SOL#'], ['Bb', 'LA#'], ['Cb', 'SI'], ['Fb', 'MI'],
      ['B♭', 'LA#'], ['F♯m', 'Fa#m'], ['MIB', 'RE#'],
    ]));

  describe('MI# y SI#', () => casos([['MI#', 'FA'], ['SI#', 'DO'], ['E#', 'FA'], ['B#', 'DO'], ['E#m', 'Fam']]));

  describe('mayores en mayúsculas', () =>
    casos([
      ['RE', 'RE'], ['Re', 'RE'], ['re', 'RE'], ['re7', 'RE7'], ['D7', 'RE7'], ['Gmaj7', 'SOLmaj7'], ['SOLmaj7', 'SOLmaj7'],
      ['GM7', 'SOLmaj7'], ['G7M', 'SOLmaj7'], ['Gadd9', 'SOLadd9'], ['Fadd9', 'FAadd9'], ['Faug', 'FAaug'], ['sol', 'SOL'],
      ['Dsus4', 'REsus4'], ['RESUS4', 'REsus4'], ['G5', 'SOL5'], ['Bdim', 'SIdim'], ['Bº', 'SIdim'], ['C6/9', 'DO6/9'],
      ['A7(9)', 'LA7(9)'], ['C+', 'DOaug'],
    ]));

  describe('menores con solo la inicial en mayúscula', () =>
    casos([
      ['Dm', 'Rem'], ['REm', 'Rem'], ['rem', 'Rem'], ['MIm', 'Mim'], ['mim', 'Mim'], ['FA#m', 'Fa#m'], ['FA#m7', 'Fa#m7'],
      ['F#m7', 'Fa#m7'], ['fa#m7', 'Fa#m7'], ['Am7', 'Lam7'], ['LA-7', 'Lam7'], ['MI-', 'Mim'], ['Gmin', 'Solm'],
      ['SOLm', 'Solm'], ['Bbm', 'La#m'], ['Am(maj7)', 'Lam(maj7)'], ['Em9', 'Mim9'],
    ]));

  describe('los bemoles del tipo de acorde no se tocan', () =>
    casos([
      ['Bm7b5', 'Sim7b5'], ['E7b9', 'MI7b9'], ['Bm7(b5)', 'Sim7(b5)'], ['MI7b9', 'MI7b9'], ['Bb7b9', 'LA#7b9'],
      ['Ebm7b5', 'Re#m7b5'], ['Bø', 'Sim7b5'], ['G7#9', 'SOL7#9'],
    ]));

  describe('el bajo también se convierte', () =>
    casos([
      ['DO/SIb', 'DO/LA#'], ['G/B', 'SOL/SI'], ['SOL/SI', 'SOL/SI'], ['sol/si', 'SOL/SI'], ['Am/G', 'Lam/SOL'],
      ['D/F#', 'RE/FA#'], ['C/Bb', 'DO/LA#'], ['LAb/MIb', 'SOL#/RE#'], ['Am7/E', 'Lam7/MI'], ['C/E#', 'DO/FA'],
    ]));
});

describe('otros formatos', () => {
  describe('americano con sostenidos', () =>
    casos(
      [['Sim7b5', 'Bm7b5'], ['SIb', 'A#'], ['SOL/SI', 'G/B'], ['FA#m7', 'F#m7'], ['DO/SIb', 'C/A#'], ['lam', 'Am']],
      { cifrado: 'americano', alteraciones: 'sostenidos' },
    ));
  describe('latino con bemoles', () =>
    casos(
      [['LA#', 'SIb'], ['A#m', 'Sibm'], ['D#m7b5', 'Mibm7b5'], ['C/A#', 'DO/SIb'], ['G#', 'LAb'], ['E7b9', 'MI7b9']],
      { cifrado: 'latino', alteraciones: 'bemoles' },
    ));
  describe('americano con bemoles', () =>
    casos([['LA#', 'Bb'], ['Re#m', 'Ebm']], { cifrado: 'americano', alteraciones: 'bemoles' }));
});

describe('cosas que no son acordes', () => {
  it.each([
    'Solo', 'solo', 'mia', 'Dame', 'fama', 'rema', 'Mima', 'mimi', 'cama', 'Dale', 'Gol', 'Fe', 'Bebe', 'lado', 'dos',
    'sino', 'Hola', 'x2', '', '7', 'Adiós', 'misa', 'Día', 'E3', 'Remo', 'sola', 'Sila', 'Add', 'Domingo',
  ])('%s', (palabra) => expect(leerAcorde(palabra)).toBeNull());

  it('deja igual lo que no es acorde', () => expect(convertirAcorde('x2')).toBe('x2'));
});

it('convertir dos veces da lo mismo', () => {
  for (const a of ['Bm7b5', 'C/Bb', 'F#m7', 'Gmaj7', 'Dsus4', 'A7(b9)', 'Bº', 'C+', 'Am(maj7)', 'C6/9']) {
    expect(convertirAcorde(convertirAcorde(a))).toBe(convertirAcorde(a));
  }
});

it('marca como dudoso lo que puede ser mayor o menor', () => {
  expect(leerAcorde('LAM')?.dudoso).toBe(true);
  expect(leerAcorde('LAm')?.dudoso).toBe(false);
});
