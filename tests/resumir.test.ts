import { describe, expect, it } from 'vitest';
import { FORMATO_INICIAL } from '../src/acordes/formatearAcorde';
import { leerCuerpo } from '../src/cancion/cuerpo';
import { proponerAcordes } from '../src/cancion/proponer';
import { cuantasRepetidas, estrofasDe } from '../src/lectura/resumir';

/** Cada estrofa en una línea: los versos separados por "/", las resumidas como "↻ nombre: muestra". */
function ver(cuerpo: string, resumir = true, conPropuestos = false): string[] {
  const lineas = leerCuerpo(cuerpo);
  return estrofasDe((conPropuestos && proponerAcordes(lineas)) || lineas, FORMATO_INICIAL, resumir).map((e) =>
    e
      .map((b) => {
        if (b.tipo === 'repite') return `↻ ${b.nombre}: ${b.muestra}`;
        if (b.tipo === 'seccion') return `{${b.texto}}`;
        if (b.tipo === 'letra') return b.texto;
        return b.tipo;
      })
      .join(' / '),
  );
}

const ESTRIBILLO = `{Estribillo}
[FA]Quedate un rato [SOL]más, vecina
[FA]que el fuego todavía [DO]canta`;
const ESTROFA = (n: number) => `[Lam]Estrofa número ${n}
[DO]con su segundo verso`;

describe('resumir estribillos repetidos', () => {
  const CANCION = [ESTROFA(1), ESTRIBILLO, ESTROFA(2), ESTRIBILLO].join('\n\n');

  it('cambia la segunda vez por un renglón que la nombra', () => {
    expect(ver(CANCION)).toEqual([
      'Estrofa número 1 / con su segundo verso',
      '{Estribillo} / Quedate un rato más, vecina / que el fuego todavía canta',
      'Estrofa número 2 / con su segundo verso',
      '↻ Estribillo: Quedate un rato más, vecina',
    ]);
    expect(cuantasRepetidas(leerCuerpo(CANCION), FORMATO_INICIAL)).toBe(1);
  });

  it('apagado, queda todo', () => {
    expect(ver(CANCION, false)).toHaveLength(4);
    expect(ver(CANCION, false)[3]).toContain('Quedate');
  });

  it('también cuando la repetición no trae acordes o los trae iguales, y aunque cambien tildes o signos', () => {
    const sinAcordes = `${ESTRIBILLO}\n\n{Estribillo}\nQuedate un rato mas vecina\nque el fuego todavia canta!`;
    expect(ver(sinAcordes)[1]).toBe('↻ Estribillo: Quedate un rato más, vecina');
    expect(ver(`${ESTRIBILLO}\n\n${ESTRIBILLO}\n\n${ESTRIBILLO}`).slice(1)).toEqual([
      '↻ Estribillo: Quedate un rato más, vecina',
      '↻ Estribillo: Quedate un rato más, vecina',
    ]);
  });

  it('con los acordes propuestos a la vista, también', () => {
    const cuerpo = `${ESTROFA(1)}\n\n${ESTRIBILLO}\n\n${ESTROFA(2)}\n\n{Estribillo}\nQuedate un rato más, vecina\nque el fuego todavía canta`;
    expect(ver(cuerpo, true, true)[3]).toBe('↻ Estribillo: Quedate un rato más, vecina');
  });

  it('no resume si cambia lo que se toca', () => {
    const otroTono = `${ESTRIBILLO}\n\n{Estribillo}\n[SOL]Quedate un rato [LA]más, vecina\n[SOL]que el fuego todavía [RE]canta`;
    expect(ver(otroTono)[1]).toContain('Quedate un rato más, vecina / que el fuego');
  });

  it('no resume si cambia la letra, ni partes de un solo verso, ni con tablaturas', () => {
    expect(ver(`${ESTRIBILLO}\n\n{Estribillo}\nQuedate un rato más, vecina\nque el fuego ya no canta`)).toHaveLength(2);
    expect(ver(`${ESTRIBILLO}\n\n{Estribillo}\nQuedate un rato más, vecina\nque el fuego ya no canta`)[1]).not.toContain('↻');
    expect(ver('Uno solo\n\nUno solo').every((e) => !e.includes('↻'))).toBe(true);
    const conTab = 'Verso uno\nverso dos\ne|--0--1--|--3--5--|\nB|--1--1--|--0--0--|';
    expect(ver(`${conTab}\n\n${conTab}`).every((e) => !e.includes('↻'))).toBe(true);
  });

  it('sin nombre, la llama "Se repite"; si solo la primera tiene nombre, usa ese', () => {
    expect(ver(`${ESTROFA(1)}\n\n${ESTROFA(1)}`)[1]).toBe('↻ Se repite: Estrofa número 1');
    expect(ver(`${ESTRIBILLO}\n\nQuedate un rato más, vecina\nque el fuego todavía canta`)[1]).toBe('↻ Estribillo: Quedate un rato más, vecina');
  });

  it('el nombre de una parte empieza otra estrofa aunque no haya renglón vacío', () => {
    expect(ver(`Verso uno\nverso dos\n{Estribillo}\nVerso tres\nverso cuatro`, false)).toEqual([
      'Verso uno / verso dos',
      '{Estribillo} / Verso tres / verso cuatro',
    ]);
  });

  it('acorta la muestra larga', () => {
    const larga = 'Una línea bastante larga que no entra entera en el renglón\ny otra';
    expect(ver(`${larga}\n\n${larga}`)[1]).toBe('↻ Se repite: Una línea bastante larga que no entra…');
  });
});
