/** Dibuja los íconos de la app (una púa con tres cuerdas) sin programas externos: node scripts/hacer-iconos.mjs */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const FONDO = [12, 12, 14];
const PUA = [255, 194, 51];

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

/** Triángulo de puntas redondeadas: distancia a tres vértices, con los lados apenas curvos. */
const R = 0.2;
const V = [[-0.42, -0.36], [0.42, -0.36], [0, 0.5]];
function enPua(x, y) {
  let dentro = true;
  let cerca = Infinity;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = V[i];
    const [bx, by] = V[(i + 1) % 3];
    const dx = bx - ax;
    const dy = by - ay;
    if (dx * (y - ay) - dy * (x - ax) < 0) dentro = false;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    cerca = Math.min(cerca, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return dentro || cerca < R;
}
const enCuerda = (x) => [-0.2, 0, 0.2].some((c) => Math.abs(x - c) < 0.022);

function dibujar(lado, { escala, redondeo }) {
  const p = Buffer.alloc(lado * lado * 4);
  const n = 4;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const suma = [0, 0, 0, 0];
      for (let s = 0; s < n * n; s++) {
        const u = ((x + ((s % n) + 0.5) / n) / lado) * 2 - 1;
        const v = ((y + (Math.floor(s / n) + 0.5) / n) / lado) * 2 - 1;
        const qx = Math.max(Math.abs(u) - (1 - redondeo), 0);
        const qy = Math.max(Math.abs(v) - (1 - redondeo), 0);
        if (redondeo && Math.hypot(qx, qy) > redondeo) continue;
        const a = u / escala;
        const b = (v + 0.04) / escala;
        const color = enPua(a, b) && !enCuerda(a) ? PUA : FONDO;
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
writeFileSync(new URL('icono-192.png', destino), dibujar(192, { escala: 1, redondeo: 0.4 }));
writeFileSync(new URL('icono-512.png', destino), dibujar(512, { escala: 1, redondeo: 0.4 }));
writeFileSync(new URL('icono-recortable-512.png', destino), dibujar(512, { escala: 0.78, redondeo: 0 }));
console.log('Íconos listos en public/');
