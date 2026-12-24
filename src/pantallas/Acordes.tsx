/** Corregir acordes tocando la letra. Cada cambio se guarda solo y se puede deshacer. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';
import { leerAcorde } from '../acordes/leerAcorde';
import { leerCuerpo, type Linea, type Marca } from '../cancion/cuerpo';
import {
  acordesDeLaCancion, agregarAlFinal, alFinal, armarAcorde, fijarPropuestos, leerEscrito, lugarExtra, moverAcorde, notasEn,
  ponerAcorde, quitarAcorde, TIPOS, trozosDe, type Celda,
} from '../cancion/editarAcordes';
import { proponerAcordes } from '../cancion/proponer';
import { useAjustes, verVista } from '../datos/ajustes';
import { cambiar, obtener } from '../datos/repositorio';
import { corrimiento, type Cancion } from '../datos/tipos';
import { useCancion } from '../datos/useCanciones';
import { medirEnPantalla } from '../lectura/medir';
import { Pagina } from './Simples';

/** El lugar tocado. "nuevo": sumar un acorde al final de un renglón de acordes. */
type Eleccion = { n: number; col: number | 'nuevo' };

export function Acordes({ id }: { id: string }) {
  const cancion = useCancion(id);
  if (!cancion || cancion.borrada !== null) {
    return (
      <Pagina titulo="Acordes">
        <p className="vacio">No encontré esta canción en este dispositivo.</p>
      </Pagina>
    );
  }
  return <Editor cancion={cancion} />;
}

