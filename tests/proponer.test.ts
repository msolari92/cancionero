import { describe, expect, it } from 'vitest';
import { escribirCuerpo, leerCuerpo, type Linea } from '../src/cancion/cuerpo';
import { proponerAcordes } from '../src/cancion/proponer';
import { silabasDe } from '../src/cancion/silabas';

/** La canción con los propuestos a la vista, o null. */
const proponer = (cuerpo: string): string | null => {
  const r = proponerAcordes(leerCuerpo(cuerpo));
  return r && escribirCuerpo(r);
};
/** Una estrofa (contando desde 0) de la canción ya completada. */
const estrofa = (cuerpo: string, n: number) => proponer(cuerpo)!.split('\n\n')[n]!.split('\n');
const acordesDe = (renglones: string[]) => renglones.map((l) => [...l.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).join(' '));

const ESTROFA = `[G]Barrio de casas pin[D]tadas
con una silla en la ve[A]reda
[G]pasan las horas sole[D]adas
y mi guitarra se [A]queda`;
const ESTRIBILLO = `[Em]Vuelve la lluvia otra [C]vez
[G]sobre el techo de [D]chapa`;

describe('sílabas', () => {
  const partir = (verso: string) => {
    const s = silabasDe(verso);
    return s.map((x, i) => verso.slice(x.col, s[i + 1]?.col).trim() + (x.acentuada ? '*' : '')).join('-');
  };
  it.each([
    ['cartón', 'car-tón*'],
    ['abrazo blanco', 'a-bra*-zo-blan*-co'],
    ['día de león', 'dí*-a-de-le-ón*'],
    ['guitarra quieta', 'gui-ta*-rra-quie*-ta'],
    ['voy y vuelvo', 'voy*-y-vuel*-vo'],
  ])('%s', (verso, esperado) => expect(partir(verso)).toBe(esperado));
});

describe('acordes propuestos', () => {
  it('completa la segunda estrofa con los de la primera, verso por verso', () => {
    const cancion = `${ESTROFA}

Vino la noche callada
con una luna pequeña
ladran los perros por nada
y la ventana me sueña`;
    expect(estrofa(cancion, 1)).toEqual([
      '[G]Vino la noche ca[D]llada',
      'con una luna pe[A]queña',
      '[G]ladran los perros por [D]nada',
      'y la ventana me [A]sueña',
    ]);
  });

  it('un estribillo repetido recibe los mismos acordes en las mismas sílabas', () => {
    const limpio = ESTRIBILLO.replace(/\[[^\]]+\]/g, '');
    const cancion = `${ESTROFA}\n\n${ESTRIBILLO}\n\n${limpio}`;
    expect(estrofa(cancion, 2).join('\n')).toBe(ESTRIBILLO);
  });

  it('versos cortados distinto: dos renglones reciben los de uno, y al revés', () => {
    const cortada = `${ESTROFA}

Vino la noche
callada
con una luna pequeña
ladran los perros por nada y la ventana me sueña`;
    expect(acordesDe(estrofa(cortada, 1))).toEqual(['G', 'D', 'A', 'G D A']);
  });

  it('una estrofa el doble de larga da dos vueltas', () => {
    const doble = `${ESTRIBILLO}

Cae la tarde despacio ya
sobre mi patio viejo
nadie pregunta por dónde va
la sombra en el espejo`;
    expect(acordesDe(estrofa(doble, 1))).toEqual(['Em C', 'G D', 'Em C', 'G D']);
  });

  it('el nombre de la parte manda: cada una toma de la suya', () => {
    const cancion = `{Estrofa 1}
[Am]Cuento los pasos que [F]doy
[C]hasta llegar a tu [G]puerta

{Estribillo}
[Dm]Dejame entrar un ra[E]tito
[Dm]que traigo frío en la [E]voz

{Estrofa 2}
Guardo las cosas que soy
dentro de un sobre de cartas

{Estribillo}
Dejame entrar un ratito
que traigo frío en la voz

{Puente}
Todo se apaga de golpe
y nadie sabe por qué`;
    const r = proponer(cancion)!.split('\n\n').map((e) => acordesDe(e.split('\n').slice(1)));
    expect(r.slice(2)).toEqual([['Am F', 'C G'], ['Dm E', 'Dm E'], ['', '']]);
  });

  it('los acordes del final del verso quedan al final', () => {
    const r = estrofa(`[G]Vuelvo a casa des[D]pacio [C] [G]
[Em]sin apagar la [D]luz

Duermo la siesta de enero
sin escuchar la voz`, 1);
    expect(r[0]).toMatch(/^\[G\]Duermo la siesta de e?\[D\]e?nero +\[C\] +\[G\]$/);
    expect(acordesDe(r)).toEqual(['G D C G', 'Em D']);
  });

  it('no toca lo que ya estaba ni cambia la canción guardada', () => {
    const cancion = `${ESTROFA}\n\nVino la noche callada\ncon una luna pequeña`;
    const lineas = leerCuerpo(cancion);
    const copia = structuredClone(lineas);
    const r = proponerAcordes(lineas)!;
    expect(lineas).toEqual(copia);
    expect(r.slice(0, 4)).toEqual(copia.slice(0, 4));
    const marcas = (l: Linea) => ('marcas' in l ? l.marcas : []);
    expect(r.slice(5).flatMap(marcas).every((m) => m.propuesto)).toBe(true);
  });

  it.each([
    ['todas las partes ya tienen', `${ESTROFA}\n\n${ESTRIBILLO}`],
    ['no hay ningún acorde', 'Vino la noche callada\ncon una luna pequeña\n\nLadran los perros\npor nada'],
    ['un comentario al pie', `${ESTROFA}\n\nEspero que les guste la canción\nescribanme a nadie@ejemplo.com`],
    ['un renglón suelto', `${ESTROFA}\n\nse repite todo igual`],
    ['una parte con tablatura', `${ESTROFA}\n\ne|--0--1--3--0--|\nVino la noche callada\ncon una luna pequeña`],
  ])('no propone nada si %s', (_, cancion) => expect(proponer(cancion)).toBeNull());

  it('nunca pone dos acordes en el mismo lugar', () => {
    const r = proponerAcordes(leerCuerpo(`[G]Hoy [D]can[A]to [Bm]por [C]vos [D]sin [G]fin
[G]y [D]no [A]me [Bm]voy a [C]ca[D]llar

Hoy no quiero verte
ni saber tu nombre`))!;
    for (const l of r) {
      const cols = 'marcas' in l ? l.marcas.map((m) => m.col) : [];
      expect(new Set(cols).size).toBe(cols.length);
      expect([...cols].sort((a, b) => a - b)).toEqual(cols);
    }
  });
});

