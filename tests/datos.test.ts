import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { enlaceDeBusqueda, limpiarDominio, pideVersionPC, ponerSitiosAlDia, SITIOS_INICIALES, soloParaVer, temaInicial, type Ajustes } from '../src/datos/ajustes';
import { buscar, prepararBuscador } from '../src/datos/buscar';
import { dejarEnBandeja, sacarDeBandeja } from '../src/datos/db';
import * as repo from '../src/datos/repositorio';
import {
  cambiosDesde, compararListas, compararRespaldo, crearRespaldo, leerRespaldo, nombreDeArchivo, resolverListas, resolverRespaldo,
} from '../src/datos/respaldo';
import type { Cancion, Lista } from '../src/datos/tipos';
import { conPreferidas, preferidaDe, versionesDe } from '../src/datos/versiones';
import { importar, type CancionImportada } from '../src/importar/importar';
import { LUNA, LUNA_AMERICANA } from './inventadas';
import { cancion as armar, lista } from './nubeDePrueba';

function inventar(titulo: string, artista: string, texto = LUNA): CancionImportada {
  const r = importar(texto);
  if (r.tipo !== 'cancion') throw new Error('mal');
  return { ...r.cancion, titulo, artista };
}

const VEREDA = 'RE         SOL\nVereda nueva de mi barrio\nLA         RE\nte espero siempre a las cuatro';

beforeEach(async () => {
  await repo.borrarParaSiempre(repo.verTodas().map((c) => c.id));
});

describe('guardar', () => {
  it('lo guardado sigue ahí al volver a abrir', async () => {
    const { cancion } = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    await repo.iniciar();
    expect(repo.obtener(cancion.id)).toEqual(cancion);
  });

  it('el mismo tema con otro texto queda como otra versión', async () => {
    const a = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    const b = await repo.agregar(inventar('LUNA DE CARTON', '', LUNA_AMERICANA));
    expect([a.estado, b.estado]).toEqual(['nueva', 'version']);
    expect(b.cancion.grupoVersion).toBe(a.cancion.grupoVersion);
    expect(repo.verTodas()).toHaveLength(2);
  });

  it('pegar dos veces lo mismo no duplica', async () => {
    const a = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    const b = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    expect(b).toEqual({ cancion: a.cancion, estado: 'repetida' });
  });

  it('borrar manda a la papelera y se puede recuperar', async () => {
    const { cancion } = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    await repo.borrar(cancion.id);
    expect(repo.obtener(cancion.id)!.borrada).not.toBeNull();
    expect(buscar(repo.verTodas(), 'luna')).toEqual([]);
    await repo.restaurar(cancion.id);
    expect(buscar(repo.verTodas(), 'luna')).toHaveLength(1);
  });

  it('la bandeja de Compartir entrega lo último y queda vacía', async () => {
    await dejarEnBandeja({ id: '1', titulo: '', texto: 'viejo', url: '', hora: 1 });
    await dejarEnBandeja({ id: '2', titulo: '', texto: 'nuevo', url: '', hora: 2 });
    expect((await sacarDeBandeja())?.texto).toBe('nuevo');
    expect(await sacarDeBandeja()).toBeNull();
  });
});

describe('versiones', () => {
  it('sin elegir aparecen todas; al elegir, solo la preferida', async () => {
    const a = (await repo.agregar(inventar('Luna de cartón', 'Los Inventados'))).cancion;
    const b = (await repo.agregar(inventar('Luna de cartón', '', LUNA_AMERICANA))).cancion;
    const c = (await repo.agregar(inventar('Vereda nueva', 'Trío Ficticio', VEREDA))).cancion;
    const ver = () => conPreferidas(repo.verTodas(), repo.verTodas()).map((x) => x.id).sort();
    expect(ver()).toEqual([a.id, b.id, c.id].sort());
    expect(preferidaDe(a, repo.verTodas())).toBeNull();

    await repo.alternarFavorita(a.id);
    await repo.preferir(b.id);
    expect(ver()).toEqual([b.id, c.id].sort());
    expect(conPreferidas(buscar(repo.verTodas(), 'luna'), repo.verTodas()).map((x) => x.id)).toEqual([b.id]);
    // La estrella no se pierde de vista
    expect(repo.obtener(b.id)!.favorita).toBe(true);
    expect(versionesDe(b, repo.verTodas())).toHaveLength(2);

    await new Promise((r) => setTimeout(r, 2));
    await repo.preferir(a.id);
    expect(ver()).toEqual([a.id, c.id].sort());
    await repo.dejarDePreferir(a.id);
    expect(ver()).toHaveLength(3);
  });

  it('si la preferida va a la papelera, vuelve a aparecer la otra', async () => {
    const a = (await repo.agregar(inventar('Luna de cartón', 'Los Inventados'))).cancion;
    const b = (await repo.agregar(inventar('Luna de cartón', '', LUNA_AMERICANA))).cancion;
    await repo.preferir(b.id);
    await repo.borrar(b.id);
    const vivas = repo.verTodas().filter((x) => x.borrada === null);
    expect(conPreferidas(vivas, repo.verTodas()).map((x) => x.id)).toEqual([a.id]);
  });
});

