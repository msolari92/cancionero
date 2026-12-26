import { describe, expect, it } from 'vitest';
import { FORMATO_INICIAL } from '../src/acordes/formatearAcorde';
import { convertirCuerpo, escribirCuerpo, leerCuerpo, type Linea } from '../src/cancion/cuerpo';
import { leerSeccion } from '../src/cancion/secciones';
import { importar, type CancionImportada, type Pistas } from '../src/importar/importar';
import { CHORDPRO, CON_TABLATURA, LUNA, LUNA_AMERICANA, PAGINA_ENTERA, TRAMPOSA } from './inventadas';
import { LARGA, PAGINA_LARGA } from './larga';
import { proponerAcordes } from '../src/cancion/proponer';
import { CIFRA_CELULAR, CIFRA_CON_COMENTARIOS, CIFRA_PC, LACUERDA_PC, ULTIMATE_CELULAR, ULTIMATE_PC } from './sitios';

function traer(texto: string, pistas?: Pistas): CancionImportada {
  const r = importar(texto, pistas);
  if (r.tipo !== 'cancion') throw new Error(`No salió una canción: ${r.tipo}`);
  return r.cancion;
}
const lineasDe = (c: CancionImportada): Linea[] => leerCuerpo(c.cuerpo);
/** Las primeras letras que quedan debajo de cada acorde. */
function debajo(l: Linea, largo = 3): string[] {
  return 'marcas' in l ? l.marcas.map((m) => `${m.texto}:${l.texto.slice(m.col, m.col + largo)}`) : [];
}
const buscar = (c: CancionImportada, texto: string) => lineasDe(c).find((l) => 'texto' in l && l.texto.includes(texto))!;

describe('posición de los acordes', () => {
  it('cada acorde queda sobre su sílaba', () => {
    const c = traer(LUNA);
    expect(debajo(buscar(c, 'Luna de cartón'))).toEqual(['Lam:Lun', 'FA:re ']);
    expect(debajo(buscar(c, 'nadie apagó'))).toEqual(['DO:nad', 'SOL/SI:uz ']);
    expect(debajo(buscar(c, 'Quedate'))).toEqual(['FA:Que', 'SOL:ato', 'Lam:cin']);
  });

  it('al pasar a nombres más largos, no se mueve ninguno', () => {
    const c = traer(LUNA_AMERICANA);
    const antes = lineasDe(c);
    const despues = leerCuerpo(convertirCuerpo(c.cuerpo, FORMATO_INICIAL));
    expect(despues.map((l) => ('marcas' in l ? l.marcas.map((m) => m.col) : []))).toEqual(
      antes.map((l) => ('marcas' in l ? l.marcas.map((m) => m.col) : [])),
    );
    expect(convertirCuerpo(c.cuerpo, FORMATO_INICIAL)).toContain('[DO]nadie apagó la l[SOL/SI]uz del fondo');
  });

  it('respeta sangrías y tabulaciones', () => {
    const c = traer('    RE      LAm\n    Vereda nueva\n\tSOL\tRE\n\tcamino por la vereda');
    expect(debajo(buscar(c, 'Vereda nueva'))).toEqual(['RE:Ver', 'LAm:uev']);
    expect(debajo(buscar(c, 'camino'))).toEqual(['SOL:cam', 'RE:or ']);
  });

  it('un acorde después del final de la letra no se pierde', () => {
    const c = traer('RE           LA   SOL\nCorta la voz\nRE   SOL\nhola vos');
    expect(buscar(c, 'Corta')).toMatchObject({ marcas: [{ col: 0 }, { col: 13 }, { col: 18 }] });
  });

  it('vuelve a juntar las líneas cuando el sitio copia un renglón vacío entre cada una', () => {
    const separada = LUNA.split('\n').filter(Boolean).join('\n\n');
    expect(debajo(buscar(traer(separada), 'Luna de cartón'))).toEqual(['Lam:Lun', 'FA:re ']);
  });

  it('entiende minúsculas, guiones y barras', () => {
    const c = traer('intro: lam-fa-do-sol\n\nlam        fa#m7\nvereda nueva y sol\n| RE | SOL | RE | LA7 |');
    expect(debajo(buscar(c, 'vereda'))).toEqual(['lam:ver', 'fa#m7:a y']);
    const renglones = lineasDe(c).filter((l) => l.tipo === 'acordes');
    expect(renglones.map((l) => l.marcas.map((m) => m.texto))).toEqual([
      ['lam', 'fa', 'do', 'sol'],
      ['RE', 'SOL', 'RE', 'LA7'],
    ]);
  });
});

