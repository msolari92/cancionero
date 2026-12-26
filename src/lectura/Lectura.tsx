/** Pantalla de lectura: la canción ocupa todo y las barras aparecen al tocar. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { nombrarCorrimiento, transponerAcorde, transponerLineas } from '../acordes/transponer';
import { avisar } from '../avisos';
import { leerCuerpo } from '../cancion/cuerpo';
import { proponerAcordes } from '../cancion/proponer';
import { guardarVista, useAjustes, verVista, type Vista } from '../datos/ajustes';
import { agregarAHoy, idDeHoy, nombreDeLista, sacarTema, temasDe } from '../datos/listas';
import { alternarFavorita, cambiar, dejarDePreferir, marcarTocada, preferir, verMapa } from '../datos/repositorio';
import { corrimiento } from '../datos/tipos';
import { useCancion, useCanciones, useLista } from '../datos/useCanciones';
import { preferidaDe, versionesDe } from '../datos/versiones';
import { mandarALaPapelera, Tacho } from '../pantallas/Tacho';
import { ir, volver } from '../ruta';
import { acomodar } from './acomodar';
import { Diagrama } from './Diagrama';
import { Hoja } from './Hoja';
import { cuantasRepetidas } from './resumir';
import { usePantallaEncendida } from './usePantallaEncendida';

const LIMITE = { minimo: 9, maximo: 44 };
const limitar = (n: number) => Math.round(Math.min(LIMITE.maximo, Math.max(LIMITE.minimo, n)) * 4) / 4;

const VELOCIDAD = { minima: 1, maxima: 30 };
/** Píxeles por segundo: con la letra más grande, baja más rápido y se lee al mismo ritmo. */
const pixeles = (velocidad: number, tam: number) => (velocidad * tam) / 20;
/** La primera vez, que lo que falta de la canción pase en unos tres minutos. */
const SEGUNDOS_DE_CANCION = 200;

/** Al pasar de una versión a otra, las barras siguen a la vista para poder elegir. */
let barrasAlAbrir = false;

type Modo = 'quieto' | 'andando' | 'pausa';
interface AcordeTocado {
  nombre: string;
  arriba: boolean;
  izquierda: boolean;
}