describe('buscar', () => {
  beforeEach(async () => {
    await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    await repo.agregar(inventar('Vereda nueva', 'Trío Ficticio', VEREDA));
  });

  it.each([
    ['luna', 'Luna de cartón'], ['LUNA DE CARTON', 'Luna de cartón'], ['lunna de karton', 'Luna de cartón'],
    ['inventados', 'Luna de cartón'], ['inbentados', 'Luna de cartón'], ['luna inventados', 'Luna de cartón'],
    ['quedate un rato mas vecina', 'Luna de cartón'], ['te espero siempre', 'Vereda nueva'], ['trio fic', 'Vereda nueva'],
    ['vere', 'Vereda nueva'], ['nueva vereda', 'Vereda nueva'], ['vereda nueva letra completa', 'Vereda nueva'],
  ])('"%s" encuentra %s', (texto, titulo) => {
    expect(buscar(repo.verTodas(), texto)[0]?.titulo).toBe(titulo);
  });

  it('el título pesa más que la letra', async () => {
    await repo.agregar(inventar('Barrio', 'Trío Ficticio', 'DO      FA\nuna canción cualquiera\nSOL     DO\nque no dice nada'));
    expect(buscar(repo.verTodas(), 'barrio').map((c) => c.titulo)).toEqual(['Barrio', 'Vereda nueva']);
  });

  it('lo que no está, no aparece', () => expect(buscar(repo.verTodas(), 'xilofón')).toEqual([]));
});

describe('el buscador se pone al día', () => {
  const a = armar('Farol prestado', '[Lam]una vereda ajena', { id: 'aa' });
  const b = armar('Mate lavado', '[DO]una cocina vacía', { id: 'bb' });
  const ids = (l: Cancion[], t: string) => buscar(l, t).map((c) => c.id);

  it('con lo que se corrige, se agrega o se borra', () => {
    expect(ids([a, b], 'farol')).toEqual(['aa']);
    const corregida = { ...a, titulo: 'Zaguán prestado', cuerpo: '[Lam]una esquina ajena' };
    expect(ids([corregida, b], 'farol')).toEqual([]);
    expect(ids([corregida, b], 'vereda')).toEqual([]);
    expect(ids([corregida, b], 'esquina')).toEqual(['aa']);
    expect(ids([{ ...corregida, borrada: 5 }, b], 'zaguan')).toEqual([]);
    expect(ids([corregida, b], 'zaguan')).toEqual(['aa']);
    expect(ids([b], 'zaguan')).toEqual([]);
  });
  it('se puede preparar de a ratos', () => {
    const muchas = Array.from({ length: 5 }, (_, i) => armar(`Rato ${i}`, 'letra', { id: `rato${i}` }));
    let vueltas = 0;
    for (let lugar = 2; !prepararBuscador(muchas, () => lugar-- > 0); lugar = 2) vueltas++;
    expect(vueltas).toBe(2);
    expect(ids(muchas, 'rato 4')[0]).toBe('rato4');
  });
});

