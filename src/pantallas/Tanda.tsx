/** Carga en tanda, pensada para la PC: pegar una canción atrás de otra sin salir de la pantalla. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { avisar } from '../avisos';
import { dejarGuardado, enlaceDeBusqueda, leerGuardado, useAjustes } from '../datos/ajustes';
import { borrar, type Guardada } from '../datos/repositorio';
import { traerTexto, type Traida } from '../datos/traer';
import { useCanciones } from '../datos/useCanciones';
import { ir } from '../ruta';
import { parecido } from '../util/texto';
import { Pagina } from './Simples';

type Problema = Exclude<Traida, { tipo: 'lista' }>;
/** Lo pegado en esta visita. Sobrevive a entrar a corregir una y volver. */
let traidas: { id: string; estado: Guardada['estado'] }[] = [];

const ESTADOS: Record<Guardada['estado'], string> = {
  nueva: 'guardada',
  version: 'otra versión de un tema que ya tenías',
  repetida: 'ya la tenías, no se duplicó',
};

export function Tanda() {
  const todas = useCanciones();
  const sitios = useAjustes().sitios.filter((s) => s.activo);
  const [lista, setLista] = useState(traidas);
  const [pendientes, setPendientes] = useState<string[]>(() => leerGuardado('pendientesDeTanda', []));
  const [actual, setActual] = useState('');
  const [nuevos, setNuevos] = useState('');
  const [aMano, setAMano] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const ocupada = useRef<Promise<void>>(Promise.resolve());

  const guardarPendientes = (cambiar: (l: string[]) => string[]) =>
    setPendientes((antes) => {
      const l = cambiar(antes);
      dejarGuardado('pendientesDeTanda', l.length ? l : null);
      return l;
    });

  const anotar = useCallback((g: Guardada) => {
    const { id, titulo, artista } = g.cancion;
    traidas = [{ id, estado: g.estado }, ...traidas.filter((x) => x.id !== id)];
    setLista(traidas);
    setProblema(null);
    setActual('');
    // Se tacha de la lista el tema que se acaba de traer
    guardarPendientes((l) => {
      const notas = l.map((p) => Math.max(parecido(p, titulo), parecido(p, `${titulo} ${artista}`)));
      const mejor = notas.indexOf(Math.max(...notas));
      return mejor >= 0 && notas[mejor]! >= 0.7 ? l.filter((_, i) => i !== mejor) : l;
    });
  }, []);

  const traer = useCallback(
    (texto: string) => {
      // Pegar rápido dos seguidas las guarda en orden
      ocupada.current = ocupada.current.then(async () => {
        const r = await traerTexto(texto, { busqueda: actual });
        if (r.tipo === 'lista') anotar(r);
        else setProblema(r);
      });
    },
    [actual, anotar],
  );

  // Ctrl+V en cualquier lugar de la pantalla
  useEffect(() => {
    const alPegar = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea')) return;
      const texto = e.clipboardData?.getData('text/plain') ?? '';
      e.preventDefault();
      traer(texto);
    };
    window.addEventListener('paste', alPegar);
    return () => window.removeEventListener('paste', alPegar);
  }, [traer]);

  const porId = new Map(todas.map((c) => [c.id, c]));
  const visibles = lista.flatMap((x) => {
    const c = porId.get(x.id);
    return c && c.borrada === null ? [{ c, estado: x.estado }] : [];
  });

  return (
    <Pagina titulo="Cargar varias">
      <div className="tanda">
        <section>
          <h2>Pegá acá</h2>
          <div className="zona-pegar">
            <p>
              Copiá una canción entera en el sitio, volvé y apretá <kbd>Ctrl</kbd> + <kbd>V</kbd>.
            </p>
            <p className="chico">Se guarda sola y podés pegar la siguiente. {actual && <>Buscando: <strong>{actual}</strong></>}</p>
            <details>
              <summary>Pegar en un cuadro</summary>
              <textarea
                className="pegar"
                value={aMano}
                onChange={(e) => setAMano(e.target.value)}
                aria-label="Texto de la canción"
                spellCheck={false}
              />
              <button
                className="boton"
                disabled={!aMano.trim()}
                onClick={() => {
                  traer(aMano);
                  setAMano('');
                }}
              >
                Guardar esta
              </button>
            </details>
          </div>

          {problema && (
            <div className="cartel" role="alert">
              {problema.tipo === 'vacio' && <p>No había texto copiado.</p>}
              {problema.tipo === 'enlace' && (
                <>
                  <p>Copiaste el enlace, no la canción. Abrí la página, apretá Ctrl + A y después Ctrl + C.</p>
                  <a className="boton" href={problema.enlace} target="_blank" rel="noopener noreferrer">
                    Abrir esa página
                  </a>
                </>
              )}
              {problema.tipo === 'dudosa' && (
                <>
                  <p>Esto no parece una canción: “{problema.muestra}”</p>
                  <button className="boton" onClick={async () => anotar(await problema.guardarIgual())}>
                    Guardar igual
                  </button>
                </>
              )}
              <button className="boton" onClick={() => setProblema(null)}>
                Descartar
              </button>
            </div>
          )}

          <h2>Traídas recién ({visibles.length})</h2>
          {!visibles.length && <p className="vacio">Acá van a ir apareciendo.</p>}
          {visibles.map(({ c, estado }) => (
            <div className="fila quieta" key={c.id}>
              <span className="fila-texto">
                <strong>{c.titulo}</strong>
                <span>
                  {c.artista || 'Artista sin anotar'} · {ESTADOS[estado]}
                </span>
              </span>
              <button className="boton chiquito" onClick={() => ir(`/c/${c.id}`)}>
                Ver
              </button>
              <button className={`boton chiquito ${c.revisar.length ? 'activo' : ''}`} onClick={() => ir(`/editar/${c.id}`)}>
                {c.revisar.length ? 'Revisar' : 'Corregir'}
              </button>
              {estado !== 'repetida' && (
                <button
                  className="boton chiquito"
                  aria-label={`Quitar ${c.titulo}`}
                  onClick={() => {
                    void borrar(c.id);
                    avisar(`“${c.titulo}” fue a la papelera`);
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>

        <section>
          <h2>Temas pendientes ({pendientes.length})</h2>
          <form
            className="agregar-pendientes"
            onSubmit={(e) => {
              e.preventDefault();
              const sumar = nuevos.split('\n').map((l) => l.trim()).filter(Boolean);
              guardarPendientes((l) => [...l, ...sumar.filter((x) => !l.includes(x))]);
              setNuevos('');
            }}
          >
            <textarea
              value={nuevos}
              onChange={(e) => setNuevos(e.target.value)}
              rows={3}
              placeholder="Los temas que querés traer, uno por renglón"
              aria-label="Temas pendientes, uno por renglón"
            />
            <button className="boton" disabled={!nuevos.trim()}>
              Anotar
            </button>
          </form>
          {pendientes.map((p) => (
            <div className={`pendiente ${p === actual ? 'activo' : ''}`} key={p}>
              <div>
                <strong>{p}</strong>
                <button className="boton chiquito" aria-label={`Sacar ${p} de pendientes`} onClick={() => guardarPendientes((l) => l.filter((x) => x !== p))}>
                  ✕
                </button>
              </div>
              <div className="opciones">
                {sitios.map((s) => (
                  <a
                    key={s.id}
                    className="boton chiquito"
                    href={enlaceDeBusqueda(s, p)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setActual(p)}
                  >
                    {s.nombre}
                  </a>
                ))}
              </div>
            </div>
          ))}
          {!pendientes.length && <p className="vacio">Anotá una lista y buscá cada tema con un clic. Se tachan solos al traerlos.</p>}
        </section>
      </div>
    </Pagina>
  );
}
