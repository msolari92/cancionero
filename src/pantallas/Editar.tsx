/** Corregir una canción: datos, letra con acordes y lo que se descartó al importarla. */
import { useMemo, useState } from 'react';
import { avisar } from '../avisos';
import { convertirAcorde } from '../acordes/formatearAcorde';
import { convertirCuerpo, escribirCuerpo, leerCuerpo } from '../cancion/cuerpo';
import { proponerAcordes } from '../cancion/proponer';
import { useAjustes } from '../datos/ajustes';
import { borrar, cambiar, restaurar } from '../datos/repositorio';
import type { Cancion } from '../datos/tipos';
import { useCancion } from '../datos/useCanciones';
import { importar, leerEditado, type Descartado } from '../importar/importar';
import { ir, volver } from '../ruta';
import { Rasgueo } from './Rasgueo';
import { Pagina } from './Simples';

const MOTIVOS: Record<Cancion['revisar'][number], string> = {
  titulo: 'el título',
  artista: 'el artista',
  acordes: 'algunos acordes',
  'sin-acordes': 'que no encontré acordes',
};

/** "ejemplo.com/tema" pasa a "https://ejemplo.com/tema"; lo que no es un enlace se descarta. */
function ponerHttps(escrito: string): string {
  const t = escrito.trim();
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? `https://${t}` : '';
}

export function Editar({ id }: { id: string }) {
  const cancion = useCancion(id);
  if (!cancion) {
    return (
      <Pagina titulo="Editar">
        <p className="vacio">No encontré esta canción en este dispositivo.</p>
      </Pagina>
    );
  }
  return <Formulario key={id} cancion={cancion} />;
}

