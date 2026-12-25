/** Pantalla inicial: buscar, salir a los sitios y "Pegar y tocar". */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cambiarAjustes, dejarGuardado, enlaceDeBusqueda, guardarPendiente, leerGuardado, pideVersionPC, soloParaVer, useAjustes, verPendiente, type Sitio,
} from '../datos/ajustes';
import { bajarRespaldo, convieneRespaldar, dejarParaDespues } from '../datos/bajarRespaldo';
import { buscar, prepararBuscador } from '../datos/buscar';
import { idDeHoy, nombreDeLista, temasDe } from '../datos/listas';
import { verMapa } from '../datos/repositorio';
import { mirarPortapapeles } from '../datos/traer';
import { useCanciones, useErrorAlGuardar, useLista, useListas } from '../datos/useCanciones';
import { conPreferidas } from '../datos/versiones';
import { avisar } from '../avisos';
import { useNube } from '../nube/cuenta';
import { ir } from '../ruta';
import { AvisoDeNube } from './Cuenta';
import { Fila } from './Fila';
import { cuantosTemas } from './Listas';
import { CartelProblema } from './Problema';
import { tocarTexto, type Problema } from './tocar';

/** Se muestra la primera vez que se toca LaCuerda en el celular. */
function AyudaVersionPC({ sitio, enlace, alCerrar }: { sitio: Sitio; enlace: string; alCerrar: () => void }) {
  return (
    <div className="cartel" role="alertdialog" aria-label={`Cómo copiar de ${sitio.nombre}`}>
      <h2>{sitio.nombre} necesita un paso, una sola vez</h2>
      <p>En el celular no deja copiar. En su versión para computadoras, sí. Cuando se abra la canción:</p>
      <ol>
        <li>Tocá los tres puntitos (⋮) de Chrome.</li>
        <li>Activá “Sitio para computadoras”. Chrome lo recuerda para la próxima.</li>
        <li>Mantené apretado sobre el título, tocá “Seleccionar todo” y “Copiar”.</li>
      </ol>
      <a className="boton principal" href={enlace} target="_blank" rel="noopener noreferrer" onClick={alCerrar}>
        Entendido, abrir {sitio.nombre}
      </a>
    </div>
  );
}

/** Solo si cambiaron muchas cosas desde el último archivo. Se puede dejar para más adelante. */
function RecordarRespaldo() {
  const todas = useCanciones();
  const listas = useListas();
  const { sesion } = useNube();
  const [, refrescar] = useState(0);
  const cuantas = convieneRespaldar([...todas, ...listas], sesion === 'adentro');
  if (!cuantas) return null;
  return (
    <div className="buscabas">
      <span>{cuantas} cambios sin respaldo</span>
      <span className="juntos">
        <button
          className="boton chiquito"
          onClick={() => {
            bajarRespaldo();
            refrescar((n) => n + 1);
          }}
        >
          Guardar respaldo
        </button>
        <button
          className="boton chiquito"
          onClick={() => {
            dejarParaDespues();
            refrescar((n) => n + 1);
          }}
        >
          Más adelante
        </button>
      </span>
    </div>
  );
}

/** A qué se pasa al tocarlo: la luna si es de día, el sol si es de noche. */
function Astro({ sol }: { sol: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {sol ? (
        <>
          <circle cx="12" cy="12" r="4.6" fill="currentColor" />
          <path
            d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M4.8 19.2l2.1-2.1M17.1 6.9l2.1-2.1"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <path d="M20.5 14.6A9 9 0 0 1 9.4 3.5a9 9 0 1 0 11.1 11.1Z" fill="currentColor" />
      )}
    </svg>
  );
}

/** Sobrevive a entrar y salir de una canción. */
let ultimaBusqueda: string | null = null;