describe('acordes propuestos por la letra', () => {
  const ORIGEN = `{Estrofa}
[Am]La lluvia lo lle[Am/G]vó
hasta la es[F]quina de la plaza
[E7]nadie supo dónde fue`;

  it('una parte repetida con otros cortes de renglón recibe cada acorde en la misma palabra', () => {
    expect(estrofa(`${ORIGEN}\n\nLa lluvia lo\nllevó hasta la esquina\nde la plaza nadie supo\ndónde fue`, 1)).toEqual([
      '[Am]La lluvia lo',
      'lle[Am/G]vó hasta la es[F]quina',
      'de la plaza [E7]nadie supo',
      'dónde fue',
    ]);
  });

  it('una palabra cambiada no la confunde', () => {
    expect(estrofa(`${ORIGEN}\n\nLa tormenta lo llevó\nhasta la esquina de mi plaza\nnadie supo dónde fue`, 1)).toEqual([
      '[Am]La tormenta lo lle[Am/G]vó',
      'hasta la es[F]quina de mi plaza',
      '[E7]nadie supo dónde fue',
    ]);
  });

  it('un verso nuevo entre dos conocidos toma los acordes del verso que estaba en su lugar', () => {
    const cuerpo = '[Am]Uno dos tres cuatro\n[F]cinco seis siete ocho\n[G]nueve diez once doce\n\nuno dos tres cuatro\notra cosa muy distinta\nnueve diez once doce';
    expect(estrofa(cuerpo, 1)).toEqual(['[Am]uno dos tres cuatro', '[F]otra cosa muy distinta', '[G]nueve diez once doce']);
  });

  it('si en ese lugar se cantaba sin acordes, el verso nuevo queda sin acordes', () => {
    const cuerpo = [
      '{Riff}\nsalgo de casa temprano\ncamino por la vereda\n[Am]Uno dos tres cua[G]tro\n[F]cinco seis siete ocho',
      '{Riff}\nvuelvo de noche cansado\nmiro la misma vereda\n[E7]nueve diez once doce\n[Am]trece catorce quince',
      'uno dos tres cuatro\ncinco seis siete ocho\nalgo que no estaba\nen ninguna otra parte\nnueve diez once doce\ntrece catorce quince',
    ].join('\n\n');
    expect(acordesDe(estrofa(cuerpo, 2))).toEqual(['Am G', 'F', '', '', 'E7', 'Am']);
  });

  it('los comentarios no reciben acordes ni cortan la estrofa', () => {
    const cuerpo = `${ORIGEN}\n\n> Acá sigue con la misma base\nla lluvia lo llevó\nhasta la esquina de la plaza\nnadie supo dónde fue`;
    expect(estrofa(cuerpo, 1)).toEqual([
      '> Acá sigue con la misma base',
      '[Am]la lluvia lo lle[Am/G]vó',
      'hasta la es[F]quina de la plaza',
      '[E7]nadie supo dónde fue',
    ]);
  });
});
