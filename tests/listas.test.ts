import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  agregarAHoy, agregarTema, borrarLista, borrarListasParaSiempre, crearLista, diaDeHoy, idDeHoy, iniciarListas, nombreDeLista, obtenerLista,
  ponerTemas, reemplazarEnListas, renombrarLista, reordenar, sacarTema, temasDe, verListas,
} from '../src/datos/listas';
import { combinarListas } from '../src/nube/combinarListas';
import { cancion, ConListas, Dispositivo, lista, NubeDePrueba, tranquilos } from './nubeDePrueba';
import type { ContenidoDeLista } from '../src/nube/combinarListas';

describe('la lista de hoy', () => {
  beforeEach(() => borrarListasParaSiempre(verListas().map((l) => l.id)));

  it('un asado que sigue después de medianoche es del mismo día', () => {
    expect(diaDeHoy(new Date(2027, 0, 5, 21, 30))).toBe('2027-01-05');
    expect(diaDeHoy(new Date(2027, 0, 6, 3, 15))).toBe('2027-01-05');
    expect(diaDeHoy(new Date(2027, 0, 6, 6, 0))).toBe('2027-01-06');
    expect(diaDeHoy(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-31');
  });

  it('se arma sola, en orden y sin repetir', async () => {
    for (const id of ['a', 'b', 'a', 'c']) await agregarAHoy(id);
    expect(obtenerLista(idDeHoy())).toMatchObject({ temas: ['a', 'b', 'c'], dia: diaDeHoy(), nombre: '', borrada: null });
    await sacarTema(idDeHoy(), 'b');
    expect(obtenerLista(idDeHoy())!.temas).toEqual(['a', 'c']);
  });

  it('si se borró, la próxima empieza de cero', async () => {
    await agregarAHoy('a');
    await borrarLista(idDeHoy());
    await agregarAHoy('b');
    expect(obtenerLista(idDeHoy())).toMatchObject({ temas: ['b'], borrada: null });
  });

  it('nombres', () => {
    const ahora = new Date(2027, 0, 5, 22);
    expect(nombreDeLista({ nombre: '', dia: '2027-01-05' }, ahora)).toBe('Hoy');
    expect(nombreDeLista({ nombre: '', dia: '2027-01-02' }, ahora)).toBe('Lista del sábado 2/1');
    expect(nombreDeLista({ nombre: '', dia: '2026-12-24' }, ahora)).toBe('Lista del jueves 24/12/2026');
    expect(nombreDeLista({ nombre: 'Peña', dia: '2027-01-05' }, ahora)).toBe('Peña');
  });
});

describe('mis listas', () => {
  it('se guardan y siguen ahí al volver a abrir', async () => {
    const l = await crearLista('  Cumple  ');
    await agregarTema(l.id, 'a');
    await agregarTema(l.id, 'b');
    await ponerTemas(l.id, ['b', 'a']);
    await renombrarLista(l.id, 'Cumple grande');
    await iniciarListas();
    expect(obtenerLista(l.id)).toMatchObject({ nombre: 'Cumple grande', temas: ['b', 'a'] });
  });

  it('muestra las que están, y ordenar no pierde las que no se ven', () => {
    const a = cancion('A', '[C]a');
    const b = cancion('B', '[C]b', { borrada: 5 });
    const c = cancion('C', '[C]c');
    const l = lista('Peña', [a.id, b.id, 'no-llego', c.id]);
    expect(temasDe(l, new Map([a, b, c].map((x) => [x.id, x]))).map((x) => x.titulo)).toEqual(['A', 'C']);
    expect(reordenar(l.temas, [c.id, a.id])).toEqual([c.id, b.id, 'no-llego', a.id]);
  });
});

describe('listas en dos dispositivos', () => {
  const junta = (local: Partial<ContenidoDeLista>, remota: Partial<ContenidoDeLista>, base: Partial<ContenidoDeLista> | null) => {
    const armar = (x: Partial<ContenidoDeLista>) => ({ nombre: 'Peña', dia: '', temas: [], creada: 1, actualizada: 1, borrada: null, ...x });
    return combinarListas(armar(local), base && armar(base), armar(remota));
  };

  it('se suman los temas de los dos y se respeta lo que se sacó', () => {
    expect(junta({ temas: ['a', 'b', 'x'], actualizada: 3 }, { temas: ['b', 'y'], actualizada: 2 }, { temas: ['a', 'b'] }).temas).toEqual(['b', 'y', 'x']);
  });
  it('si uno ordenó y el otro agregó, quedan las dos cosas', () => {
    const temas = junta({ temas: ['c', 'a', 'b'], actualizada: 2 }, { temas: ['a', 'b', 'c', 'd'], actualizada: 3 }, { temas: ['a', 'b', 'c'] }).temas;
    expect([...temas].sort()).toEqual(['a', 'b', 'c', 'd']);
    const solo = junta({ temas: ['c', 'a', 'b'], actualizada: 2 }, { temas: ['a', 'b', 'c'], nombre: 'Otra', actualizada: 3 }, { temas: ['a', 'b', 'c'] });
    expect(solo).toMatchObject({ temas: ['c', 'a', 'b'], nombre: 'Otra' });
  });
  it('si en uno se borró y en el otro se cambió, se queda', () => {
    expect(junta({ borrada: 9, temas: ['a'], actualizada: 9 }, { temas: ['a', 'b'], actualizada: 2 }, { temas: ['a'] })).toMatchObject({ borrada: null, temas: ['a', 'b'] });
    expect(junta({ borrada: 9, temas: ['a'], actualizada: 9 }, { temas: ['a'] }, { temas: ['a'] }).borrada).toBe(9);
  });

  it('la de hoy, armada sin señal en los dos, termina siendo una sola', async () => {
    const nube = new NubeDePrueba<ContenidoDeLista>();
    const celular = new ConListas(nube);
    const tablet = new ConListas(nube);
    celular.agregar(lista('', ['a', 'b'], { id: 'hoy-2027-01-05', dia: '2027-01-05' }));
    tablet.agregar(lista('', ['b', 'c'], { id: 'hoy-2027-01-05', dia: '2027-01-05' }));
    celular.sinc.conectar();
    await tranquilos(celular);
    tablet.sinc.conectar();
    await tranquilos(celular, tablet);
    expect([...celular.lista.values()]).toEqual([...tablet.lista.values()]);
    expect([...celular.lista.values()][0]!.temas.sort()).toEqual(['a', 'b', 'c']);

    // Un cambio y un borrado para siempre también pasan
    tablet.cambiar('hoy-2027-01-05', { nombre: 'Asado', temas: ['c'] });
    await tranquilos(celular, tablet);
    expect(celular.lista.get('hoy-2027-01-05')).toMatchObject({ nombre: 'Asado', temas: ['c'] });
    celular.borrarParaSiempre('hoy-2027-01-05');
    await tranquilos(celular, tablet);
    expect(tablet.lista.size).toBe(0);
    expect([celular.estado, tablet.estado]).toEqual(Array(2).fill({ fase: 'al-dia', pendientes: 0, rechazadas: 0 }));
    // Y se puede volver a armar
    tablet.agregar(lista('', ['z'], { id: 'hoy-2027-01-05', dia: '2027-01-05' }));
    await tranquilos(celular, tablet);
    expect(celular.lista.get('hoy-2027-01-05')!.temas).toEqual(['z']);
  });

  it('si una canción traída en los dos quedó como una sola, la lista la sigue teniendo', async () => {
    const nube = new NubeDePrueba();
    const celular = new Dispositivo(nube);
    const tablet = new Dispositivo(nube);
    const a = cancion('Luna de cartón', '[Am]Luna');
    const b = cancion('Luna de cartón', '[Am]Luna');
    celular.agregar(a);
    tablet.agregar(b);
    celular.sinc.conectar();
    await tranquilos(celular);
    tablet.sinc.conectar();
    await tranquilos(celular, tablet);
    expect(tablet.reemplazos).toEqual([[b.id, a.id]]);

    const l = await crearLista('Peña');
    await ponerTemas(l.id, ['x', b.id, a.id]);
    await reemplazarEnListas(tablet.reemplazos);
    expect(obtenerLista(l.id)!.temas).toEqual(['x', a.id]);
  });
});
