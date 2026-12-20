import type { Medidor } from './renglones';

/** Tienen que coincidir con .linea y .grupo b en estilos.css */
const FAMILIA = "system-ui, Roboto, 'Segoe UI', sans-serif";
const TAM_ACORDE = 0.88;

const memoria = new Map<string, number>();
let lienzo: CanvasRenderingContext2D | null = null;

/** Mide con la misma letra que se ve en pantalla. El resultado sirve para cualquier tamaño. */
export const medirEnPantalla: Medidor = (texto, esAcorde) => {
  if (!texto) return 0;
  const clave = `${esAcorde ? 'b' : 'n'}${texto}`;
  let ancho = memoria.get(clave);
  if (ancho === undefined) {
    lienzo ??= document.createElement('canvas').getContext('2d');
    if (!lienzo) return texto.length * 0.55;
    lienzo.font = `${esAcorde ? 700 : 400} 100px ${FAMILIA}`;
    ancho = (lienzo.measureText(texto).width / 100) * (esAcorde ? TAM_ACORDE : 1);
    if (memoria.size > 20_000) memoria.clear();
    memoria.set(clave, ancho);
  }
  return ancho;
};
