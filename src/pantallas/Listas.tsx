/** Listas en vivo: elegir una, armarla y ordenarla arrastrando. */
import { useMemo, useRef, useState, type PointerEvent as Puntero } from 'react';
import { avisar } from '../avisos';
import { buscar } from '../datos/buscar';
import {
  agregarTema, borrarLista, crearLista, idDeHoy, nombreDeLista, ponerTemas, renombrarLista, reordenar, restaurarLista, sacarTema, temasDe,
} from '../datos/listas';
import { verMapa } from '../datos/repositorio';
import type { Cancion, Lista } from '../datos/tipos';
import { useCanciones, useLista, useListas } from '../datos/useCanciones';
import { conPreferidas } from '../datos/versiones';
import { ir, volver } from '../ruta';
import { Pagina } from './Simples';

export const cuantosTemas = (n: number): string => (n === 1 ? '1 tema' : `${n} temas`);

export function Listas() {
  const listas = useListas();
  const todas = useCanciones();
  const [nombre, setNombre] = useState('');
  const visibles = useMemo(() => listas.filter((l) => l.borrada === null).sort((a, b) => b.creada - a.creada), [listas]);
  const cuantas = useMemo(() => new Map(visibles.map((l) => [l.id, temasDe(l, verMapa()).length])), [visibles, todas]);
  return (
    <Pagina titulo="Listas">
      <form
        className="agregar-sitio"
        onSubmit={(e) => {
          e.preventDefault();
          void crearLista(nombre).then((l) => ir(`/lista/${l.id}`));
        }}
      >
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre, por ejemplo: Peña" aria-label="Nombre de la lista nueva" />
        <button className="boton principal">Crear lista</button>
      </form>
      {visibles.map((l) => (
        <button className="fila" key={l.id} onClick={() => ir(`/lista/${l.id}`)}>
          <span className="fila-texto">
            <strong>{nombreDeLista(l)}</strong>
            <span>{cuantosTemas(cuantas.get(l.id)!)}</span>
          </span>
          {l.id === idDeHoy() && l.nombre && <span className="etiqueta">hoy</span>}
        </button>
      ))}
      <p className="vacio">
        La lista de hoy se arma sola: abrí una canción, tocá la pantalla y después “+ Hoy”.
      </p>
    </Pagina>
  );
}

export function UnaLista({ id }: { id: string }) {
  const lista = useLista(id);
  if (!lista || lista.borrada !== null) {
    return (
      <Pagina titulo="Lista">
        <p className="vacio">{lista ? 'Esta lista está en la papelera.' : 'No encontré esta lista en este dispositivo.'}</p>
        <button className="boton" onClick={() => ir(lista ? '/papelera' : '/listas', true)}>
          {lista ? 'Ir a la papelera' : 'Ver mis listas'}
        </button>
      </Pagina>
    );
  }
  return <Abierta lista={lista} />;
}

function Abierta({ lista }: { lista: Lista }) {
  const todas = useCanciones();
  const temas = useMemo(() => temasDe(lista, verMapa()), [lista, todas]);
  const nombre = nombreDeLista(lista);

  const cambiarNombre = () => {
    const nuevo = prompt('Nombre de la lista', lista.nombre || (nombre === 'Hoy' ? '' : nombre));
    if (nuevo !== null && (nuevo.trim() || lista.dia)) void renombrarLista(lista.id, nuevo);
  };

  return (
    <Pagina
      titulo={nombre}
      accion={
        <button className="boton" onClick={cambiarNombre}>
          Cambiar nombre
        </button>
      }
    >
      {temas.length > 0 && (
        <button className="boton principal gigante" onClick={() => ir(`/c/${temas[0]!.id}/${lista.id}`)}>
          ▶ Tocar la lista
          <small>{cuantosTemas(temas.length)}, desde “{temas[0]!.titulo}”</small>
        </button>
      )}
      <AgregarTemas lista={lista} todas={todas} />
      {temas.length > 0 ? (
        <Orden lista={lista} temas={temas} />
      ) : (
        <p className="vacio">Todavía no tiene temas. Buscalos acá arriba y tocalos para sumarlos.</p>
      )}
      <button
        className="boton peligro"
        onClick={() => {
          void borrarLista(lista.id);
          volver();
          avisar(`“${nombre}” fue a la papelera. Las canciones siguen guardadas`, {
            nombre: 'Deshacer',
            hacer: () => void restaurarLista(lista.id),
          });
        }}
      >
        Borrar la lista
      </button>
    </Pagina>
  );
}