function Formulario({ cancion }: { cancion: Cancion }) {
  const { formato } = useAjustes();
  const [f, setF] = useState(() => ({
    titulo: cancion.titulo,
    artista: cancion.artista,
    tono: cancion.tono ? convertirAcorde(cancion.tono, formato) : '',
    cejilla: cancion.cejilla,
    enlace: cancion.enlace,
    notas: cancion.notas,
    rasgueo: cancion.rasgueo,
    cuerpo: convertirCuerpo(cancion.cuerpo, formato),
    descartado: cancion.descartado,
  }));
  const poner = (cambios: Partial<typeof f>) => setF((v) => ({ ...v, ...cambios }));

  const conPropuestos = useMemo(() => proponerAcordes(leerCuerpo(f.cuerpo)), [f.cuerpo]);

  const guardar = async () => {
    await cambiar(cancion.id, {
      ...f,
      titulo: f.titulo.trim() || 'Canción sin título',
      artista: f.artista.trim(),
      tono: f.tono.trim(),
      enlace: ponerHttps(f.enlace),
      rasgueo: f.rasgueo.trim(),
      cuerpo: leerEditado(f.cuerpo),
      revisar: [],
    });
    avisar('Cambios guardados');
    volver();
  };

  const recuperar = (trozo: Descartado, parrafo: string) => {
    const sumado = leerEditado(parrafo);
    poner({
      cuerpo: trozo.donde === 'antes' ? `${sumado}\n\n${f.cuerpo}` : `${f.cuerpo}\n\n${sumado}`,
      descartado: f.descartado.flatMap((d) => {
        if (d !== trozo) return [d];
        const resto = d.texto.split(/\n\s*\n/).filter((p) => p !== parrafo).join('\n\n');
        return resto.trim() ? [{ ...d, texto: resto }] : [];
      }),
    });
    avisar(trozo.donde === 'antes' ? 'Sumado al principio' : 'Sumado al final');
  };

  const rehacer = () => {
    if (!confirm('¿Volver a armar la canción desde el texto que pegaste? Se reemplaza la letra de abajo. Podés salir sin guardar para deshacer.')) return;
    const r = importar(cancion.textoOriginal, { busqueda: f.titulo });
    if (r.tipo === 'cancion') poner({ cuerpo: convertirCuerpo(r.cancion.cuerpo, formato), descartado: r.cancion.descartado });
  };

  return (
    <Pagina
      titulo="Editar"
      accion={
        <button className="boton principal" onClick={() => void guardar()}>
          Guardar
        </button>
      }
    >
      <form className="formulario" onSubmit={(e) => e.preventDefault()}>
        {cancion.revisar.length > 0 && (
          <p className="alerta suave">
            Revisá {cancion.revisar.map((r) => MOTIVOS[r]).join(' y ')}. Al guardar se quita la marca.
          </p>
        )}
        <label>
          Título
          <input value={f.titulo} onChange={(e) => poner({ titulo: e.target.value })} />
        </label>
        <label>
          Artista
          <input value={f.artista} onChange={(e) => poner({ artista: e.target.value })} autoCapitalize="words" />
        </label>
        <div className="dos">
          <label>
            Tono
            <input value={f.tono} onChange={(e) => poner({ tono: e.target.value })} placeholder="Lam" autoCapitalize="off" />
          </label>
          <label>
            Cejilla
            <select value={f.cejilla} onChange={(e) => poner({ cejilla: Number(e.target.value) })}>
              {Array.from({ length: 13 }, (_, n) => (
                <option key={n} value={n}>
                  {n ? `Traste ${n}` : 'Sin cejilla'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Rasgueo valor={f.rasgueo} alCambiar={(rasgueo) => poner({ rasgueo })} />
        <label>
          Letra y acordes
          <small>
            Cada acorde va entre corchetes, justo antes de la sílaba: <code>[Lam]Luna de car[FA]tón</code>. Las partes, entre llaves:{' '}
            <code>{'{Estribillo}'}</code>. Los comentarios, que se ven en gris y sin acordes, empiezan con <code>&gt;</code>.
          </small>
          <textarea
            className="cuerpo"
            value={f.cuerpo}
            onChange={(e) => poner({ cuerpo: e.target.value })}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          className="boton"
          onClick={() => {
            if (f.cuerpo !== convertirCuerpo(cancion.cuerpo, formato) && !confirm('Cambiaste la letra y no la guardaste. ¿Salir igual a corregir acordes?')) return;
            ir(`/acordes/${cancion.id}`, true);
          }}
        >
          Corregir acordes tocando la letra
        </button>
        {conPropuestos && (
          <div className="propuesta">
            <p className="chico">Hay partes sin acordes. Puedo sumarles los propuestos para que los corrijas y queden guardados.</p>
            <button
              type="button"
              className="boton"
              onClick={() => {
                poner({ cuerpo: escribirCuerpo(conPropuestos) });
                avisar('Acordes sumados a la letra', { nombre: 'Deshacer', hacer: () => poner({ cuerpo: f.cuerpo }) });
              }}
            >
              Sumar los acordes propuestos
            </button>
          </div>
        )}
        <label>
          Notas
          <textarea value={f.notas} onChange={(e) => poner({ notas: e.target.value })} rows={3} />
        </label>
        <label>
          Enlace de origen
          <input type="url" value={f.enlace} onChange={(e) => poner({ enlace: e.target.value })} placeholder="https://" />
        </label>
        {cancion.enlace && (
          <a className="boton" href={cancion.enlace} target="_blank" rel="noopener noreferrer">
            Abrir el enlace
          </a>
        )}

        {f.descartado.length > 0 && (
          <details>
            <summary>Lo que dejé afuera al importarla</summary>
            {f.descartado.map((d, i) =>
              d.texto.split(/\n\s*\n/).map((p, j) => (
                <div className="descartado" key={`${i}-${j}`}>
                  <pre>{p}</pre>
                  <button type="button" className="boton chiquito" onClick={() => recuperar(d, p)}>
                    Sumar a la canción
                  </button>
                </div>
              )),
            )}
          </details>
        )}
        {cancion.textoOriginal && (
          <details>
            <summary>Texto original que pegaste</summary>
            <button type="button" className="boton chiquito" onClick={rehacer}>
              Volver a armar la canción desde acá
            </button>
            <pre className="original">{cancion.textoOriginal}</pre>
          </details>
        )}

        <button
          type="button"
          className="boton peligro"
          onClick={() => {
            void borrar(cancion.id);
            ir('/', true);
            avisar(`“${cancion.titulo}” fue a la papelera`, { nombre: 'Deshacer', hacer: () => void restaurar(cancion.id) });
          }}
        >
          Mandar a la papelera
        </button>
      </form>
    </Pagina>
  );
}
