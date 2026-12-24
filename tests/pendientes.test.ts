import { describe, expect, it } from 'vitest';
import { cualTachar } from '../src/datos/pendientes';
import { importar } from '../src/importar/importar';

const LARGO = 'Los Que No Van Nunca A Ningún Lado';

describe('tachar los temas pendientes', () => {
  const lista = [`Hola - ${LARGO}`, `Lluvia - ${LARGO}`, 'Vereda nueva - Trío Ficticio', 'luna inventados', 'Hola - Trío Ficticio'];

  it.each([
    ['Lluvia', LARGO, 1], ['Hola', LARGO, 0], ['Hola', 'Trío Ficticio', 4], ['VEREDA NUEVA', '', 2], ['Luna', 'Los Inventados', 3],
    ['Vereda nueba', 'Trio Ficticio', 2],
  ])('"%s" de "%s" tacha el que corresponde', (titulo, artista, cual) => expect(cualTachar(lista, titulo, artista)).toBe(cual));

  it('otro tema del mismo artista no tacha nada', () => {
    expect(cualTachar(lista, 'Tormenta', LARGO)).toBe(-1);
    expect(cualTachar(lista, 'Patio de atrás', 'Trío Ficticio')).toBe(-1);
    expect(cualTachar([], 'Hola', LARGO)).toBe(-1);
  });
});

describe('buscado como "Tema - Artista"', () => {
  const traer = (encabezado: string, busqueda: string) => {
    const r = importar(`${encabezado}\n\nLam        FA\nEsta es una letra inventada\nDO         SOL\npara probar el orden`, { busqueda });
    return r.tipo === 'cancion' ? [r.cancion.titulo, r.cancion.artista] : [];
  };
  it('no confunde el título con el artista, aunque tenga el nombre más largo', () => {
    expect(traer(`Hola - ${LARGO}`, `Hola - ${LARGO}`)).toEqual(['Hola', LARGO]);
    expect(traer(`${LARGO} - Hola`, `Hola - ${LARGO}`)).toEqual(['Hola', LARGO]);
    expect(traer(`Hola - ${LARGO}`, `Hola ${LARGO}`)).toEqual(['Hola', LARGO]);
    expect(traer(`${LARGO} - Hola`, 'hola')).toEqual(['Hola', LARGO]);
  });
});
