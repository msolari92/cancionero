import { describe, expect, it } from 'vitest';
import { nombresParaArreglar } from '../src/datos/nombres';
import { completar, type Cancion } from '../src/datos/tipos';
import { importar, type Pistas } from '../src/importar/importar';
import { LUNA } from './inventadas';
import { LACUERDA_PC } from './sitios';

function guardada(texto: string, cambios: Partial<Cancion>, pistas?: Pistas): Cancion {
  const r = importar(texto, pistas);
  if (r.tipo !== 'cancion') throw new Error(r.tipo);
  const id = cambios.id ?? 'a';
  return completar({
    ...r.cancion, id, grupoVersion: id, notas: '', favorita: false, creada: 0, actualizada: 0, tocada: 0, borrada: null, ...cambios,
  }) as Cancion;
}
const proponer = (...canciones: Cancion[]) => nombresParaArreglar(canciones).map((a) => a.nuevo);

describe('arreglar nombres ya guardados', () => {
  it.each([
    ['el artista como título', LACUERDA_PC, 'Trío Ficticio'],
    ['"Artista: Tema" con los botones pegados', LACUERDA_PC, 'Trío Ficticio: Patio de tizaConexiónInscripción'],
    ['"Tema - Artista" todo junto', LUNA, 'Patio de tiza - Trío Ficticio'],
  ])('%s', (_, texto, titulo) => {
    // Con la marca o sin ella: en "Editar" se quita al guardar
    for (const revisar of [['artista'], []] as Cancion['revisar'][]) {
      expect(proponer(guardada(texto, { titulo, artista: '', revisar }))).toMatchObject([{ titulo: 'Patio de tiza', artista: 'Trío Ficticio' }]);
    }
  });

  it('no toca lo que está bien, lo escrito a mano ni la papelera', () => {
    expect(proponer(guardada(LACUERDA_PC, {}))).toEqual([]);
    expect(proponer(guardada(LACUERDA_PC, { titulo: 'La del patio', artista: '', revisar: [] }))).toEqual([]);
    expect(proponer(guardada(LACUERDA_PC, { titulo: 'Trío Ficticio', artista: '', borrada: 1 }))).toEqual([]);
    expect(proponer(guardada(LUNA, { titulo: 'Luna de cartón', artista: '' }))).toEqual([]);
  });

  it('conserva las otras marcas para revisar', () => {
    const [nuevo] = proponer(guardada(LACUERDA_PC, { titulo: 'Trío Ficticio', artista: '', revisar: ['artista', 'acordes'] }));
    expect(nuevo!.revisar).toEqual(['acordes']);
  });
});
