import { useEffect, useRef, useState } from 'react';
import { avisar } from '../avisos';
import { convertirAcorde, type FormatoAcordes } from '../acordes/formatearAcorde';
import { cambiarAjustes, limpiarDominio, pideVersionPC, SITIOS_INICIALES, soloParaVer, useAjustes, type Sitio } from '../datos/ajustes';
import { guardarTalCual, verTodas } from '../datos/repositorio';
import {
  compararRespaldo, crearRespaldo, leerRespaldo, nombreDeArchivo, resolverRespaldo, type Comparacion, type Eleccion,
} from '../datos/respaldo';
import { useCanciones } from '../datos/useCanciones';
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
  const enPapelera = todas.filter((c) => c.borrada !== null).length;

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
        <Elegir valor={a.tema} opciones={[['oscuro', 'Oscuro'], ['claro', 'Claro']]} alElegir={(tema) => cambiarAjustes({ tema })} />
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

function CopiaDeRespaldo() {
  const archivo = useRef<HTMLInputElement>(null);
  const [comparacion, setComparacion] = useState<Comparacion | null>(null);
  const [error, setError] = useState('');
  const { sesion } = useNube();

  const guardar = () => {
    const respaldo = crearRespaldo(verTodas());
    if (!respaldo.canciones.length) {
      avisar('Todavía no hay canciones para guardar');
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(respaldo, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreDeArchivo();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    avisar(`Respaldo de ${respaldo.canciones.length} canciones en Descargas`);
  };

  const leer = async (f: File) => {
    setError('');
    try {
      setComparacion(compararRespaldo(verTodas(), leerRespaldo(await f.text())));
    } catch (e) {
      setComparacion(null);
      setError(e instanceof Error ? e.message : 'No pude leer ese archivo.');
    }
  };

  const aplicar = async (eleccion: Eleccion) => {
    const lista = resolverRespaldo(comparacion!, eleccion);
    await guardarTalCual(lista);
    setComparacion(null);
    avisar(lista.length ? `Listo: ${lista.length} canciones recuperadas` : 'No hubo cambios');
  };

  return (
    <section>
      <h2>Respaldo</h2>
      <p className="chico">
        {sesion === 'adentro'
          ? 'Las canciones también están en tu cuenta. Igual conviene guardar un respaldo en un archivo cada tanto.'
          : 'Por ahora las canciones viven solo en este dispositivo. Guardá un respaldo cada tanto.'}
      </p>
      <div className="opciones">
        <button className="boton" onClick={guardar}>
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
            <li>{comparacion.nuevas.length} que no tenés acá</li>
            <li>{comparacion.iguales} iguales a las tuyas (no se tocan)</li>
            <li>{comparacion.distintas.length} que tenés, pero con cambios</li>
          </ul>
          {comparacion.distintas.length > 0 ? (
            <>
              <p>Distintas: {comparacion.distintas.slice(0, 5).map((d) => d.mia.titulo).join(', ')}{comparacion.distintas.length > 5 && '…'}</p>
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
              {comparacion.nuevas.length ? `Traer ${comparacion.nuevas.length}` : 'Entendido'}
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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'oscuro' ? '#0c0c0e' : '#ffffff');
  }, [tema]);
}