function Editor({ cancion }: { cancion: Cancion }) {
  const { id } = cancion;
  const { formato } = useAjustes();
  const [verPropuestos] = useState(() => !verVista(id).sinPropuestos);
  const lineas = useMemo(() => leerCuerpo(cancion.cuerpo), [cancion.cuerpo]);
  const conPropuestos = useMemo(() => (verPropuestos ? proponerAcordes(lineas) : null), [lineas, verPropuestos]);
  const mostradas = conPropuestos ?? lineas;
  const sugeridos = useMemo(() => acordesDeLaCancion(mostradas, formato).slice(0, 16), [mostradas, formato]);
  const [eleccion, setEleccion] = useState<Eleccion | null>(null);
  const [atras, setAtras] = useState<string[]>([]);
  const panel = useRef<HTMLDivElement>(null);

  // Lo último guardado, aunque la pantalla todavía no se haya vuelto a dibujar
  const actual = () => obtener(id)?.cuerpo ?? cancion.cuerpo;
  /** Antes de corregir una parte, sus acordes propuestos pasan a la letra: lo que se ve es lo que se guarda. */
  const base = (n: number | null) => {
    const c = actual();
    return verPropuestos ? fijarPropuestos(c, proponerAcordes(leerCuerpo(c)), n) : c;
  };
  const guardar = (nuevo: string) => {
    const previo = actual();
    if (nuevo === previo) return;
    setAtras((a) => [...a.slice(-49), previo]);
    const revisar = (obtener(id)?.revisar ?? []).filter((r) => r !== 'sin-acordes' || !nuevo.includes('['));
    void cambiar(id, { cuerpo: nuevo, revisar });
  };
  const deshacer = () => {
    const previo = atras.at(-1);
    if (previo === undefined) return;
    setAtras((a) => a.slice(0, -1));
    setEleccion(null);
    void cambiar(id, { cuerpo: previo });
  };

  // Que la sílaba elegida no quede tapada por el panel, tampoco cuando el panel crece
  useLayoutEffect(() => {
    const p = panel.current;
    if (!p) return;
    const mostrar = () => {
      const celda = document.querySelector('.elegida');
      if (!celda) return;
      const r = celda.getBoundingClientRect();
      const tope = p.getBoundingClientRect().top;
      if (r.bottom > tope - 12) window.scrollBy({ top: r.bottom - tope + 28, behavior: 'smooth' });
      else if (r.top < 76) window.scrollBy({ top: r.top - 96, behavior: 'smooth' });
    };
    mostrar();
    const observador = new ResizeObserver(mostrar);
    observador.observe(p);
    return () => observador.disconnect();
  }, [eleccion?.n, eleccion?.col]);

  const linea = eleccion ? mostradas[eleccion.n] : undefined;
  const marca =
    eleccion && linea && (linea.tipo === 'letra' || linea.tipo === 'acordes')
      ? linea.marcas.find((m) => m.col === eleccion.col)
      : undefined;

  const elegir = (acorde: string) => {
    if (!eleccion) return;
    const { n, col } = eleccion;
    if (col === 'nuevo') {
      const r = agregarAlFinal(base(n), n, acorde);
      guardar(r.cuerpo);
      setEleccion({ n, col: r.col });
    } else guardar(ponerAcorde(base(n), n, col, acorde));
  };

  return (
    <Pagina
      titulo="Acordes"
      accion={
        <button className="boton" disabled={!atras.length} onClick={deshacer}>
          Deshacer
        </button>
      }
    >
      <p className="chico ayuda-acordes">Tocá una sílaba para ponerle un acorde, o un acorde para cambiarlo, moverlo o borrarlo. Se guarda solo.</p>
      {corrimiento(cancion) % 12 !== 0 && (
        <p className="alerta suave">Acá se ven los acordes como están escritos, sin el cambio de tono ni de cejilla que elegiste para tocarla.</p>
      )}
      {conPropuestos && (
        <div className="propuesta">
          <p className="chico">
            Los acordes en <b className="propuesto">celeste</b> son propuestos. Al corregir una parte, los de esa parte quedan guardados.
          </p>
          <button className="boton" onClick={() => guardar(base(null))}>
            Guardar todos los propuestos
          </button>
        </div>
      )}
      <div className={`editor-acordes ${eleccion ? 'con-panel' : ''}`}>
        {mostradas.map((l, n) => (
          <Renglon key={n} linea={l} formato={formato} elegida={eleccion?.n === n ? eleccion.col : null} alTocar={(col) => setEleccion({ n, col })} />
        ))}
      </div>

      {eleccion && (
        <div className="panel-acordes" ref={panel} role="dialog" aria-label="Elegir acorde">
          <div className="panel-arriba">
            <strong>
              {marca ? (
                <span className={marca.propuesto ? 'propuesto' : leerAcorde(marca.texto) ? 'ac' : 'nota'}>{convertirAcorde(marca.texto, formato)}</span>
              ) : (
                'Nuevo acorde'
              )}
            </strong>
            <span className="chico">{donde(linea, eleccion.col)}</span>
            <button className="boton chiquito" aria-label="Cerrar" onClick={() => setEleccion(null)}>
              ✕
            </button>
          </div>
          {marca && (
            <div className="opciones mover">
              <button className="boton" aria-label="Mover a la sílaba anterior" onClick={() => mover(-1)}>
                ◀
              </button>
              <button className="boton" aria-label="Mover a la sílaba siguiente" onClick={() => mover(1)}>
                ▶
              </button>
              {marca.propuesto && (
                <button className="boton" onClick={() => guardar(base(eleccion.n))}>
                  Dejarlo
                </button>
              )}
              <button
                className="boton peligro"
                onClick={() => {
                  guardar(quitarAcorde(base(eleccion.n), eleccion.n, marca.col));
                  setEleccion(null);
                }}
              >
                Borrar
              </button>
            </div>
          )}
          {sugeridos.length > 0 && (
            <div className="sugeridos">
              {sugeridos.map((s) => (
                <button key={s} className={`boton ${marca && convertirAcorde(marca.texto, formato) === s ? 'activo' : ''}`} onClick={() => elegir(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <Armador key={`${eleccion.n}-${eleccion.col}`} formato={formato} inicial={marca?.texto} abierto={!sugeridos.length} alElegir={elegir} />
        </div>
      )}
    </Pagina>
  );

  function mover(hacia: -1 | 1) {
    if (!eleccion || typeof eleccion.col !== 'number') return;
    const r = moverAcorde(base(eleccion.n), eleccion.n, eleccion.col, hacia);
    if (!r) return;
    guardar(r.cuerpo);
    setEleccion({ n: eleccion.n, col: r.col });
  }
}

/** "sobre «car»", para saber qué se tocó. */
function donde(linea: Linea | undefined, col: number | 'nuevo'): string {
  if (!linea || linea.tipo === 'acordes' || col === 'nuevo') return 'en el renglón de acordes';
  if (linea.tipo !== 'letra' || col >= linea.texto.length) return 'al final del verso';
  const desde = linea.texto.lastIndexOf(' ', col) + 1;
  const hasta = linea.texto.indexOf(' ', col);
  const palabra = linea.texto.slice(desde, hasta < 0 ? undefined : hasta);
  return palabra.trim() ? `sobre «${palabra}»` : 'entre dos palabras';
}

function claseDe(m: Marca | undefined): string {
  if (!m) return '';
  if (m.propuesto) return 'propuesto';
  return leerAcorde(m.texto) ? 'ac' : 'nota';
}

interface PropsRenglon {
  linea: Linea;
  formato: FormatoAcordes;
  elegida: number | 'nuevo' | null;
  alTocar: (col: number | 'nuevo') => void;
}

function Renglon({ linea: l, formato, elegida, alTocar }: PropsRenglon) {
  switch (l.tipo) {
    case 'vacia':
      return <div className="ed-vacia" />;
    case 'seccion':
      return <div className="seccion">{l.texto}</div>;
    case 'tab':
      return <pre className="ed-tab">{l.texto}</pre>;
    case 'comentario':
      return <p className="comentario">{l.texto}</p>;
    case 'acordes': {
      const piezas = [
        ...l.marcas.map((m) => ({ col: m.col, marca: m as Marca | undefined, texto: convertirAcorde(m.texto, formato) })),
        ...[...l.texto.matchAll(/\S+/g)].map((x) => ({ col: x.index + 0.5, marca: undefined, texto: x[0] })),
      ].sort((a, b) => a.col - b.col);
      return (
        <div className="ed-linea ed-acordes">
          {piezas.map((p) =>
            p.marca ? (
              <span key={p.col} role="button" className={`ed-chip ${claseDe(p.marca)} ${elegida === p.col ? 'elegida' : ''}`} onClick={() => alTocar(p.col)}>
                {p.texto}
              </span>
            ) : (
              <span key={p.col} className="nota">
                {p.texto}
              </span>
            ),
          )}
          <span role="button" aria-label="Sumar un acorde" className={`ed-chip mas ${elegida === 'nuevo' ? 'elegida' : ''}`} onClick={() => alTocar('nuevo')}>
            +
          </span>
        </div>
      );
    }
    case 'letra': {
      const { trozos, finales } = trozosDe(l.texto, l.marcas);
      const extra = lugarExtra(l.texto, l.marcas, formato, medirEnPantalla);
      const antes = (col: number) => (extra.has(col) ? { paddingLeft: `${extra.get(col)!.toFixed(2)}em` } : undefined);
      const cel = (c: Celda, fin = false) => (
        <Silaba key={c.col} celda={c} fin={fin} formato={formato} elegida={elegida === c.col} alTocar={() => alTocar(c.col)} estilo={antes(c.col)} />
      );
      return (
        <div className="ed-linea">
          {trozos.map((t) => {
            if (t.tipo === 'espacio')
              return t.celda.marca ? cel(t.celda) : <span key={t.celda.col} style={antes(t.celda.col)}>{t.celda.texto}</span>;
            return (
              <span className="ed-pal" key={t.celdas[0]!.col}>
                {t.celdas.map((c) => cel(c))}
              </span>
            );
          })}{' '}
          {finales.length ? finales.map((c) => cel(c, true)) : cel({ col: alFinal(l.texto), texto: '' }, true)}
        </div>
      );
    }
  }
}

interface PropsSilaba {
  celda: Celda;
  fin: boolean;
  formato: FormatoAcordes;
  elegida: boolean;
  alTocar: () => void;
  estilo?: { paddingLeft: string };
}

/** La sílaba con su acorde encima. El acorde puede pasar por arriba de las siguientes, pero al tocarlo se elige su sílaba. */
function Silaba({ celda, fin, formato, elegida, alTocar, estilo }: PropsSilaba) {
  const { marca } = celda;
  return (
    <span role="button" className={`ed-cel ${fin ? 'fin' : ''} ${elegida ? 'elegida' : ''}`} style={estilo} onClick={alTocar}>
      <span className={`ed-ac ${claseDe(marca)}`}>{marca ? convertirAcorde(marca.texto, formato) : fin ? '+' : ''}</span>
      {celda.texto}
    </span>
  );
}

/** Para un acorde que la canción todavía no usa: nota, tipo y bajo, o escrito a mano. */
function Armador({ formato, inicial, abierto, alElegir }: { formato: FormatoAcordes; inicial?: string; abierto: boolean; alElegir: (a: string) => void }) {
  const leido = inicial ? leerAcorde(inicial) : null;
  const [raiz, setRaiz] = useState<number | null>(leido?.raiz ?? null);
  const [tipo, setTipo] = useState(() => TIPOS.find((t) => leido && t.menor === leido.menor && t.sufijo === leido.sufijo) ?? TIPOS[0]!);
  const [bajo, setBajo] = useState<number | null>(leido?.bajo ?? null);
  const [escrito, setEscrito] = useState('');
  const notas = notasEn(formato);
  const armado = raiz === null ? null : armarAcorde(raiz, tipo, bajo, formato);
  const aMano = leerEscrito(escrito, formato);

  return (
    <details className="armador" open={abierto}>
      <summary>Otro acorde</summary>
      <div className="notas">
        {notas.map((nota, v) => (
          <button key={nota} className={`boton ${raiz === v ? 'activo' : ''}`} onClick={() => setRaiz(v)}>
            {nota}
          </button>
        ))}
      </div>
      <div className="tipos">
        {TIPOS.map((t) => (
          <button key={t.nombre} className={`boton chiquito ${tipo === t ? 'activo' : ''}`} onClick={() => setTipo(t)}>
            {t.nombre}
          </button>
        ))}
      </div>
      <div className="poner">
        <label>
          Bajo
          <select value={bajo ?? ''} onChange={(e) => setBajo(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Ninguno</option>
            {notas.map((nota, v) => (
              <option key={nota} value={v}>
                {nota}
              </option>
            ))}
          </select>
        </label>
        <button className="boton principal" disabled={!armado} onClick={() => armado && alElegir(armado)}>
          {armado ? `Poner ${armado}` : 'Elegí la nota'}
        </button>
      </div>
      <form
        className="poner"
        onSubmit={(e) => {
          e.preventDefault();
          if (aMano) {
            alElegir(aMano);
            setEscrito('');
          }
        }}
      >
        <input value={escrito} onChange={(e) => setEscrito(e.target.value)} placeholder="O escribilo: Lam7, x2…" aria-label="Escribir el acorde" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        <button className="boton" disabled={!aMano}>
          Poner
        </button>
      </form>
    </details>
  );
}
