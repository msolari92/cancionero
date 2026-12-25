import { useEffect, useRef, useState } from 'react';
import { avisar } from '../avisos';
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';
import {
  cambiarAjustes, limpiarDominio, pideVersionPC, SITIOS_INICIALES, soloParaVer, useAjustes, verAjustes, type Sitio,
} from '../datos/ajustes';
import { bajarRespaldo, ultimoRespaldo } from '../datos/bajarRespaldo';
import { cajonDeListas, nombreDeLista, verListas } from '../datos/listas';
import { guardarTalCual, verTodas } from '../datos/repositorio';
import {
  compararListas, compararRespaldo, leerRespaldo, resolverListas, resolverRespaldo, type AjustesGuardados, type Comparacion,
  type ComparacionDeListas, type Eleccion,
} from '../datos/respaldo';
import { useCanciones, useListas } from '../datos/useCanciones';
import { instalar, useSePuedeInstalar } from '../instalar';
import { useNube } from '../nube/cuenta';
import { ir } from '../ruta';
import { Cuenta } from './Cuenta';
import { Pagina } from './Simples';

function Elegir<T extends string>({ valor, opciones, alElegir }: { valor: T; opciones: [T, string][]; alElegir: (v: T) => void }) {
  return (
    <div className="opciones">
      {opciones.map(([v, nombre]) => (
        <button key={v} className={`boton ${v === valor ? 'activo' : ''}`} aria-pressed={v === valor} onClick={() => alElegir(v)}>
          {nombre}
        </button>
      ))}
    </div>
  );
}

export function Ajustes() {
  const a = useAjustes();
  const todas = useCanciones();
  const sePuedeInstalar = useSePuedeInstalar();
  const formato = (cambios: Partial<FormatoAcordes>) => cambiarAjustes({ formato: { ...a.formato, ...cambios } });
  const enPapelera = [...todas, ...useListas()].filter((x) => x.borrada !== null).length;

  return (
    <Pagina titulo="Ajustes">
      {sePuedeInstalar && (
        <section>
          <h2>Instalar</h2>
          <button className="boton principal" onClick={() => void instalar()}>
            Instalar Cancionero en este dispositivo
          </button>
        </section>
      )}

      <Cuenta />

      <section>
        <h2>Traer canciones</h2>
        <button className="boton" onClick={() => ir('/tanda')}>
          Cargar varias seguidas (mejor en la PC)
        </button>
      </section>

      <section>
        <h2>Acordes</h2>
        <Elegir
          valor={a.formato.cifrado}
          opciones={[['latino', 'DO RE MI'], ['americano', 'C D E']]}
          alElegir={(cifrado) => formato({ cifrado })}
        />
        <Elegir
          valor={a.formato.alteraciones}
          opciones={[['sostenidos', 'Sostenidos (#)'], ['bemoles', 'Bemoles (b)']]}
          alElegir={(alteraciones) => formato({ alteraciones })}
        />
        <p className="chico">
          Se van a ver así: <strong className="ac">{['G', 'F#m7', 'Bb', 'Bm7b5', 'C/Bb'].map((x) => convertirAcorde(x, a.formato)).join('  ')}</strong>
        </p>
      </section>

      <section>
        <h2>Pantalla</h2>
        <Elegir valor={a.tema} opciones={[['claro', 'Día'], ['oscuro', 'Noche']]} alElegir={(tema) => cambiarAjustes({ tema })} />
        <div className="numero">
          <span>Letra más chica para “Ajustar”</span>
          <button className="boton" aria-label="Más chica" disabled={a.letraMinima <= 9} onClick={() => cambiarAjustes({ letraMinima: a.letraMinima - 1 })}>
            −
          </button>
          <output>{a.letraMinima}</output>
          <button className="boton" aria-label="Más grande" disabled={a.letraMinima >= 24} onClick={() => cambiarAjustes({ letraMinima: a.letraMinima + 1 })}>
            +
          </button>
        </div>
        <p className="muestra" style={{ fontSize: a.letraMinima }}>
          Así se lee la letra más chica.
        </p>
        <p className="chico">Estribillos que se repiten iguales:</p>
        <Elegir
          valor={a.resumir ? 'si' : 'no'}
          opciones={[['no', 'Completos'], ['si', 'Resumidos']]}
          alElegir={(v) => cambiarAjustes({ resumir: v === 'si' })}
        />
      </section>

      <Sitios sitios={a.sitios} />
      <CopiaDeRespaldo />

      <section>
        <h2>Papelera</h2>
        <button className="boton" onClick={() => ir('/papelera')}>
          Ver la papelera ({enPapelera})
        </button>
      </section>
    </Pagina>
  );
}