describe('palabras de la letra que parecen acordes', () => {
  it('"la la la", "si la" y "mi sol" quedan como letra', () => {
    const c = traer(TRAMPOSA);
    const letras = lineasDe(c).flatMap((l) => (l.tipo === 'letra' ? [l.texto] : []));
    expect(letras).toEqual([
      'La la la, la la la', 'si la vida es así', 'la si la', 'Mi sol', 'sol de mi barrio gris', 'la la la la', 'a mi la do',
    ]);
    expect(lineasDe(c).some((l) => l.tipo === 'acordes')).toBe(false);
  });

  it('un renglón con solo LA o MI en mayúsculas sí son acordes', () => {
    const c = traer('RE           SOL\nVengo de la esquina\nLA           MI\ntraigo pan y vino');
    expect(debajo(buscar(c, 'traigo'))).toEqual(['LA:tra', 'MI:vin']);
  });

  it('en minúsculas, la separación y el resto de la canción deciden', () => {
    const c = traer('rem          solm\nVengo de la esquina\nla           mi\ntraigo pan y vino\nla si la');
    expect(debajo(buscar(c, 'traigo'))).toEqual(['la:tra', 'mi:vin']);
    expect(buscar(c, 'la si la').tipo).toBe('letra');
  });

  it('"A" y "E" en una canción en americano', () => {
    const c = traer('D        G\nVengo de la esquina\nA           E\ntraigo pan y vino\nBm\nA veces no');
    expect(debajo(buscar(c, 'traigo'))).toEqual(['A:tra', 'E: vi']);
    expect(debajo(buscar(c, 'A veces'))).toEqual(['Bm:A v']);
  });

  it('letra toda en mayúsculas', () => {
    const c = traer('SOLm         RE7\nLA CALLE ESTABA VACÍA\nDOm          SOLm\nSI MI SOL\nRE7          SOLm\nNO VOLVIÓ A SALIR ESE DÍA');
    expect(buscar(c, 'SI MI SOL').tipo).toBe('letra');
  });
});

describe('secciones', () => {
  it.each([
    ['[Verse 1]', 'Estrofa 1'], ['Chorus', 'Estribillo'], ['ESTRIBILLO:', 'Estribillo'], ['(Estribillo x2)', 'Estribillo x2'],
    ['Coro', 'Coro'], ['Pre-Coro', 'Pre-coro'], ['Solo de guitarra', 'Solo de guitarra'], ['[Introducción]', 'Introducción'],
    ['Puente', 'Puente'], ['Estrofa II', 'Estrofa II'], ['Parte B:', 'Parte B'], ['Refrão', 'Estribillo'],
  ])('%s', (entrada, nombre) => expect(leerSeccion(entrada)).toMatchObject({ nombre, resto: '' }));

  it('un verso que empieza con una de esas palabras sigue siendo letra', () => {
    const c = traer('RE        SOL\nSolo la vereda sabe\nLA         RE\nFinal de la avenida');
    expect(lineasDe(c).map((l) => l.tipo)).toEqual(['letra', 'letra']);
  });

  it('separa la intro de sus acordes', () => {
    const [seccion, acordes] = lineasDe(traer(LUNA));
    expect(seccion).toEqual({ tipo: 'seccion', texto: 'Intro' });
    expect(acordes).toMatchObject({ tipo: 'acordes', marcas: [{ texto: 'Lam' }, { texto: 'FA' }, { texto: 'DO' }, { texto: 'SOL' }] });
    expect((acordes as { texto: string }).texto).toContain('x2');
  });
});

