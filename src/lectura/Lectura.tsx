/** Pantalla de lectura: la canción ocupa todo y las barras aparecen al tocar. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { leerCuerpo } from '../cancion/cuerpo';
import { proponerAcordes } from '../cancion/proponer';
import { guardarVista, useAjustes, verVista, type Vista } from '../datos/ajustes';
import { alternarFavorita, marcarTocada } from '../datos/repositorio';
import { useCancion } from '../datos/useCanciones';
import { ir, volver } from '../ruta';
import { acomodar } from './acomodar';
import { Hoja } from './Hoja';
import { cuantasRepetidas } from './resumir';
import { usePantallaEncendida } from './usePantallaEncendida';

const LIMITE = { minimo: 9, maximo: 44 };
const limitar = (n: number) => Math.round(Math.min(LIMITE.maximo, Math.max(LIMITE.minimo, n)) * 4) / 4;

export function Lectura({ id }: { id: string }) {
  const cancion = useCancion(id);
  const ajustes = useAjustes();
  const [vista, setVista] = useState<Vista>(() => verVista(id));
  const [barras, setBarras] = useState(false);
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const marco = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const tamActual = useRef(16);
  usePantallaEncendida();

  useEffect(() => {
    void marcarTocada(id);
  }, [id]);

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
  const mostradas = (!vista.sinPropuestos && conPropuestos) || lineas;
  const resumir = vista.resumir ?? ajustes.resumir;
  const hayRepetidas = useMemo(() => cuantasRepetidas(mostradas, ajustes.formato) > 0, [mostradas, ajustes.formato]);
  useLayoutEffect(() => {
    if (!hoja.current || !medida.ancho || !medida.alto) return;
    const r = acomodar(hoja.current, { ...medida, minimo: ajustes.letraMinima, tam: vista.tam });
    tamActual.current = r.tam;
    hoja.current.dataset.entra = String(r.entra);
  }, [cuerpo, medida, vista, resumir, ajustes.letraMinima, ajustes.formato]);

  // Agrandar o achicar con dos dedos
  useEffect(() => {
    const m = marco.current;
    if (!m) return;
    let inicio: { distancia: number; tam: number } | null = null;
    let cuadro = 0;
    const distancia = (e: TouchEvent) =>
      Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const empezar = (e: TouchEvent) => {
      if (e.touches.length === 2) inicio = { distancia: distancia(e), tam: tamActual.current };
    };
    const mover = (e: TouchEvent) => {
      if (!inicio || e.touches.length !== 2) return;
      e.preventDefault();
      const tam = limitar((inicio.tam * distancia(e)) / inicio.distancia);
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => setVista((v) => ({ ...v, tam })));
    };
    const terminar = (e: TouchEvent) => {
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

  const encabezado = [cancion.titulo, cancion.artista, cancion.cejilla ? `Cejilla ${cancion.cejilla}` : ''].filter(Boolean).join(' · ');

  return (
    <div className="lectura">
      <div
        className="marco"
        ref={marco}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          if (window.getSelection()?.toString()) return;
          setBarras((b) => !b);
        }}
      >
        <div className="hoja" ref={hoja}>
          <Hoja
            lineas={mostradas}
            encabezado={encabezado}
            propuestos={conPropuestos && !vista.sinPropuestos}
            alAlternarPropuestos={alAlternarPropuestos}
            formato={ajustes.formato}
            tabsPlegadas={vista.tabsPlegadas}
            alPlegarTabs={alPlegarTabs}
            resumir={resumir && hayRepetidas}
          />
        </div>
      </div>

      {barras && (
        <>
          <header className="barra arriba">
            <button className="boton" onClick={volver}>
              ‹ Volver
            </button>
            <div className="barra-titulo">
              <strong>{cancion.titulo}</strong>
              <span>{cancion.artista}</span>
            </div>
            <button className="boton" onClick={() => ir(`/acordes/${id}`)}>
              Acordes
            </button>
            <button className="boton" onClick={() => ir(`/editar/${id}`)}>
              {cancion.revisar.length ? 'Revisar' : 'Editar'}
            </button>
          </header>
          <footer className="barra abajo">
            {(conPropuestos || hayRepetidas) && (
              <div className="entero opciones">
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
          </footer>
        </>
      )}
    </div>
  );
}