function Sitios({ sitios }: { sitios: Sitio[] }) {
  const [nombre, setNombre] = useState('');
  const [direccion, setDireccion] = useState('');
  const guardar = (lista: Sitio[]) => cambiarAjustes({ sitios: lista });
  const mover = (i: number, d: -1 | 1) => {
    const lista = [...sitios];
    [lista[i], lista[i + d]] = [lista[i + d]!, lista[i]!];
    guardar(lista);
  };
  const deFabrica = new Set(SITIOS_INICIALES.map((s) => s.id));
  return (
    <section>
      <h2>Sitios para buscar afuera</h2>
      {sitios.map((s, i) => (
        <div className="sitio" key={s.id}>
          <label>
            <input
              type="checkbox"
              checked={s.activo}
              onChange={() => guardar(sitios.map((o) => (o.id === s.id ? { ...o, activo: !o.activo } : o)))}
            />
            <span>
              {s.nombre}
              {soloParaVer(s.id) && <small> · solo ver, no deja copiar</small>}
              {pideVersionPC(s.id) && <small> · para copiar, activá en Chrome ⋮ “Sitio para computadoras”</small>}
            </span>
          </label>
          {!deFabrica.has(s.id) && (
            <button className="boton" aria-label={`Quitar ${s.nombre}`} onClick={() => guardar(sitios.filter((o) => o.id !== s.id))}>
              ✕
            </button>
          )}
          <button className="boton" aria-label={`Subir ${s.nombre}`} disabled={i === 0} onClick={() => mover(i, -1)}>
            ↑
          </button>
          <button className="boton" aria-label={`Bajar ${s.nombre}`} disabled={i === sitios.length - 1} onClick={() => mover(i, 1)}>
            ↓
          </button>
        </div>
      ))}
      <form
        className="agregar-sitio"
        onSubmit={(e) => {
          e.preventDefault();
          const dominio = limpiarDominio(direccion);
          if (!dominio) {
            avisar('Escribí la dirección del sitio, por ejemplo: ejemplo.com');
            return;
          }
          guardar([...sitios, { id: crypto.randomUUID(), nombre: nombre.trim() || dominio, dominio, activo: true }]);
          setNombre('');
          setDireccion('');
        }}
      >
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" aria-label="Nombre del sitio" />
        <input
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          placeholder="ejemplo.com"
          aria-label="Dirección del sitio"
          inputMode="url"
          autoCapitalize="off"
        />
        <button className="boton">Agregar sitio</button>
      </form>
    </section>
  );
}

interface Hallado {
  canciones: Comparacion;
  listas: ComparacionDeListas;
  /** Los del archivo, si son distintos de los de este dispositivo. */
  ajustes: AjustesGuardados | null;
}

function compararTodo(contenido: string): Hallado {
  const r = leerRespaldo(contenido);
  const { formato, tema, sitios, resumir } = verAjustes();
  const cambian = r.ajustes && JSON.stringify(r.ajustes) !== JSON.stringify({ formato, tema, sitios, resumir });
  return {
    canciones: compararRespaldo(verTodas(), r),
    listas: compararListas(verListas(), r),
    ajustes: cambian ? r.ajustes : null,
  };
}

const nombrar = (canciones: number, listas: number): string =>
  [
    (canciones > 0 || !listas) && (canciones === 1 ? '1 canción' : `${canciones} canciones`),
    listas > 0 && (listas === 1 ? '1 lista' : `${listas} listas`),
  ].filter(Boolean).join(' y ');

