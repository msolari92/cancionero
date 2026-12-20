/** La canción dibujada: versos con sus acordes, secciones y tablaturas. */
import { memo, useCallback } from 'react';
import type { FormatoAcordes } from '../acordes/formatearAcorde';
import { leerCuerpo } from '../cancion/cuerpo';
import { tablaturas, type LineaDeTab } from './acomodar';
import { medirEnPantalla } from './medir';
import { armarBloques, partirAcordes, partirVerso, type Bloque } from './renglones';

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
                <b key={j} className={x.esNota ? 'nota' : 'ac'}>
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
  cuerpo: string;
  encabezado: string;
  formato: FormatoAcordes;
  tabsPlegadas: boolean;
  alPlegarTabs: () => void;
}

function DibujoDeBloque({ bloque: b, formato, tabsPlegadas, alPlegarTabs }: Omit<Props, 'cuerpo' | 'encabezado'> & { bloque: Bloque }) {
  switch (b.tipo) {
    case 'vacia':
      return null;
    case 'seccion':
      return <div className="seccion">{b.texto}</div>;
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

export const Hoja = memo(function Hoja({ cuerpo, encabezado, ...resto }: Props) {
  const estrofas: Bloque[][] = [[]];
  for (const b of armarBloques(leerCuerpo(cuerpo), resto.formato)) {
    if (b.tipo === 'vacia') estrofas.push([]);
    else estrofas.at(-1)!.push(b);
  }
  return (
    <>
      <div className="encabezado">{encabezado}</div>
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
