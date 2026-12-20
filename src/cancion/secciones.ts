import { normalizar } from '../util/texto';

const TRADUCCIONES: Record<string, string> = {
  verse: 'Estrofa',
  chorus: 'Estribillo',
  refrao: 'Estribillo',
  'pre chorus': 'Preestribillo',
  prechorus: 'Preestribillo',
  'pre refrao': 'Preestribillo',
  bridge: 'Puente',
  ponte: 'Puente',
  interlude: 'Interludio',
  outro: 'Final',
  ending: 'Final',
  'primeira parte': 'Parte 1',
  'primera parte': 'Parte 1',
  'segunda parte': 'Parte 2',
  'terceira parte': 'Parte 3',
  'tercera parte': 'Parte 3',
  'cuarta parte': 'Parte 4',
  'quarta parte': 'Parte 4',
};

const NOMBRES = [
  'intro(?:duccion|duction)?', 'estrofas?', 'versos?', 'verse', 'estribillos?', 'coros?', 'chorus', 'refrao',
  'pre[ -]?coro', 'pre[ -]?estribillo', 'pre[ -]?chorus', 'pre[ -]?refrao', 'puente', 'bridge', 'ponte', 'solo',
  'riff', 'punteo', 'arreglo', 'interludio', 'interlude', 'instrumental', 'final', 'outro', 'ending', 'coda',
  '(?:primeir|primer|segund|terceir|tercer|cuart|quart)a parte', 'parte', 'arpegio', 'base',
].join('|');

const PATRON = new RegExp(
  `^([\\[({<*#=\\s-]*)(${NOMBRES})` +
    `((?:\\s+(?:de\\s+)?(?:guitarra|piano|teclado|armonica|bajo|final|guitar))?)` +
    `((?:\\s*(?:\\d{1,2}|i{1,3}|iv|[a-d])\\s*[ºª°]?)?)` +
    `((?:\\s*[({]?\\s*(?:x\\s?\\d+|\\d+\\s?x|bis|\\d+ veces|se repite|repite)\\s*[)}]?)?)` +
    `(?![a-z0-9])\\s*([\\])}>*#=:.\\s-]*)(.*)$`,
  'i',
);

export interface SeccionLeida {
  nombre: string;
  /** Lo que sigue en la misma línea, como en "Intro: Lam FA". */
  resto: string;
  /** Hay dos puntos o corchetes que separan el nombre del resto. */
  separada: boolean;
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');
const capital = (t: string) => t[0]!.toUpperCase() + t.slice(1).toLowerCase();

export function leerSeccion(linea: string): SeccionLeida | null {
  const original = linea.trim().normalize('NFC');
  if (!original || original.length > 160) return null;
  const plano = sinTildes(original);
  const m = plano.length === original.length ? PATRON.exec(plano) : null;
  if (!m) return null;
  const [, apertura = '', nombre = '', agregado = '', numero = '', repeticion = '', cierre = '', resto = ''] = m;
  const base =
    TRADUCCIONES[normalizar(nombre)] ?? capital(original.slice(apertura.length, apertura.length + nombre.length));
  const cola = [agregado, numero, repeticion]
    .map((p) => p.replace(/[(){}]/g, '').trim().toLowerCase())
    .filter(Boolean)
    .map((p) => (/^(?:i{1,3}|iv|[a-d])$/.test(p) ? p.toUpperCase() : p));
  return {
    nombre: [base, ...cola].join(' '),
    resto: resto ? original.slice(original.length - resto.length).trim() : '',
    separada: /[:\])}>]/.test(cierre),
  };
}