function CopiaDeRespaldo() {
  const archivo = useRef<HTMLInputElement>(null);
  const [comparacion, setComparacion] = useState<Hallado | null>(null);
  const [conAjustes, setConAjustes] = useState(false);
  const [error, setError] = useState('');
  const [ultimo, setUltimo] = useState(ultimoRespaldo);
  const { sesion } = useNube();

  const leer = async (f: File) => {
    setError('');
    setConAjustes(false);
    try {
      setComparacion(compararTodo(await f.text()));
    } catch (e) {
      setComparacion(null);
      setError(e instanceof Error ? e.message : 'No pude leer ese archivo.');
    }
  };

  const aplicar = async (eleccion: Eleccion) => {
    const canciones = resolverRespaldo(comparacion!.canciones, eleccion);
    const listas = resolverListas(comparacion!.listas, eleccion);
    if (canciones.length) await guardarTalCual(canciones);
    if (listas.length) await cajonDeListas.escribir(listas);
    if (conAjustes && comparacion!.ajustes) cambiarAjustes(comparacion!.ajustes);
    setComparacion(null);
    const algo = canciones.length + listas.length;
    avisar(algo ? `Listo, recuperé ${nombrar(canciones.length, listas.length)}` : conAjustes ? 'Ajustes recuperados' : 'No hubo cambios');
  };
  const nuevas = comparacion ? comparacion.canciones.nuevas.length + comparacion.listas.nuevas.length : 0;
  const distintas = comparacion
    ? [...comparacion.canciones.distintas.map((d) => d.mia.titulo), ...comparacion.listas.distintas.map((d) => `lista ${nombreDeLista(d.mia)}`)]
    : [];

  return (
    <section>
      <h2>Respaldo</h2>
      <p className="chico">
        {sesion === 'adentro'
          ? 'Las canciones también están en tu cuenta. Igual conviene guardar un respaldo en un archivo cada tanto.'
          : 'Por ahora las canciones viven solo en este dispositivo. Guardá un respaldo cada tanto.'}{' '}
        El archivo lleva las canciones, las listas y tus ajustes.
        {ultimo > 0 && ` Último respaldo desde acá: ${new Date(ultimo).toLocaleDateString('es-AR')}.`}
      </p>
      <div className="opciones">
        <button
          className="boton"
          onClick={() => {
            bajarRespaldo();
            setUltimo(ultimoRespaldo());
          }}
        >
          Guardar respaldo
        </button>
        <button className="boton" onClick={() => archivo.current?.click()}>
          Recuperar respaldo
        </button>
      </div>
      <input
        ref={archivo}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void leer(f);
        }}
      />
      {error && <p className="alerta">{error}</p>}
      {comparacion && (
        <div className="cartel">
          <h3>Qué hay en el respaldo</h3>
          <ul>
            <li>No tenés acá: {nombrar(comparacion.canciones.nuevas.length, comparacion.listas.nuevas.length)}</li>
            <li>Iguales a las tuyas (no se tocan): {nombrar(comparacion.canciones.iguales, comparacion.listas.iguales)}</li>
            <li>Tenés, pero con cambios: {nombrar(comparacion.canciones.distintas.length, comparacion.listas.distintas.length)}</li>
          </ul>
          {comparacion.ajustes && (
            <label className="marcar">
              <input type="checkbox" checked={conAjustes} onChange={(e) => setConAjustes(e.target.checked)} />
              <span>Usar también los ajustes del respaldo: cifrado, colores y sitios. Reemplazan a los de este dispositivo.</span>
            </label>
          )}
          {distintas.length > 0 ? (
            <>
              <p>
                Distintas: {distintas.slice(0, 5).join(', ')}
                {distintas.length > 5 && '…'}
              </p>
              <button className="boton principal" onClick={() => void aplicar('las-dos')}>
                Conservar las dos versiones
              </button>
              <button className="boton" onClick={() => void aplicar('mias')}>
                Dejar las mías como están
              </button>
              <button className="boton peligro" onClick={() => void aplicar('respaldo')}>
                Reemplazar las mías por las del respaldo
              </button>
            </>
          ) : (
            <button className="boton principal" onClick={() => void aplicar('mias')}>
              {nuevas
                ? `Traer ${nombrar(comparacion.canciones.nuevas.length, comparacion.listas.nuevas.length)}`
                : conAjustes
                  ? 'Usar esos ajustes'
                  : 'Entendido'}
            </button>
          )}
          <button className="boton" onClick={() => setComparacion(null)}>
            Cancelar
          </button>
        </div>
      )}
    </section>
  );
}

/** Aplica el tema a toda la página. */
export function useTema(): void {
  const { tema } = useAjustes();
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    const fondo = getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fondo);
  }, [tema]);
}