describe('respaldo', () => {
  const AJUSTES: Ajustes = {
    formato: { cifrado: 'americano', alteraciones: 'bemoles' }, tema: 'claro', letraMinima: 17, sitios: SITIOS_INICIALES, resumir: true,
  };
  const ida = (canciones: Cancion[], listas: Lista[] = []) => leerRespaldo(JSON.stringify(crearRespaldo(canciones, listas, AJUSTES)));

  it('lleva también las listas, el rasgueo, la preferida y los ajustes', () => {
    const c = armar('Luna de cartón', '[Am]Luna', { rasgueo: '↓ ↓↑ | ✕', preferida: 7 });
    const l = lista('Peña', [c.id, 'otra']);
    const r = ida([c], [l, lista('Vieja', [], { borrada: 3 })]);
    expect(r.canciones).toEqual([c]);
    expect(r.listas).toEqual([l]);
    expect(r.ajustes).toEqual({ formato: AJUSTES.formato, tema: 'claro', sitios: SITIOS_INICIALES, resumir: true });
  });

  it('un respaldo de antes, sin listas ni ajustes, se recupera igual', () => {
    const viejo = { app: 'cancionero', version: 1, fecha: '', canciones: [{ id: 'a', titulo: 'Luna', cuerpo: '[Am]Luna' }] };
    expect(leerRespaldo(JSON.stringify(viejo))).toMatchObject({
      listas: [], ajustes: null, canciones: [{ id: 'a', rasgueo: '', preferida: 0, semitonos: 0 }],
    });
  });

  it('las listas no se duplican ni se pisan sin elegirlo', () => {
    const igual = lista('Igual', ['a']);
    const vieja = lista('Peña', ['a', 'b']);
    const nueva = lista('Nueva', ['c']);
    const mia = { ...vieja, temas: ['b'] };
    const r = ida([], [igual, vieja, nueva]);
    const c = compararListas([igual, mia], r);
    expect(c).toEqual({ nuevas: [nueva], iguales: 1, distintas: [{ mia, delRespaldo: vieja }] });
    expect(resolverListas(c, 'mias')).toEqual([nueva]);
    expect(resolverListas(c, 'respaldo')).toEqual([nueva, vieja]);
    const [, copia] = resolverListas(c, 'las-dos');
    expect(copia).toMatchObject({ nombre: 'Peña (del respaldo)', temas: ['a', 'b'] });
    expect(copia!.id).not.toBe(vieja.id);
    // Otra vez el mismo archivo no suma nada
    expect(compararListas([igual, mia, nueva, copia!], r)).toEqual({ nuevas: [], iguales: 3, distintas: [] });
  });

  it('cuenta lo que cambió desde el último', () => {
    const cosas = [armar('A', 'a', { actualizada: 10 }), armar('B', 'b', { actualizada: 20 }), lista('L', [], { actualizada: 30 }), armar('C', 'c', { actualizada: 40, borrada: 1 })];
    expect(cambiosDesde(10, cosas)).toBe(2);
  });

  it('ida y vuelta: no cambia nada y no duplica', async () => {
    await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    await repo.agregar(inventar('Vereda nueva', 'Trío Ficticio', VEREDA));
    const archivo = ida(repo.verTodas());
    expect(archivo.canciones).toEqual(repo.verTodas());
    const c = compararRespaldo(repo.verTodas(), archivo);
    expect(c).toEqual({ nuevas: [], iguales: 2, distintas: [] });
    expect(resolverRespaldo(c, 'las-dos')).toEqual([]);
  });

  it('en un dispositivo vacío, trae todo', async () => {
    await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    const archivo = ida(repo.verTodas());
    expect(compararRespaldo([], archivo).nuevas).toHaveLength(1);
  });

  it('si la corregí después del respaldo, avisa y puedo conservar las dos', async () => {
    const { cancion } = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    const archivo = ida(repo.verTodas());
    await repo.cambiar(cancion.id, { notas: 'más lenta' });
    const c = compararRespaldo(repo.verTodas(), archivo);
    expect(c.distintas).toHaveLength(1);
    expect(resolverRespaldo(c, 'mias')).toEqual([]);
    expect(resolverRespaldo(c, 'respaldo')[0]!.id).toBe(cancion.id);
    const [copia] = resolverRespaldo(c, 'las-dos');
    expect(copia!.id).not.toBe(cancion.id);
    expect(copia!.grupoVersion).toBe(cancion.grupoVersion);

    // Recuperar otra vez el mismo archivo no suma una tercera
    await repo.guardarTalCual([copia!]);
    expect(compararRespaldo(repo.verTodas(), archivo)).toEqual({ nuevas: [], iguales: 1, distintas: [] });
  });

  it('recupera una que está en la papelera', async () => {
    const { cancion } = await repo.agregar(inventar('Luna de cartón', 'Los Inventados'));
    const archivo = ida(repo.verTodas());
    await repo.borrar(cancion.id);
    expect(compararRespaldo(repo.verTodas(), archivo).nuevas.map((c) => c.id)).toEqual([cancion.id]);
  });

  it('rechaza archivos que no son respaldos, con un mensaje claro', () => {
    expect(() => leerRespaldo('hola')).toThrow(/no es un respaldo/);
    expect(() => leerRespaldo('{"a":1}')).toThrow(/no es un respaldo/);
    expect(() => leerRespaldo('{"app":"cancionero","version":9,"canciones":[]}')).toThrow(/más nueva/);
  });

  it('ignora lo que viene roto', () => {
    const r = leerRespaldo('{"app":"cancionero","version":1,"canciones":[null,5,{"titulo":"A","cuerpo":"b","enlace":"javascript:x","cejilla":99}]}');
    expect(r.canciones).toHaveLength(1);
    expect(r.canciones[0]).toMatchObject({ titulo: 'A', enlace: '', cejilla: 12 });
  });

  it('nombre del archivo', () => {
    expect(nombreDeArchivo(new Date(2027, 0, 5))).toBe('cancionero-respaldo-2027-01-05.json');
  });
});