/** Con `idLista`, se pasa a la canción siguiente deslizando el dedo, con los botones o con las flechas del teclado. */
export function Lectura({ id, idLista }: { id: string; idLista: string }) {
  const cancion = useCancion(id);
  const todas = useCanciones();
  const lista = useLista(idLista);
  const hoy = useLista(idDeHoy());
  const ajustes = useAjustes();
  const [vista, setVista] = useState<Vista>(() => verVista(id));
  const [barras, setBarras] = useState(barrasAlAbrir);
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const [entra, setEntra] = useState(true);
  const [modo, setModo] = useState<Modo>('quieto');
  const [velocidadInicial, setVelocidadInicial] = useState(10);
  const [tocado, setTocado] = useState<AcordeTocado | null>(null);
  const pausoAlTocar = useRef(false);
  const marco = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const tamActual = useRef(16);
  usePantallaEncendida();

  useEffect(() => {
    barrasAlAbrir = false;
    void marcarTocada(id);
  }, [id]);

  const recorrido = useMemo(() => (lista && lista.borrada === null ? temasDe(lista, verMapa()) : []), [lista, todas]);
  let posicion = recorrido.findIndex((c) => c.id === id);
  // Se está viendo otra versión del tema de la lista
  if (posicion < 0 && cancion) posicion = recorrido.findIndex((c) => c.grupoVersion === cancion.grupoVersion);
  const anterior = posicion > 0 ? recorrido[posicion - 1] : undefined;
  const siguiente = posicion >= 0 ? recorrido[posicion + 1] : undefined;

  /** Null si no se está tocando una lista. */
  const pasar = useRef<((paso: 1 | -1) => boolean) | null>(null);
  useEffect(() => {
    pasar.current =
      posicion < 0
        ? null
        : (paso) => {
            const otra = paso > 0 ? siguiente : anterior;
            if (otra) ir(`/c/${otra.id}/${idLista}`, true);
            else avisar(paso > 0 ? 'Es el último tema de la lista' : 'Es el primer tema de la lista');
            return !!otra;
          };
  });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : null;
      if (paso && !e.altKey && !e.ctrlKey && !e.metaKey) pasar.current?.(paso);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  const cambiarVista = useCallback(
    (cambios: Partial<Vista>) =>
      setVista((v) => {
        const nueva = { ...v, ...cambios };
        guardarVista(id, nueva);
        return nueva;
      }),
    [id],
  );

  useLayoutEffect(() => {
    const m = marco.current;
    if (!m) return;
    const medir = () => setMedida({ ancho: m.clientWidth, alto: m.clientHeight });
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(m);
    return () => observador.disconnect();
  }, [!!cancion]);

  const cuerpo = cancion?.cuerpo;
  const lineas = useMemo(() => leerCuerpo(cuerpo ?? ''), [cuerpo]);
  const conPropuestos = useMemo(() => proponerAcordes(lineas), [lineas]);
  const corrido = cancion ? corrimiento(cancion) : 0;
  const mostradas = useMemo(
    () => transponerLineas((!vista.sinPropuestos && conPropuestos) || lineas, corrido, ajustes.formato),
    [lineas, conPropuestos, vista.sinPropuestos, corrido, ajustes.formato],
  );
  const resumir = vista.resumir ?? ajustes.resumir;
  const hayRepetidas = useMemo(() => cuantasRepetidas(mostradas, ajustes.formato) > 0, [mostradas, ajustes.formato]);
  useLayoutEffect(() => {
    if (!hoja.current || !medida.ancho || !medida.alto) return;
    const r = acomodar(hoja.current, { ...medida, minimo: ajustes.letraMinima, tam: vista.tam });
    tamActual.current = r.tam;
    hoja.current.dataset.entra = String(r.entra);
    setEntra(r.entra);
  }, [cuerpo, cancion?.rasgueo, medida, vista, resumir, corrido, ajustes.letraMinima, ajustes.formato]);

  const velocidad = cancion?.velocidad || velocidadInicial;

  // Scroll automático: baja de a poco mientras no se toque la pantalla
  useEffect(() => {
    const m = marco.current;
    if (modo !== 'andando' || !m) return;
    let posicion = m.scrollTop;
    let antes = performance.now();
    let cuadro = 0;
    const paso = (ahora: number) => {
      const segundos = Math.min(0.25, (ahora - antes) / 1000);
      antes = ahora;
      // Si se movió con la rueda del mouse, sigue desde ahí
      if (Math.abs(m.scrollTop - posicion) > 3) posicion = m.scrollTop;
      posicion += pixeles(velocidad, tamActual.current) * segundos;
      m.scrollTop = posicion;
      if (m.scrollTop + m.clientHeight >= m.scrollHeight - 1) {
        setModo('quieto');
        // Terminó el tema: que la siguiente quede a un toque
        if (pasar.current) setBarras(true);
        return;
      }
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [modo, velocidad]);

  // En la computadora, la barra espaciadora frena y sigue
  useEffect(() => {
    if (modo === 'quieto') return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== ' ' || (e.target as HTMLElement).closest('button, input, select, textarea')) return;
      e.preventDefault();
      setModo((x) => (x === 'andando' ? 'pausa' : 'andando'));
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [modo]);

  const empezarScroll = () => {
    const m = marco.current;
    if (!m) return;
    setBarras(false);
    setTocado(null);
    if (!cancion?.velocidad) {
      const falta = m.scrollHeight - m.clientHeight - m.scrollTop;
      const elegida = ((falta / SEGUNDOS_DE_CANCION) * 20) / tamActual.current;
      setVelocidadInicial(Math.round(Math.min(VELOCIDAD.maxima, Math.max(VELOCIDAD.minima, elegida))));
    }
    setModo('andando');
  };
  const cambiarVelocidad = (paso: number) => {
    const nueva = Math.min(VELOCIDAD.maxima, Math.max(VELOCIDAD.minima, velocidad + paso));
    if (nueva !== cancion?.velocidad) void cambiar(id, { velocidad: nueva });
  };

  // Con dos dedos, agrandar o achicar. Con uno hacia el costado, pasar de tema si se está tocando una lista
  useEffect(() => {
    const m = marco.current;
    if (!m) return;
    let inicio: { distancia: number; tam: number } | null = null;
    let dedo: { x: number; y: number; haciaElCostado: boolean | null } | null = null;
    let cuadro = 0;
    const correr = (x: number, suave = false) => {
      if (!hoja.current) return;
      hoja.current.style.transition = suave ? 'transform 0.15s' : '';
      hoja.current.style.transform = x ? `translateX(${x}px)` : '';
    };
    const distancia = (e: TouchEvent) =>
      Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const empezar = (e: TouchEvent) => {
      if (dedo?.haciaElCostado) correr(0);
      dedo = null;
      if (e.touches.length === 2) inicio = { distancia: distancia(e), tam: tamActual.current };
      else if (e.touches.length === 1 && pasar.current) dedo = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, haciaElCostado: null };
    };
    const mover = (e: TouchEvent) => {
      if (dedo && e.touches.length === 1) {
        const x = e.touches[0]!.clientX - dedo.x;
        const y = e.touches[0]!.clientY - dedo.y;
        if (dedo.haciaElCostado === null && Math.hypot(x, y) > 12) dedo.haciaElCostado = Math.abs(x) > Math.abs(y) * 1.5;
        if (dedo.haciaElCostado) correr(x);
      }
      if (!inicio || e.touches.length !== 2) return;
      e.preventDefault();
      const tam = limitar((inicio.tam * distancia(e)) / inicio.distancia);
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => setVista((v) => ({ ...v, tam })));
    };
    const terminar = (e: TouchEvent) => {
      if (dedo?.haciaElCostado) {
        const x = e.type === 'touchend' ? e.changedTouches[0]!.clientX - dedo.x : 0;
        const alcanza = Math.abs(x) > Math.min(90, m.clientWidth * 0.2);
        if (!alcanza || !pasar.current?.(x < 0 ? 1 : -1)) correr(0, true);
      }
      dedo = null;
      if (!inicio || e.touches.length >= 2) return;
      inicio = null;
      setVista((v) => {
        guardarVista(id, v);
        return v;
      });
    };
    m.addEventListener('touchstart', empezar, { passive: true });
    m.addEventListener('touchmove', mover, { passive: false });
    m.addEventListener('touchend', terminar);
    m.addEventListener('touchcancel', terminar);
    return () => {
      cancelAnimationFrame(cuadro);
      m.removeEventListener('touchstart', empezar);
      m.removeEventListener('touchmove', mover);
      m.removeEventListener('touchend', terminar);
      m.removeEventListener('touchcancel', terminar);
    };
  }, [id, !!cancion]);

  const alPlegarTabs = useCallback(
    () => cambiarVista({ tabsPlegadas: !vista.tabsPlegadas }),
    [cambiarVista, vista.tabsPlegadas],
  );

  const alAlternarPropuestos = useCallback(
    () => cambiarVista({ sinPropuestos: !vista.sinPropuestos }),
    [cambiarVista, vista.sinPropuestos],
  );

  if (!cancion || cancion.borrada !== null) {
    return (
      <main className="pagina centrada">
        <p>{cancion ? 'Esta canción está en la papelera.' : 'No encontré esta canción en este dispositivo.'}</p>
        <button className="boton principal" onClick={() => ir(cancion ? '/papelera' : '/', true)}>
          {cancion ? 'Ir a la papelera' : 'Ir al inicio'}
        </button>
      </main>
    );
  }

  const cejilla = cancion.cejillaUso ?? cancion.cejilla;
  const tono = cancion.tono && transponerAcorde(cancion.tono, cancion.semitonos, ajustes.formato);
  const lugar = posicion >= 0 ? `${posicion + 1} de ${recorrido.length}` : '';
  const encabezado = [lugar, cancion.titulo, cancion.artista, tono && `Tono ${tono}`, cejilla ? `Cejilla ${cejilla}` : '']
    .filter(Boolean)
    .join(' · ');
  const subirTono = (paso: number) => void cambiar(id, { semitonos: (((cancion.semitonos + paso) % 12) + 18) % 12 - 6 });
  const moverCejilla = (paso: number) => {
    const nueva = Math.min(12, Math.max(0, cejilla + paso));
    void cambiar(id, { cejillaUso: nueva === cancion.cejilla ? null : nueva });
  };
  const nombreTono = nombrarCorrimiento(cancion.semitonos);

  const versiones = versionesDe(cancion, todas);
  const numero = versiones.findIndex((v) => v.id === id);
  const esPreferida = preferidaDe(cancion, todas)?.id === id;
  const verOtraVersion = () => {
    barrasAlAbrir = true;
    ir(`/c/${versiones[(numero + 1) % versiones.length]!.id}${idLista && `/${idLista}`}`, true);
  };
  const alternarPreferida = () => {
    void (esPreferida ? dejarDePreferir(id) : preferir(id));
    avisar(esPreferida ? 'Al buscar van a aparecer todas las versiones' : 'Al buscar va a aparecer esta versión');
  };

  const enHoy = !!hoy && hoy.borrada === null && hoy.temas.includes(id);
  const alternarHoy = () => {
    if (enHoy) {
      void sacarTema(hoy.id, id);
      avisar('Sacada de la lista de hoy', { nombre: 'Deshacer', hacer: () => void agregarAHoy(id) }, 4);
    } else {
      void agregarAHoy(id);
      avisar('Agregada a la lista de hoy', { nombre: 'Ver lista', hacer: () => ir(`/lista/${idDeHoy()}`) }, 4);
    }
  };

  return (
    <div className="lectura">
      <div
        className="marco"
        ref={marco}
        onPointerDown={() => {
          pausoAlTocar.current = modo === 'andando';
          if (pausoAlTocar.current) setModo('pausa');
        }}
        onClick={(e) => {
          const donde = e.target as HTMLElement;
          if (donde.closest('button')) return;
          if (window.getSelection()?.toString()) return;
          const acorde = donde.closest('.ac');
          if (acorde?.textContent?.trim()) {
            const caja = acorde.getBoundingClientRect();
            setBarras(false);
            setTocado({
              nombre: acorde.textContent.trim(),
              arriba: caja.top > window.innerHeight / 2,
              izquierda: caja.left + caja.width / 2 > window.innerWidth / 2,
            });
            return;
          }
          if (tocado) {
            setTocado(null);
            return;
          }
          if (modo !== 'quieto') {
            if (!pausoAlTocar.current) setModo('andando');
            return;
          }
          setBarras((b) => !b);
        }}
      >
        <div className="hoja" ref={hoja}>
          <Hoja
            lineas={mostradas}
            encabezado={encabezado}
            rasgueo={cancion.rasgueo}
            propuestos={conPropuestos && !vista.sinPropuestos}
            alAlternarPropuestos={alAlternarPropuestos}
            formato={ajustes.formato}
            tabsPlegadas={vista.tabsPlegadas}
            alPlegarTabs={alPlegarTabs}
            resumir={resumir && hayRepetidas}
          />
        </div>
      </div>

      {tocado && <Diagrama {...tocado} formato={ajustes.formato} alCerrar={() => setTocado(null)} />}

      {modo !== 'quieto' && (
        <div className="desplazador" role="group" aria-label="Scroll automático">
          <button className="boton" aria-label="Más lento" onClick={() => cambiarVelocidad(-1)}>
            −
          </button>
          <button
            className="boton ancho"
            aria-label={modo === 'andando' ? 'Frenar' : 'Seguir'}
            onClick={() => setModo(modo === 'andando' ? 'pausa' : 'andando')}
          >
            {modo === 'andando' ? '❚❚' : '▶'} <small>{velocidad}</small>
          </button>
          <button className="boton" aria-label="Más rápido" onClick={() => cambiarVelocidad(1)}>
            +
          </button>
          <button className="boton" aria-label="Terminar el scroll automático" onClick={() => setModo('quieto')}>
            ✕
          </button>
        </div>
      )}

      {barras && (
        <>
          <header className="barra arriba">
            <button className="boton" aria-label="Volver" onClick={volver}>
              ‹<span className="si-hay-lugar">&nbsp;Volver</span>
            </button>
            <div className="barra-titulo">
              <strong>{cancion.titulo}</strong>
              <span>{lugar ? `${nombreDeLista(lista!)} · ${lugar}` : cancion.artista}</span>
            </div>
            <button className="boton" onClick={() => ir(`/acordes/${id}`)}>
              Acordes
            </button>
            <button className="boton" onClick={() => ir(`/editar/${id}`)}>
              {cancion.revisar.length ? 'Revisar' : 'Editar'}
            </button>
            <button
              className="boton icono"
              aria-label="Borrar esta canción"
              onClick={() => {
                volver();
                mandarALaPapelera(cancion);
              }}
            >
              <Tacho />
            </button>
          </header>
          <footer className="barra abajo">
            {versiones.length > 1 && (
              <div className="entero opciones">
                <button className="boton ancho" aria-label="Ver la otra versión" onClick={verOtraVersion}>
                  Versión {numero + 1} de {versiones.length} ›
                </button>
                <button className={`boton ancho ${esPreferida ? 'activo' : ''}`} aria-pressed={esPreferida} onClick={alternarPreferida}>
                  {esPreferida ? '✓ Preferida' : 'Preferir esta'}
                </button>
              </div>
            )}
            {(conPropuestos || hayRepetidas || !entra) && (
              <div className="entero opciones">
                {!entra && (
                  <button className="boton ancho" onClick={empezarScroll}>
                    ▶ Desplazar solo
                  </button>
                )}
                {conPropuestos && (
                  <button className="boton ancho" onClick={alAlternarPropuestos}>
                    {vista.sinPropuestos ? 'Mostrar' : 'Ocultar'} propuestos
                  </button>
                )}
                {hayRepetidas && (
                  <button className="boton ancho" onClick={() => cambiarVista({ resumir: !resumir })}>
                    {resumir ? 'Mostrar todo' : 'Resumir estribillos'}
                  </button>
                )}
              </div>
            )}
            <div className="entero tonos">
              <div className="ajuste" role="group" aria-label="Tono">
                <button className="boton" aria-label="Bajar medio tono" onClick={() => subirTono(-1)}>
                  −
                </button>
                <button
                  className={`boton valor ${nombreTono ? 'activo' : ''}`}
                  aria-label={nombreTono ? 'Volver al tono original' : 'Tono original'}
                  onClick={() => void cambiar(id, { semitonos: 0 })}
                >
                  <small>Tono</small>
                  {nombreTono || 'Original'}
                </button>
                <button className="boton" aria-label="Subir medio tono" onClick={() => subirTono(1)}>
                  +
                </button>
              </div>
              <div className="ajuste" role="group" aria-label="Cejilla">
                <button className="boton" aria-label="Cejilla en un traste menos" onClick={() => moverCejilla(-1)}>
                  −
                </button>
                <button
                  className={`boton valor ${cancion.cejillaUso !== null ? 'activo' : ''}`}
                  aria-label="Volver a la cejilla de la canción"
                  onClick={() => void cambiar(id, { cejillaUso: null })}
                >
                  <small>Cejilla</small>
                  {cejilla || 'Sin'}
                </button>
                <button className="boton" aria-label="Cejilla en un traste más" onClick={() => moverCejilla(1)}>
                  +
                </button>
              </div>
            </div>
            <button className="boton" aria-label="Achicar la letra" onClick={() => cambiarVista({ tam: limitar(tamActual.current - 1) })}>
              A−
            </button>
            <button className={`boton ancho ${vista.tam === null ? 'activo' : ''}`} onClick={() => cambiarVista({ tam: null })}>
              Ajustar
            </button>
            <button className="boton" aria-label="Agrandar la letra" onClick={() => cambiarVista({ tam: limitar(tamActual.current + 1) })}>
              A+
            </button>
            <button
              className={`boton estrella ${cancion.favorita ? 'activo' : ''}`}
              aria-label="Favorita"
              aria-pressed={cancion.favorita}
              onClick={() => void alternarFavorita(id)}
            >
              {cancion.favorita ? '★' : '☆'}
            </button>
            <button className={`boton hoy ${enHoy ? 'activo' : ''}`} aria-label="En la lista de hoy" aria-pressed={enHoy} onClick={alternarHoy}>
              {enHoy ? '✓' : '+'} Hoy
            </button>
            {posicion >= 0 && (
              <div className="entero pasar">
                <button className="boton" disabled={!anterior} aria-label={anterior ? `Anterior: ${anterior.titulo}` : 'Anterior'} onClick={() => pasar.current?.(-1)}>
                  ‹
                </button>
                <button className={`boton ${siguiente ? 'principal' : ''}`} disabled={!siguiente} onClick={() => pasar.current?.(1)}>
                  <span>{siguiente ? `Siguiente: ${siguiente.titulo}` : 'Es el último tema'}</span>
                  {siguiente && ' ›'}
                </button>
              </div>
            )}
          </footer>
        </>
      )}
    </div>
  );
}