export function Inicio() {
  const todas = useCanciones();
  const { sitios, tema } = useAjustes();
  const errorAlGuardar = useErrorAlGuardar();
  const [texto, setTexto] = useState(() => ultimaBusqueda ?? verPendiente());
  const [pendiente, setPendiente] = useState(verPendiente);
  const [copiada, setCopiada] = useState<{ texto: string; titulo: string } | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [ayuda, setAyuda] = useState<Sitio | null>(null);
  const lista = useRef<HTMLElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  const escribir = (t: string) => {
    ultimaBusqueda = t;
    setTexto(t);
  };

  // Al volver del navegador: recordar qué se buscaba y, si hay permiso, ver si se copió una canción
  useEffect(() => {
    const revisar = () => {
      if (document.visibilityState !== 'visible') return;
      setPendiente(verPendiente());
      void mirarPortapapeles().then(setCopiada);
    };
    revisar();
    window.addEventListener('focus', revisar);
    document.addEventListener('visibilitychange', revisar);
    return () => {
      window.removeEventListener('focus', revisar);
      document.removeEventListener('visibilitychange', revisar);
    };
  }, []);

  // En los ratos libres, así la primera letra que se escribe ya responde al instante
  useEffect(() => {
    let turno = 0;
    const seguir = () => {
      turno = requestIdleCallback((rato) => {
        if (!prepararBuscador(todas, () => rato.timeRemaining() > 2)) seguir();
      });
    };
    seguir();
    return () => cancelIdleCallback(turno);
  }, [todas]);

  const resultados = useMemo(() => conPreferidas(buscar(todas, texto), todas), [todas, texto]);
  const vivas = useMemo(() => conPreferidas(todas.filter((c) => c.borrada === null), todas), [todas]);
  const recientes = useMemo(() => {
    const porUso = todas.filter((c) => c.borrada === null).sort((a, b) => Math.max(b.tocada, b.creada) - Math.max(a.tocada, a.creada));
    return conPreferidas(porUso, todas).slice(0, 8);
  }, [todas]);
  const favoritas = useMemo(
    () => vivas.filter((c) => c.favorita).sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')),
    [vivas],
  );
  const hoy = useLista(idDeHoy());
  const temasDeHoy = useMemo(() => (hoy && hoy.borrada === null ? temasDe(hoy, verMapa()).length : 0), [hoy, todas]);

  const tocar = useCallback(async (contenido: string) => {
    const p = await tocarTexto(contenido);
    if (p) setProblema(p);
    else ultimaBusqueda = '';
  }, []);

  const pegarYTocar = async () => {
    if (copiada) return tocar(copiada.texto);
    let contenido: string;
    try {
      contenido = await navigator.clipboard.readText();
    } catch {
      // Sin permiso para leer lo copiado: se pega a mano
      ir('/pegar');
      return;
    }
    await tocar(contenido);
  };

  const activos = sitios.filter((s) => s.activo);
  const buscando = texto.trim();

  return (
    <div className="inicio">
      <header className="cabecera">
        <h1>Cancionero</h1>
        <AvisoDeNube />
        <button className="boton solo-ancho" onClick={() => ir('/tanda')}>
          Cargar varias
        </button>
        <button
          className="boton astro"
          aria-label={tema === 'claro' ? 'Pasar a modo noche' : 'Pasar a modo día'}
          title={tema === 'claro' ? 'Modo noche' : 'Modo día'}
          onClick={() => cambiarAjustes({ tema: tema === 'claro' ? 'oscuro' : 'claro' })}
        >
          <Astro sol={tema === 'oscuro'} />
        </button>
        <button className="boton" onClick={() => ir('/listas')}>
          Listas
        </button>
        <button className="boton" onClick={() => ir('/ajustes')}>
          Ajustes
        </button>
      </header>

      <form
        className="buscador"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          campo.current?.blur();
        }}
      >
        <input
          ref={campo}
          value={texto}
          onChange={(e) => escribir(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder="Tema, artista o letra"
          aria-label="Buscar por tema, artista o letra"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {texto && (
          <button
            type="button"
            className="borrar-texto"
            aria-label="Borrar la búsqueda"
            onClick={() => {
              escribir('');
              campo.current?.focus();
            }}
          >
            ✕
          </button>
        )}
      </form>

      <main className="lista" ref={lista}>
        {errorAlGuardar && (
          <p className="alerta">No pude guardar el último cambio en este dispositivo. Fijate si queda espacio libre.</p>
        )}
        {ayuda && buscando && (
          <AyudaVersionPC
            sitio={ayuda}
            enlace={enlaceDeBusqueda(ayuda, buscando)}
            alCerrar={() => {
              dejarGuardado('ayudaVersionPC', true);
              guardarPendiente(buscando);
              setAyuda(null);
            }}
          />
        )}
        {problema && <CartelProblema problema={problema} alCerrar={() => setProblema(null)} />}
        {pendiente && !problema && (
          <div className="buscabas">
            <span>
              Buscabas <strong>{pendiente}</strong>
            </span>
            <button
              className="boton chiquito"
              onClick={() => {
                guardarPendiente('');
                setPendiente('');
              }}
            >
              Olvidar
            </button>
          </div>
        )}

        {buscando ? (
          <section>
            <h2>En mi cancionero</h2>
            {resultados.slice(0, 30).map((c) => (
              <Fila key={c.id} cancion={c} todas={todas} />
            ))}
            {!resultados.length && <p className="vacio">No la tenés guardada. Buscala afuera con los botones de abajo.</p>}
          </section>
        ) : vivas.length ? (
          <>
            {temasDeHoy > 0 && (
              <button className="fila de-hoy" onClick={() => ir(`/lista/${hoy!.id}`)}>
                <span className="fila-texto">
                  <strong>{hoy!.nombre ? nombreDeLista(hoy!) : 'Lista de hoy'}</strong>
                  <span>{cuantosTemas(temasDeHoy)}</span>
                </span>
                <span className="etiqueta">abrir</span>
              </button>
            )}
            <section>
              <h2>Recientes</h2>
              {recientes.map((c) => (
                <Fila key={c.id} cancion={c} todas={todas} />
              ))}
            </section>
            {favoritas.length > 0 && (
              <section>
                <h2>Favoritas</h2>
                {favoritas.map((c) => (
                  <Fila key={c.id} cancion={c} todas={todas} />
                ))}
              </section>
            )}
            <RecordarRespaldo />
            <button className="boton ver-todas" onClick={() => ir('/todas')}>
              Ver todas ({vivas.length})
            </button>
          </>
        ) : (
          <div className="bienvenida">
            <p>Todavía no guardaste canciones. Para traer la primera:</p>
            <ol>
              <li>Escribí el tema arriba.</li>
              <li>Tocá un sitio y abrí la canción. Los que dicen “solo ver” no dejan copiar.</li>
              <li>Mantené apretado sobre el título de la canción, tocá “Seleccionar todo” y “Copiar”.</li>
              <li>Volvé acá y tocá “Pegar y tocar”.</li>
            </ol>
          </div>
        )}
      </main>

      <footer className="acciones">
        <div className="sitios">
          {activos.map((s) => (
            <a
              key={s.id}
              className="boton"
              href={buscando ? enlaceDeBusqueda(s, buscando) : undefined}
              role="link"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!buscando) {
                  e.preventDefault();
                  campo.current?.focus();
                  avisar('Primero escribí qué tema buscás');
                  return;
                }
                if (pideVersionPC(s.id) && !leerGuardado('ayudaVersionPC', false)) {
                  e.preventDefault();
                  campo.current?.blur();
                  setAyuda(s);
                  lista.current?.scrollTo(0, 0);
                  return;
                }
                guardarPendiente(buscando);
              }}
            >
              {s.nombre}
              {soloParaVer(s.id) && <small>solo ver</small>}
            </a>
          ))}
        </div>
        <button className={`boton principal gigante ${copiada ? 'late' : ''}`} onClick={() => void pegarYTocar()}>
          {copiada ? (
            <>
              Tocar lo que copiaste
              <small>{copiada.titulo}</small>
            </>
          ) : (
            'Pegar y tocar'
          )}
        </button>
      </footer>
    </div>
  );
}