describe('de día o de noche', () => {
  it('arranca de día, también si había quedado guardado el oscuro de antes', () => {
    expect(temaInicial({})).toBe('claro');
    expect(temaInicial({ tema: 'oscuro' })).toBe('claro');
  });
  it('respeta lo que se eligió a mano', () => {
    expect(temaInicial({ tema: 'oscuro', temaElegido: true })).toBe('oscuro');
    expect(temaInicial({ tema: 'claro', temaElegido: true })).toBe('claro');
  });
});

describe('sitios', () => {
  const anteriores = ['cifraclub', 'ultimate', 'web', 'lacuerda', 'songsterr', 'chordify'].map((id) => ({
    id, nombre: id, dominio: '', activo: id !== 'chordify',
  }));

  it('quien no tocó el orden usa el de fábrica; si lo cambió, se respeta', () => {
    expect(ponerSitiosAlDia(undefined)).toBe(SITIOS_INICIALES);
    expect(ponerSitiosAlDia(anteriores)).toBe(SITIOS_INICIALES);
    expect(ponerSitiosAlDia([...anteriores].reverse()).map((s) => s.id)).toEqual(anteriores.map((s) => s.id).reverse());
    expect(ponerSitiosAlDia(anteriores.slice(0, 2)).map((s) => s.id)).toEqual([
      'cifraclub', 'ultimate', 'lacuerda', 'songsterr', 'web', 'chordify',
    ]);
  });

  it('LaCuerda pide la versión para computadoras solo en el celular', () => {
    expect(pideVersionPC('lacuerda', 'Android Chrome Mobile Safari')).toBe(true);
    expect(pideVersionPC('lacuerda', 'Android Chrome Safari')).toBe(false);
    expect(pideVersionPC('cifraclub', 'Android Chrome Mobile Safari')).toBe(false);
    expect(soloParaVer('songsterr')).toBe(true);
  });

  it('arma la búsqueda limitada al sitio', () => {
    expect(enlaceDeBusqueda({ dominio: 'lacuerda.net' }, 'luna de cartón')).toBe(
      'https://www.google.com/search?q=luna%20de%20cart%C3%B3n%20site%3Alacuerda.net',
    );
  });
  it.each([
    ['https://www.ejemplo.com/acordes?x=1', 'ejemplo.com'], ['ejemplo.com.ar', 'ejemplo.com.ar'], ['Ejemplo.COM', 'ejemplo.com'],
    ['hola', ''], ['', ''], ['dos palabras.com', ''],
  ])('%s → %s', (a, b) => expect(limpiarDominio(a)).toBe(b));
});