function AgregarTemas({ lista, todas }: { lista: Lista; todas: Cancion[] }) {
  const [texto, setTexto] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const hallados = useMemo(() => conPreferidas(buscar(todas, texto), todas).slice(0, 8), [todas, texto]);
  return (
    <section>
      <input
        ref={campo}
        className="agregar-tema"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Agregar: tema, artista o letra"
        aria-label="Buscar un tema para agregar a la lista"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
      />
      {hallados.map((c) => {
        const esta = lista.temas.includes(c.id);
        return (
          <button
            className="fila"
            key={c.id}
            disabled={esta}
            onClick={() => {
              void agregarTema(lista.id, c.id);
              // Lo buscado queda marcado: se puede sumar otro del mismo artista o escribir encima
              campo.current?.select();
              avisar(`Agregada: ${c.titulo}`);
            }}
          >
            <span className="fila-texto">
              <strong>{c.titulo}</strong>
              <span>{c.artista || 'Artista sin anotar'}</span>
            </span>
            <span className="etiqueta">{esta ? 'ya está' : '+ agregar'}</span>
          </button>
        );
      })}
      {texto.trim() && !hallados.length && <p className="vacio">No la tenés guardada.</p>}
    </section>
  );
}

/** Los temas en orden. Se arrastran del ☰; en la computadora, también con las flechas ↑ ↓ del teclado. */
function Orden({ lista, temas }: { lista: Lista; temas: Cancion[] }) {
  const ids = temas.map((c) => c.id);
  const [arrastre, setArrastre] = useState<{ id: string; orden: string[] } | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const orden = arrastre?.orden ?? ids;

  const guardar = (nuevo: string[]) => {
    if (nuevo.join() !== ids.join()) void ponerTemas(lista.id, reordenar(lista.temas, nuevo));
  };

  const empezar = (e: Puntero, id: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Las filas no se mueven en la página hasta soltar: solo cambia el lugar donde se dibujan
    let actual = ids;
    let y = e.clientY;
    let cuadro = 0;
    setArrastre({ id, orden: actual });

    const ubicar = () => {
      const filas = [...caja.current!.children] as HTMLElement[];
      const medios = new Map(filas.map((f) => {
        const r = f.getBoundingClientRect();
        return [f.dataset.tema!, r.top + r.height / 2] as const;
      }));
      const otros = actual.filter((x) => x !== id);
      const lugar = otros.filter((x) => medios.get(x)! < y).length;
      const nuevo = [...otros.slice(0, lugar), id, ...otros.slice(lugar)];
      if (nuevo.join() === actual.join()) return;
      actual = nuevo;
      setArrastre({ id, orden: actual });
    };
    // Cerca del borde de la pantalla, la lista se desplaza sola
    const paso = () => {
      const borde = 90;
      const cuanto = y < borde ? y - borde : y > innerHeight - borde ? y - (innerHeight - borde) : 0;
      if (cuanto) {
        scrollBy(0, cuanto / 6);
        ubicar();
      }
      cuadro = requestAnimationFrame(paso);
    };
    const mover = (m: PointerEvent) => {
      y = m.clientY;
      ubicar();
    };
    const fin = new AbortController();
    const terminar = (vale: boolean) => {
      fin.abort();
      cancelAnimationFrame(cuadro);
      setArrastre(null);
      if (vale) guardar(actual);
    };
    addEventListener('pointermove', mover, { signal: fin.signal });
    addEventListener('pointerup', () => terminar(true), { signal: fin.signal });
    addEventListener('pointercancel', () => terminar(false), { signal: fin.signal });
    cuadro = requestAnimationFrame(paso);
  };

  const conTeclado = (tecla: string, id: string): boolean => {
    const paso = tecla === 'ArrowUp' ? -1 : tecla === 'ArrowDown' ? 1 : 0;
    const i = ids.indexOf(id);
    if (!paso || !ids[i + paso]) return false;
    const nuevo = ids.filter((x) => x !== id);
    nuevo.splice(i + paso, 0, id);
    guardar(nuevo);
    return true;
  };

  return (
    <div className="orden" ref={caja}>
      {temas.map((c) => {
        const lugar = orden.indexOf(c.id);
        return (
          <div className={`fila quieta ${arrastre?.id === c.id ? 'arrastrando' : ''}`} key={c.id} data-tema={c.id} style={{ order: lugar }}>
            <button
              className="agarre"
              aria-label={`Mover ${c.titulo}. Con el teclado, flechas arriba y abajo`}
              onPointerDown={(e) => empezar(e, c.id)}
              onKeyDown={(e) => {
                if (conTeclado(e.key, c.id)) e.preventDefault();
              }}
            >
              ☰
            </button>
            <button className="fila-abrir" onClick={() => ir(`/c/${c.id}/${lista.id}`)}>
              <span className="fila-texto">
                <strong>
                  {lugar + 1}. {c.titulo}
                </strong>
                <span>{c.artista || 'Artista sin anotar'}</span>
              </span>
            </button>
            <button
              className="boton chiquito"
              aria-label={`Sacar ${c.titulo} de la lista`}
              onClick={() => {
                const antes = lista.temas;
                void sacarTema(lista.id, c.id);
                avisar(`Sacada de la lista: ${c.titulo}`, { nombre: 'Deshacer', hacer: () => void ponerTemas(lista.id, antes) });
              }}
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}
