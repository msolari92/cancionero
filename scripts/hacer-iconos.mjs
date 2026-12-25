/** Dibuja los íconos de la app (una púa blanca con las seis cuerdas, sobre rojo) sin programas externos: node scripts/hacer-iconos.mjs */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const FONDO = [194, 23, 11];
const PUA = [255, 255, 255];

const tabla = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = tabla[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function trozo(tipo, datos) {
  const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
  const salida = Buffer.alloc(cuerpo.length + 8);
  salida.writeUInt32BE(datos.length, 0);
  cuerpo.copy(salida, 4);
  salida.writeUInt32BE(crc(cuerpo), cuerpo.length + 4);
  return salida;
}
function png(lado, pixeles) {
  const cabeza = Buffer.alloc(13);
  cabeza.writeUInt32BE(lado, 0);
  cabeza.writeUInt32BE(lado, 4);
  cabeza.set([8, 6, 0, 0, 0], 8);
  const filas = Buffer.alloc((lado * 4 + 1) * lado);
  for (let y = 0; y < lado; y++) pixeles.copy(filas, y * (lado * 4 + 1) + 1, y * lado * 4, (y + 1) * lado * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    trozo('IHDR', cabeza),
    trozo('IDAT', deflateSync(filas, { level: 9 })),
    trozo('IEND', Buffer.alloc(0)),
  ]);
}

/** El contorno de la púa en un cuadro de 100 × 100: de un punto al otro con curvas [control, control, punto] o rectas [punto]. */
const CONTORNO = [
  [[50, 85]],
  [[44, 85], [40, 79], [36, 72]], [[21, 45]],
  [[14, 32], [20, 22], [34, 20]], [[44, 18.5], [56, 18.5], [66, 20]], [[80, 22], [86, 32], [79, 45]],
  [[64, 72]], [[60, 79], [56, 85], [50, 85]],
];
const BORDE = CONTORNO.flatMap((tramo, i) => {
  if (tramo.length === 1) return tramo;
  const [a, b, c] = tramo;
  const p = CONTORNO[i - 1].at(-1);
  return Array.from({ length: 24 }, (_, k) => {
    const t = (k + 1) / 24;
    const u = 1 - t;
    return [0, 1].map((e) => u ** 3 * p[e] + 3 * u * u * t * a[e] + 3 * u * t * t * b[e] + t ** 3 * c[e]);
  });
});
/** Dónde empieza y dónde termina la púa a esa altura. */
function anchoEn(y) {
  const cruces = [];
  for (let i = 0, j = BORDE.length - 1; i < BORDE.length; j = i++) {
    const [ax, ay] = BORDE[i];
    const [bx, by] = BORDE[j];
    if (ay > y !== by > y) cruces.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
  }
  return [Math.min(...cruces), Math.max(...cruces)];
}
/** Las seis cuerdas, de la más gruesa a la más fina. */
const CUERDAS = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 50 + (i - 2.5) * 9.4, ancho: 3.1 - i * 0.26 }));
const enCuerda = (x) => CUERDAS.some((c) => Math.abs(x - c.x) < c.ancho / 2);

function dibujar(lado, { escala, redondeo }) {
  const p = Buffer.alloc(lado * lado * 4);
  const n = 4;
  for (let y = 0; y < lado; y++) {
    const alturas = Array.from({ length: n }, (_, s) => ((y + (s + 0.5) / n) / lado) * 2 - 1);
    const anchos = alturas.map((v) => anchoEn(52 + (v / escala) * 50));
    for (let x = 0; x < lado; x++) {
      const suma = [0, 0, 0, 0];
      for (let s = 0; s < n * n; s++) {
        const u = ((x + ((s % n) + 0.5) / n) / lado) * 2 - 1;
        const v = alturas[Math.floor(s / n)];
        const qx = Math.max(Math.abs(u) - (1 - redondeo), 0);
        const qy = Math.max(Math.abs(v) - (1 - redondeo), 0);
        if (redondeo && Math.hypot(qx, qy) > redondeo) continue;
        const a = 50 + (u / escala) * 50;
        const [izquierda, derecha] = anchos[Math.floor(s / n)];
        const color = a > izquierda && a < derecha && !enCuerda(a) ? PUA : FONDO;
        for (let k = 0; k < 3; k++) suma[k] += color[k];
        suma[3]++;
      }
      const i = (y * lado + x) * 4;
      for (let k = 0; k < 3; k++) p[i + k] = suma[3] ? suma[k] / suma[3] : 0;
      p[i + 3] = (suma[3] * 255) / (n * n);
    }
  }
  return png(lado, p);
}

const destino = new URL('../public/', import.meta.url);
// Si cambia el dibujo, cambiar también el nombre: Chrome solo actualiza el ícono de una app instalada si la dirección es otra
writeFileSync(new URL('pua-roja-192.png', destino), dibujar(192, { escala: 1.08, redondeo: 0.44 }));
writeFileSync(new URL('pua-roja-512.png', destino), dibujar(512, { escala: 1.08, redondeo: 0.44 }));
writeFileSync(new URL('pua-roja-recortable-512.png', destino), dibujar(512, { escala: 1, redondeo: 0 }));
console.log('Íconos listos en public/');
