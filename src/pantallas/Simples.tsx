/** Pantallas chicas: pegar a mano, recibir lo compartido, ver todas y la papelera. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { avisar } from '../avisos';
import { sacarDeBandeja } from '../datos/db';
import { arreglarNombres, nombresParaArreglar, volverAlNombreAnterior } from '../datos/nombres';
import { borrarListasParaSiempre, nombreDeLista, restaurarLista } from '../datos/listas';
import { borrarParaSiempre, restaurar } from '../datos/repositorio';
import { useCanciones, useListas } from '../datos/useCanciones';
import { conPreferidas } from '../datos/versiones';
import { ir, volver } from '../ruta';
import { Fila } from './Fila';
import { CartelProblema } from './Problema';
import { tocarTexto, type Problema } from './tocar';

export function Pagina({ titulo, children, accion }: { titulo: string; children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="pagina">
      <header className="cabecera">
        <button className="boton" onClick={volver}>
          ‹ Volver
        </button>
        <h1>{titulo}</h1>
        {accion}
      </header>
      <main>{children}</main>
    </div>
  );
}

export function PegarAMano() {
  const [texto, setTexto] = useState('');
  const [problema, setProblema] = useState<Problema | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => campo.current?.focus(), []);
  const tocar = async (t: string) => setProblema(await tocarTexto(t, undefined, true));
  return (
    <Pagina titulo="Pegar a mano">
      {problema && <CartelProblema problema={problema} alCerrar={() => setProblema(null)} />}
      <textarea
        ref={campo}
        className="pegar"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onPaste={(e) => {
          const pegado = e.clipboardData.getData('text/plain');
          if (texto || !pegado) return;
          e.preventDefault();
          setTexto(pegado);
          void tocar(pegado);
        }}
        placeholder="Mantené apretado acá y tocá “Pegar”. La canción se abre sola."
        aria-label="Texto de la canción"
        autoCapitalize="off"
        spellCheck={false}
      />
      <button className="boton principal gigante" disabled={!texto.trim()} onClick={() => void tocar(texto)}>
        Tocar
      </button>
    </Pagina>
  );
}

/** Llega acá desde Compartir de Android. */
export function Compartido() {
  const [problema, setProblema] = useState<Problema | null>(null);
  const empezado = useRef(false);
  useEffect(() => {
    if (empezado.current) return;
    empezado.current = true;
    void sacarDeBandeja().then(async (r) => {
      if (!r) {
        ir('/', true);
        return;
      }
      const texto = r.texto || r.url;
      setProblema(await tocarTexto(texto, { tituloPagina: r.titulo, enlace: r.url }, true));
    });
  }, []);
  return problema ? (
    <main className="pagina centrada">
      <CartelProblema problema={problema} alCerrar={() => ir('/', true)} />
    </main>
  ) : (
    <main className="pagina centrada">Abriendo la canción…</main>
  );
}

const ORDENES = {
  titulo: 'Por título',
  artista: 'Por artista',
  nuevas: 'Las más nuevas',
  revisar: 'Para revisar',
} as const;

/** Aparece solo si hay algo para arreglar, y muestra cómo va a quedar antes de tocar nada. */
function NombresMezclados() {
  const todas = useCanciones();
  const arreglos = useMemo(() => nombresParaArreglar(todas), [todas]);
  if (!arreglos.length) return null;
  return (
    <section className="cartel">
      <p>{arreglos.length === 1 ? 'A esta canción le puedo corregir el nombre:' : `A estas ${arreglos.length} canciones les puedo corregir el nombre:`}</p>
      <ul className="nombres">
        {arreglos.map(({ cancion, nuevo }) => (
          <li key={cancion.id}>
            <span>{cancion.titulo}</span>
            <strong>{nuevo.titulo}</strong> · {nuevo.artista}
            {nuevo.revisar.includes('titulo') && <em> (revisá el título)</em>}
          </li>
        ))}
      </ul>
      <button
        className="boton principal"
        onClick={() => {
          void arreglarNombres(arreglos);
          avisar(arreglos.length === 1 ? 'Nombre corregido' : `${arreglos.length} nombres corregidos`, {
            nombre: 'Deshacer',
            hacer: () => void volverAlNombreAnterior(arreglos),
          }, 10);
        }}
      >
        Corregir {arreglos.length === 1 ? 'el nombre' : 'los nombres'}
      </button>
    </section>
  );
}