describe('página entera', () => {
  const c = traer(PAGINA_ENTERA, { busqueda: 'luna de carton' });

  it('encuentra la canción y deja afuera el resto', () => {
    expect(c.cuerpo.startsWith('{Intro}')).toBe(true);
    expect(c.cuerpo.endsWith('cuando apagamos el pasillo')).toBe(true);
    expect(c.cuerpo).not.toMatch(/Publicidad|Comentarios|Tito77|Autoscroll|Responder|derechos|Vereda nueva|C#/);
  });

  it('incluye la última estrofa, que no tiene acordes', () => expect(c.cuerpo).toContain('te presto el sol de mi bolsillo'));

  it('saca título, artista, tono y cejilla', () => {
    expect(c).toMatchObject({ titulo: 'Luna de cartón', artista: 'Los Inventados', tono: 'Lam', cejilla: 2 });
    expect(c.revisar).not.toContain('titulo');
  });

  it('lo descartado se puede recuperar y el original queda intacto', () => {
    expect(c.textoOriginal).toBe(PAGINA_ENTERA);
    expect(c.descartado.map((d) => d.donde)).toEqual(['antes', 'medio', 'despues']);
    expect(c.descartado[2]!.texto).toContain('el puente va con MIm y RE');
  });

  it('da el mismo cuerpo que pegando solo la canción', () => {
    expect(c.cuerpo.startsWith(traer(LUNA).cuerpo)).toBe(true);
  });

  it('si hay dos canciones, elige la que se buscó', () => {
    const otra = 'Vereda nueva\nTrío Ficticio\n\nRE         SOL\nVereda nueva de mi barrio\nLA         RE\nte espero siempre a las cuatro';
    const pagina = `Luna de cartón\nLos Inventados\n\n${LUNA}\n\nComentarios\nResponder\nMás canciones\n\n${otra}`;
    expect(traer(pagina, { busqueda: 'vereda nueva' })).toMatchObject({ titulo: 'Vereda nueva', artista: 'Trío Ficticio' });
    expect(traer(pagina, { busqueda: 'luna de carton' }).cuerpo).toContain('Luna de cartón');
    expect(traer(pagina, { busqueda: 'luna de carton' }).cuerpo).not.toContain('Vereda');
  });

  it('un aviso en el medio no corta la canción', () => {
    const conAviso = LUNA.replace('Estribillo:', 'Publicidad\nCerrar anuncio\n\nEstribillo:');
    expect(traer(conAviso).cuerpo).toBe(traer(LUNA).cuerpo);
  });

  it('un verso con palabras de menú no se pierde', () => {
    const c2 = traer('RE       SOL\nno supe\nLA      RE\nresponder\nRE      SOL\nMás de mil noches\nhace 20 años que te fuiste\nLA       RE\nvolver a salir');
    expect(c2.cuerpo).toContain('[LA]responde[RE]r');
    expect(c2.cuerpo).toContain('hace 20 años que te fuiste');
    expect(c2.cuerpo).toContain('volver a ');
  });
});

describe('título y artista', () => {
  const cuerpo = `\n\n${LUNA}`;
  it.each<[string, Pistas, string, string]>([
    ['Luna de cartón - Los Inventados', {}, 'Luna de cartón', 'Los Inventados'],
    ['LUNA DE CARTÓN\nLOS INVENTADOS', {}, 'Luna de cartón', 'Los Inventados'],
    ['Acordes de Luna de cartón de Los Inventados', {}, 'Luna de cartón', 'Los Inventados'],
    ['Luna de cartón Chords by Los Inventados', {}, 'Luna de cartón', 'Los Inventados'],
    ['Los Inventados - Luna de cartón', { busqueda: 'luna de carton' }, 'Luna de cartón', 'Los Inventados'],
    ['Los Inventados - Luna de cartón', { artistasConocidos: ['Los Inventados'] }, 'Luna de cartón', 'Los Inventados'],
    ['Título: Luna de cartón\nArtista: Los Inventados', {}, 'Luna de cartón', 'Los Inventados'],
    ['', { tituloPagina: 'Luna de cartón (Acordes) - Los Inventados - Cifra Club' }, 'Luna de cartón', 'Los Inventados'],
    ['Luna de cartón', {}, 'Luna de cartón', ''],
    ['', { busqueda: 'luna de carton' }, 'Luna de carton', ''],
    ['', {}, 'Luna de cartón sobre el patio', ''],
  ])('%j con %j', (arriba, pistas, titulo, artista) => {
    expect(traer(arriba + cuerpo, pistas)).toMatchObject({ titulo, artista });
  });

  const sinRenglones = LACUERDA_PC.replace('\nPatio de tiza\nTrío Ficticio\n', '\n');
  const desdeElArtista = LACUERDA_PC.slice(LACUERDA_PC.indexOf('\nTrío Ficticio\n8.08'));
  it.each<[string, string, Pistas, string, string]>([
    ['se buscó al artista y no al tema, en LaCuerda', LACUERDA_PC, { busqueda: 'trio ficticio' }, 'Patio de tiza', 'Trío Ficticio'],
    ['se buscó al artista y no al tema, en Cifra Club', CIFRA_PC, { busqueda: 'trio ficticio' }, 'Patio de tiza', 'Trío Ficticio'],
    ['se buscó a un artista del cancionero', `Luna de cartón - Los Inventados\n\n${LUNA}`, { busqueda: 'los inventados', artistasConocidos: ['Los Inventados'] }, 'Luna de cartón', 'Los Inventados'],
    ['LaCuerda: "Artista: Tema" con los botones pegados', sinRenglones, {}, 'Patio de tiza', 'Trío Ficticio'],
    ['LaCuerda: un tema con "por" y "de"', sinRenglones.replaceAll('Patio de tiza', 'Mate por la tarde de ayer'), {}, 'Mate por la tarde de ayer', 'Trío Ficticio'],
    ['LaCuerda: copiado desde el título', LACUERDA_PC.slice(LACUERDA_PC.indexOf('\nPatio de tiza\nTrío')), {}, 'Patio de tiza', 'Trío Ficticio'],
    ['LaCuerda: copiado desde el artista', desdeElArtista, { busqueda: 'trio ficticio' }, 'Tiza blanca sobre el patio, vecina mía', 'Trío Ficticio'],
    ['un pendiente "Tema - Artista" y lo copiado sin título', LUNA, { busqueda: 'Luna de cartón - Los Inventados' }, 'Luna de cartón', 'Los Inventados'],
    ['un pendiente al revés, con un artista del cancionero', LUNA, { busqueda: 'Los Inventados - Luna de cartón', artistasConocidos: ['Los Inventados'] }, 'Luna de cartón', 'Los Inventados'],
    ['un pendiente y lo copiado solo con el título', `Luna de cartón\n\n${LUNA}`, { busqueda: 'Luna de cartón - Los Inventados' }, 'Luna de cartón', 'Los Inventados'],
    ['arriba solo está el artista, que es del cancionero', `Los Inventados\n\n${LUNA}`, { artistasConocidos: ['Los Inventados'] }, 'Luna de cartón sobre el patio', 'Los Inventados'],
  ])('%s', (_, texto, pistas, titulo, artista) => {
    expect(traer(texto, pistas)).toMatchObject({ titulo, artista });
  });

  it('marca para revisar lo que no es seguro', () => {
    expect(traer(LUNA).revisar).toEqual(expect.arrayContaining(['titulo', 'artista']));
    expect(traer(`Luna de cartón - Los Inventados\n\n${LUNA}`).revisar).toEqual([]);
  });
});

describe('otros formatos', () => {
  it('tablaturas: quedan tal cual, con sus acordes arriba', () => {
    const lineas = lineasDe(traer(CON_TABLATURA));
    expect(lineas.filter((l) => l.tipo === 'tab')).toHaveLength(6);
    expect(lineas.map((l) => l.tipo).slice(0, 3)).toEqual(['seccion', 'acordes', 'tab']);
    expect(traer(CON_TABLATURA).cuerpo).toContain('e|-----0---3---0------|-----1---3---1------|');
    expect(lineas[1]).toMatchObject({ marcas: [{ col: 3, texto: 'Lam' }, { col: 22, texto: 'FA' }] });
  });

  it('acordes entre corchetes (ChordPro)', () => {
    const c = traer(CHORDPRO);
    expect(c).toMatchObject({ titulo: 'Patio de atrás', artista: 'Trío Ficticio', cejilla: 3, revisar: [] });
    expect(c.cuerpo).toBe(
      '{Estrofa}\n[C]Dejé la bici en el [G]patio de atrás\ny un [Am7]perro me vino a bus[F]car\n{Estribillo}\n[F]Nadie se [G]va de acá',
    );
  });

  it('acordes entre corchetes arriba de la letra', () => {
    const c = traer('[Verse]\n[Am]              [F]\nLuna de cartón sobre el patio\n[C]             [G/B]\nnadie apagó la luz del fondo');
    expect(debajo(buscar(c, 'Luna'))).toEqual(['Am:Lun', 'F:re ']);
  });

  it('solo un enlace', () => {
    expect(importar('https://ejemplo.com/cancion')).toEqual({ tipo: 'enlace', enlace: 'https://ejemplo.com/cancion' });
    expect(importar('Mirá este tema https://ejemplo.com/x')).toMatchObject({ tipo: 'enlace' });
  });

  it('texto compartido por Chrome: con comillas y el enlace al final', () => {
    const c = traer(`"${LUNA}"\n https://ejemplo.com/luna#:~:text=Intro,canta`);
    expect(c.enlace).toBe('https://ejemplo.com/luna');
    expect(c.cuerpo).toBe(traer(LUNA).cuerpo);
  });

  it('solo letra: se guarda y se marca', () => {
    const letra = LUNA.split('\n').filter((l) => /[a-z]{4}/.test(l) && !l.includes(':')).join('\n');
    const r = importar(letra);
    expect(r).toMatchObject({ tipo: 'cancion', pareceCancion: true });
    expect(traer(letra).revisar).toContain('sin-acordes');
  });

  it('algo que no es una canción', () => {
    expect(importar('   ')).toEqual({ tipo: 'vacio' });
    expect(importar('comprar carbón y pan')).toMatchObject({ pareceCancion: false });
    expect(importar('Nos vemos a las nueve.\nLlevá hielo.')).toMatchObject({ pareceCancion: false });
  });
});

describe('lo que se copia de cada sitio', () => {
  it('Cifra Club en el celular: une los renglones partidos y queda igual que en la PC', () => {
    expect(traer(CIFRA_CELULAR).cuerpo).toBe(traer(CIFRA_PC).cuerpo);
  });

  it.each([['celular', CIFRA_CELULAR], ['PC', CIFRA_PC]])('Cifra Club en %s: datos, partes y acordes', (_, pagina) => {
    const c = traer(pagina);
    expect(c).toMatchObject({ titulo: 'Patio de tiza', artista: 'Trío Ficticio', tono: 'A', revisar: [] });
    const partes = lineasDe(c).flatMap((l) => (l.tipo === 'seccion' ? [l.texto] : []));
    expect(partes).toEqual(['Intro', 'Parte 1', 'Pre-estribillo', 'Estribillo']);
    // "ayer" empieza en la columna 31 y el FA#4 del renglón partido cae en la 29
    const cortada = buscar(c, 'nadie borra');
    expect('texto' in cortada && cortada.texto).toBe('nadie borra nunca lo que dije ayer');
    expect('marcas' in cortada && cortada.marcas.map((m) => `${m.texto}@${m.col}`)).toEqual([
      'D@1', 'D#°@17', 'A/E@21', 'F#4@28', 'F#@33',
    ]);
    expect(c.cuerpo).not.toMatch(/\[[()]\]|Composición|Ir al contenido/);
    expect(lineasDe(c).at(-1)).toMatchObject({ texto: 'que la noche no termina' });
  });

  it.each([['', undefined], [' buscando el tema', 'patio de tiza']])('LaCuerda, versión para computadoras%s', (_, busqueda) => {
    const c = traer(LACUERDA_PC, { busqueda });
    expect(c).toMatchObject({ titulo: 'Patio de tiza', artista: 'Trío Ficticio', revisar: [] });
    const lineas = lineasDe(c).filter((l) => l.tipo !== 'vacia');
    expect(lineas[0]).toMatchObject({ texto: 'Tiza blanca sobre el patio, vecina mía,', marcas: [{ col: 0, texto: 'C' }] });
    expect(lineas.at(-1)).toMatchObject({ texto: 'y seguimos tocando.' });
    expect(debajo(buscar(c, 'Ay, Ay'))).toEqual(['C7:Ay,', 'F:y,']);
  });

  it.each([['celular', ULTIMATE_CELULAR], ['PC', ULTIMATE_PC]])('Ultimate Guitar en %s', (_, pagina) => {
    const c = traer(pagina);
    expect(c).toMatchObject({ titulo: 'Patio De Tiza', artista: 'Trio Ficticio', tono: 'G', cejilla: 2, revisar: [] });
    expect(c.cuerpo.split('\n')[0]).toBe('{Estrofa 1}');
    expect(lineasDe(c).at(-1)).toMatchObject({ texto: 'que la noche no termina' });
  });
});

describe('comentarios de quien pasó los acordes', () => {
  it('Cifra Club en el celular: los comentarios quedan aparte, las tablaturas enteras y la canción completa', () => {
    const c = traer(CIFRA_CON_COMENTARIOS);
    expect(c).toMatchObject({ titulo: 'Barco de papel', artista: 'Los Ficticios', tono: 'Am', revisar: [] });
    const lineas = lineasDe(c);
    expect(lineas.flatMap((l) => (l.tipo === 'comentario' ? [l.texto] : []))).toEqual([
      'Esta es la figura que hace',
      'En la intro',
      'Este arpegio que al final hace',
      'Un LAm. se repite durante 3',
      'Compases',
      'Y cierra la intro así',
      'Aclaración',
      'La parte del riff se toca',
      'Muteando las cuerdas',
      'Luego sigue el solo que tiene esta base',
      'Y repite hasta el final',
    ]);
    // Cada cuerda en su renglón: la tablatura no se pega al texto de arriba
    expect(lineas.filter((l) => l.tipo === 'tab')).toHaveLength(12);
    expect(c.cuerpo).not.toMatch(/intro *[EBGDA]\||cuerdas *[EBGDA]\|/);
    // El final sin acordes, en renglones cortos, no se pierde
    expect(lineas.at(-1)).toMatchObject({ tipo: 'letra', texto: 'dónde fue' });
    expect(c.cuerpo).not.toMatch(/Composición|Ir al contenido/);
  });

  it('la parte final recibe los acordes de los versos que repite, y los versos nuevos quedan sin acordes', () => {
    const lineas = proponerAcordes(lineasDe(traer(CIFRA_CON_COMENTARIOS)))!;
    const final = lineas.slice(lineas.findLastIndex((l) => l.tipo === 'vacia') + 1);
    expect(final.map((l) => debajo(l))).toEqual([
      ['Am:a l'],
      ['Am/G:o l', 'F:esq'],
      [],
      [],
      [],
      ['Am:El ', 'Am/G:per', 'F:lo '],
      [],
      ['E7:po'],
      [],
    ]);
    expect(lineas.some((l) => l.tipo === 'comentario' && 'marcas' in l)).toBe(false);
  });

  it('una letra que habla de guitarras sigue siendo letra', () => {
    const c = traer(`Lam            FA
Toco la guitarra en el bar
DO              SOL
con las cuerdas gastadas

Siempre la misma versión
de la historia que contás
bajo la lluvia de la plaza
y nadie me escucha tocar`);
    expect(lineasDe(c).filter((l) => l.tipo === 'comentario')).toEqual([]);
  });

  it('los renglones con "> " son comentarios y se guardan así', () => {
    const cuerpo = '> Rasgueo: abajo, abajo, arriba\n[Lam]Luna de car[FA]tón';
    expect(leerCuerpo(cuerpo)[0]).toEqual({ tipo: 'comentario', texto: 'Rasgueo: abajo, abajo, arriba' });
    expect(escribirCuerpo(leerCuerpo(cuerpo))).toBe(cuerpo);
  });
});

it('una página larga da la misma canción que el texto limpio, entera y con sus datos', () => {
  const c = traer(PAGINA_LARGA);
  expect(c).toMatchObject({ artista: 'Los Inventados', cejilla: 2, tono: 'Lam' });
  expect(c.titulo.toLowerCase()).toBe('luna de cartón');
  expect(c.cuerpo).toBe(traer(LARGA).cuerpo);
  expect(c.cuerpo).not.toMatch(/Responder|Tito77|Autoscroll/);
});

it('guardar y volver a leer el cuerpo da lo mismo', () => {
  for (const texto of [LUNA, LUNA_AMERICANA, TRAMPOSA, PAGINA_ENTERA, CON_TABLATURA, CHORDPRO, LARGA, CIFRA_CELULAR, ULTIMATE_CELULAR]) {
    const { cuerpo } = traer(texto);
    expect(escribirCuerpo(leerCuerpo(cuerpo))).toBe(cuerpo);
  }
});

describe('estrofas finales sin acordes', () => {
  const CON_ACORDES = 'G                  D\nBarrio de casas pintadas\n                     A\ncon una silla en la vereda\n';
  const FINAL = 'Duermen los trenes\ndel puerto\nnadie los quiere\nmirar';

  it('no se pierden aunque los versos sean cortos', () => {
    const c = traer(`${CON_ACORDES}\n\n${FINAL}\n\nVuelve la lluvia otra vez\nsobre el techo de chapa`);
    expect(c.cuerpo).toContain(FINAL);
    expect(c.cuerpo).toContain('sobre el techo de chapa');
    expect(c.descartado).toEqual([]);
  });

  it('una lista de otras canciones sigue quedando afuera', () => {
    const c = traer(`${CON_ACORDES}\nCamino largo\nBarrilete azul\nLuna de cartón\nPatio de tiza\nLa vereda`);
    expect(c.cuerpo).not.toContain('Barrilete');
    expect(c.descartado).toHaveLength(1);
  });
});
