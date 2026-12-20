/** Pantalla inicial: buscar, salir a los sitios y "Pegar y tocar". */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dejarGuardado, enlaceDeBusqueda, guardarPendiente, leerGuardado, pideVersionPC, soloParaVer, useAjustes, verPendiente, type Sitio,
} from '../datos/ajustes';
import { buscar } from '../datos/buscar';
import { mirarPortapapeles } from '../datos/traer';
import { useCanciones, useErrorAlGuardar } from '../datos/useCanciones';
import { avisar } from '../avisos';
import { ir } from '../ruta';
import { AvisoDeNube } from './Cuenta';
import { Fila } from './Fila';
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

/** Sobrevive a entrar y salir de una canción. */
let ultimaBusqueda: string | null = null;

export function Inicio() {
  const todas = useCanciones();
  const { sitios } = useAjustes();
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

  const resultados = useMemo(() => buscar(todas, texto), [todas, texto]);
  const vivas = useMemo(() => todas.filter((c) => c.borrada === null), [todas]);
  const recientes = useMemo(
    () => [...vivas].sort((a, b) => Math.max(b.tocada, b.creada) - Math.max(a.tocada, a.creada)).slice(0, 8),
    [vivas],
  );
  const favoritas = useMemo(
    () => vivas.filter((c) => c.favorita).sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')),
    [vivas],
  );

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