export function Todas() {
  const todas = useCanciones();
  const [orden, setOrden] = useState<keyof typeof ORDENES>('titulo');
  const lista = useMemo(() => {
    const vivas =
      orden === 'revisar'
        ? todas.filter((c) => c.borrada === null && c.revisar.length > 0)
        : conPreferidas(todas.filter((c) => c.borrada === null), todas);
    const por = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });
    return vivas.sort((a, b) => {
      if (orden === 'nuevas') return b.creada - a.creada;
      if (orden === 'artista') return por(a.artista || 'zzz', b.artista || 'zzz') || por(a.titulo, b.titulo);
      return por(a.titulo, b.titulo);
    });
  }, [todas, orden]);
  return (
    <Pagina titulo={`Mis canciones (${lista.length})`}>
      <div className="opciones">
        {(Object.keys(ORDENES) as (keyof typeof ORDENES)[]).map((o) => (
          <button key={o} className={`boton ${o === orden ? 'activo' : ''}`} aria-pressed={o === orden} onClick={() => setOrden(o)}>
            {ORDENES[o]}
          </button>
        ))}
      </div>
      <NombresMezclados />
      {lista.map((c) => (
        <Fila key={c.id} cancion={c} todas={todas} conTacho />
      ))}
      {!lista.length && <p className="vacio">{orden === 'revisar' ? 'No queda nada para revisar.' : 'Todavía no hay canciones.'}</p>}
    </Pagina>
  );
}

export function Papelera() {
  const borradas = useCanciones()
    .filter((c) => c.borrada !== null)
    .sort((a, b) => b.borrada! - a.borrada!);
  const listas = useListas().filter((l) => l.borrada !== null);
  const total = borradas.length + listas.length;
  return (
    <Pagina titulo="Papelera">
      {!total && <p className="vacio">La papelera está vacía.</p>}
      {borradas.map((c) => (
        <div className="fila quieta" key={c.id}>
          <span className="fila-texto">
            <strong>{c.titulo}</strong>
            <span>{c.artista}</span>
          </span>
          <button
            className="boton"
            onClick={() => {
              void restaurar(c.id);
              avisar(`Recuperada: ${c.titulo}`);
            }}
          >
            Recuperar
          </button>
        </div>
      ))}
      {listas.map((l) => (
        <div className="fila quieta" key={l.id}>
          <span className="fila-texto">
            <strong>{nombreDeLista(l)}</strong>
            <span>Lista</span>
          </span>
          <button
            className="boton"
            onClick={() => {
              void restaurarLista(l.id);
              avisar(`Recuperada: ${nombreDeLista(l)}`);
            }}
          >
            Recuperar
          </button>
        </div>
      ))}
      {total > 0 && (
        <button
          className="boton peligro"
          onClick={() => {
            const que = [
              borradas.length && (borradas.length === 1 ? '1 canción' : `${borradas.length} canciones`),
              listas.length && (listas.length === 1 ? '1 lista' : `${listas.length} listas`),
            ];
            if (confirm(`¿Borrar para siempre ${que.filter(Boolean).join(' y ')}? No se puede deshacer.`)) {
              if (borradas.length) void borrarParaSiempre(borradas.map((c) => c.id));
              if (listas.length) void borrarListasParaSiempre(listas.map((l) => l.id));
            }
          }}
        >
          Vaciar la papelera
        </button>
      )}
    </Pagina>
  );
}
