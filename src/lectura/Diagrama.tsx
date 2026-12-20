/** Tarjeta chica con el dibujo de un acorde en la guitarra y sus otras posiciones. */
import { useEffect, useState } from 'react';
import type { FormatoAcordes } from '../acordes/formatearAcorde';
import { buscarPosiciones, type Encontrado, type Posicion } from '../acordes/posiciones';

const X0 = 24;
const PASO_CUERDA = 14;
const Y0 = 24;
const PASO_TRASTE = 21;
const RADIO = 6.5;

function Mastil({ p }: { p: Posicion }) {
  const apretados = p.trastes.filter((t) => t > 0);
  const alto = Math.max(0, ...apretados);
  const inicio = alto <= 4 ? 1 : Math.min(...apretados);
  const filas = Math.max(4, alto - inicio + 1);
  const x = (cuerda: number) => X0 + cuerda * PASO_CUERDA;
  const y = (traste: number) => Y0 + (traste - inicio + 0.5) * PASO_TRASTE;
  const enCejilla = (cuerda: number, traste: number) =>
    p.cejillas.some((c) => c.traste === traste && cuerda >= c.desde && cuerda <= c.hasta);
  const ancho = x(5) + 12;
  const largo = Y0 + filas * PASO_TRASTE + 6;

  return (
    <svg className="mastil" viewBox={`0 0 ${ancho} ${largo}`} width={ancho * 1.25} height={largo * 1.25} aria-hidden="true">
      {inicio === 1 ? (
        <rect className="cuerda" x={x(0)} y={Y0 - 4} width={x(5) - x(0)} height={4} />
      ) : (
        <text className="traste-num" x={x(0) - 15} y={y(inicio) + 4} textAnchor="middle">
          {inicio}
        </text>
      )}
      {Array.from({ length: filas + 1 }, (_, i) => (
        <line key={`t${i}`} className="cuerda" x1={x(0)} x2={x(5)} y1={Y0 + i * PASO_TRASTE} y2={Y0 + i * PASO_TRASTE} />
      ))}
      {p.trastes.map((_, i) => (
        <line key={`c${i}`} className="cuerda" x1={x(i)} x2={x(i)} y1={Y0} y2={Y0 + filas * PASO_TRASTE} />
      ))}
      {p.trastes.map((t, i) =>
        t < 0 ? (
          <text key={`a${i}`} className="al-aire" x={x(i)} y={Y0 - 9} textAnchor="middle">
            ×
          </text>
        ) : t === 0 ? (
          <circle key={`a${i}`} className="al-aire" cx={x(i)} cy={Y0 - 13} r={3.8} />
        ) : null,
      )}
      {p.cejillas.map((c, i) => (
        <rect
          key={`b${i}`}
          className="dedo"
          x={x(c.desde) - RADIO}
          y={y(c.traste) - RADIO}
          width={x(c.hasta) - x(c.desde) + RADIO * 2}
          height={RADIO * 2}
          rx={RADIO}
        />
      ))}
      {p.trastes.map((t, i) =>
        t > 0 && (!enCejilla(i, t) || p.cejillas.find((c) => c.traste === t)?.desde === i) ? (
          <g key={`d${i}`}>
            {!enCejilla(i, t) && <circle className="dedo" cx={x(i)} cy={y(t)} r={RADIO} />}
            {p.dedos[i] ? (
              <text className="num-dedo" x={x(i)} y={y(t) + 3.4} textAnchor="middle">
                {p.dedos[i]}
              </text>
            ) : null}
          </g>
        ) : null,
      )}
    </svg>
  );
}

interface Props {
  nombre: string;
  formato: FormatoAcordes;
  /** Dónde va la tarjeta: lejos del acorde tocado, para tapar lo menos posible. */
  arriba: boolean;
  izquierda: boolean;
  alCerrar: () => void;
}

export function Diagrama({ nombre, formato, arriba, izquierda, alCerrar }: Props) {
  const [encontrado, setEncontrado] = useState<Encontrado | null | undefined>(undefined);
  const [cual, setCual] = useState(0);

  useEffect(() => {
    let vigente = true;
    setEncontrado(undefined);
    setCual(0);
    buscarPosiciones(nombre, formato).then(
      (e) => vigente && setEncontrado(e),
      () => vigente && setEncontrado(null),
    );
    return () => {
      vigente = false;
    };
  }, [nombre, formato]);

  const total = encontrado?.posiciones.length ?? 0;
  const posicion = encontrado?.posiciones[cual];
  return (
    <div
      className={`tarjeta-acorde ${arriba ? 'arriba' : 'abajo'} ${izquierda ? 'izquierda' : 'derecha'}`}
      role="dialog"
      aria-label={`Cómo se toca ${nombre}`}
    >
      <div className="tarjeta-cabeza">
        <strong>{nombre}</strong>
        <button className="cerrar" aria-label="Cerrar" onClick={alCerrar}>
          ✕
        </button>
      </div>
      {encontrado === undefined && <p className="chico">Buscando…</p>}
      {encontrado === null && <p className="chico">No tengo el dibujo de este acorde.</p>}
      {posicion && <Mastil p={posicion} />}
      {encontrado?.aviso && <p className="chico">{encontrado.aviso}</p>}
      {total > 1 && (
        <div className="otras">
          <button className="boton" aria-label="Posición anterior" onClick={() => setCual((c) => (c - 1 + total) % total)}>
            ◀
          </button>
          <span>
            {cual + 1} de {total}
          </span>
          <button className="boton" aria-label="Posición siguiente" onClick={() => setCual((c) => (c + 1) % total)}>
            ▶
          </button>
        </div>
      )}
    </div>
  );
}
