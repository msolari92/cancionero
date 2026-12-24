/** La canción dibujada: versos con sus acordes, secciones y tablaturas. */
import { memo, useCallback } from 'react';
import type { FormatoAcordes } from '../acordes/formatearAcorde';
import type { Linea } from '../cancion/cuerpo';
import { tablaturas, type LineaDeTab } from './acomodar';
import { medirEnPantalla } from './medir';
import { partirAcordes, partirVerso, type Bloque } from './renglones';
import { estrofasDe } from './resumir';

function Verso({ bloque, formato }: { bloque: Extract<Bloque, { tipo: 'letra' }>; formato: FormatoAcordes }) {
  if (!bloque.marcas.length) return <div className="linea">{bloque.texto.trim()}</div>;
  return (
    <div className="linea">
      {partirVerso(bloque.texto, bloque.marcas, formato, medirEnPantalla).map((p, i) => {
        if (p.tipo === 'espacio') return ' ';
        if (p.tipo === 'texto') return p.texto;
        return (
          <span className="grupo" key={i}>
            {p.partes.map((x, j) => {
              if (x.tipo === 'texto') return x.texto;
              if (x.tipo === 'relleno') return <i key={j} style={{ paddingLeft: `${x.ancho.toFixed(3)}em` }} />;
              return (
                <b key={j} className={x.esNota ? 'nota' : x.propuesto ? 'ac propuesto' : 'ac'}>
                  {x.texto}
                </b>
              );
            })}
          </span>
        );
      })}
    </div>
  );
}

function Tablatura({ lineas, plegada, alPlegar }: { lineas: LineaDeTab[]; plegada: boolean; alPlegar: () => void }) {
  const texto = JSON.stringify(lineas);
  const conectar = useCallback(
    (pre: HTMLPreElement | null) => {
      if (!pre) return;
      tablaturas.set(pre, JSON.parse(texto) as LineaDeTab[]);
      delete pre.dataset.corte;
    },
    [texto],
  );
  return (
    <div className="bloque-tab">
      <button className="plegar" onClick={alPlegar} aria-expanded={!plegada}>
        {plegada ? '▸ Mostrar tablatura' : '▾ Tablatura'}
      </button>
      {!plegada && <pre className="tab" ref={conectar} />}
    </div>
  );
}

interface Props {
  lineas: Linea[];
  encabezado: string;
  /** Cómo se rasguea, o vacío. */
  rasgueo: string;
  /** Si se ven los acordes propuestos, o null si la canción no tiene. */
  propuestos: boolean | null;
  alAlternarPropuestos: () => void;
  formato: FormatoAcordes;
  tabsPlegadas: boolean;
  alPlegarTabs: () => void;
  /** Cambiar las partes repetidas por un renglón que las nombra. */
  resumir: boolean;
}

function DibujoDeBloque({ bloque: b, formato, tabsPlegadas, alPlegarTabs }: Pick<Props, 'formato' | 'tabsPlegadas' | 'alPlegarTabs'> & { bloque: Bloque }) {
  switch (b.tipo) {
    case 'repite':
      return (
        <div className="repite">
          <span className="seccion">↻ {b.nombre}</span>
          <span className="muestra">{b.muestra}</span>
        </div>
      );
    case 'vacia':
      return null;
    case 'seccion':
      return <div className="seccion">{b.texto}</div>;
    case 'comentario':
      return <p className="comentario">{b.texto}</p>;
    case 'acordes':
      return (
        <div className="solo-acordes">
          {partirAcordes(b.texto, b.marcas, formato).map((p, j) => (
            <span className={p.esAcorde ? 'ac' : 'nota'} key={j}>
              {p.texto}
            </span>
          ))}
        </div>
      );
    case 'tablatura':
      return <Tablatura lineas={b.lineas} plegada={tabsPlegadas} alPlegar={alPlegarTabs} />;
    case 'letra':
      return <Verso bloque={b} formato={formato} />;
  }
}

export const Hoja = memo(function Hoja({ lineas, encabezado, rasgueo, propuestos, alAlternarPropuestos, resumir, ...resto }: Props) {
  const estrofas = estrofasDe(lineas, resto.formato, resumir);
  return (
    <>
      <div className="encabezado">
        <span>{encabezado}</span>
        {propuestos !== null && (
          <button className="alternar" onClick={alAlternarPropuestos}>
            {propuestos ? 'Ocultar ' : 'Mostrar '}
            <b className="propuesto">propuestos</b>
          </button>
        )}
      </div>
      {rasgueo && (
        <div className="rasgueo" aria-label={`Rasgueo: ${rasgueo}`}>
          {rasgueo}
        </div>
      )}
      {estrofas.map((e, i) => (
        <div className="estrofa" key={i}>
          {e.map((b, j) => (
            <DibujoDeBloque key={j} bloque={b} {...resto} />
          ))}
        </div>
      ))}
    </>
  );
});
