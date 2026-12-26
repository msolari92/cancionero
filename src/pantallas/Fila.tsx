import type { Cancion } from '../datos/tipos';
import { preferidaDe, versionesDe } from '../datos/versiones';
import { ir } from '../ruta';
import { mandarALaPapelera, Tacho } from './Tacho';

/** "2 versiones" si ya se eligió la preferida; si no, cuál es cada una. */
function nombrarVersion(c: Cancion, todas: Cancion[]): string {
  const versiones = versionesDe(c, todas);
  if (versiones.length < 2) return '';
  if (preferidaDe(c, todas)?.id === c.id) return ` · ${versiones.length} versiones`;
  return ` · versión ${versiones.findIndex((o) => o.id === c.id) + 1}`;
}

/** Con `conTacho`, se puede borrar desde ahí. En el inicio no está: ahí se toca apurado. */
export function Fila({ cancion, todas, conTacho = false }: { cancion: Cancion; todas: Cancion[]; conTacho?: boolean }) {
  const abrir = () => ir(`/c/${cancion.id}`);
  const contenido = (
    <>
      <span className="fila-texto">
        <strong>{cancion.titulo}</strong>
        <span>
          {cancion.artista || 'Artista sin anotar'}
          {nombrarVersion(cancion, todas)}
        </span>
      </span>
      {cancion.favorita && (
        <span className="estrella-chica" aria-label="Favorita">
          ★
        </span>
      )}
      {cancion.revisar.length > 0 && <span className="etiqueta">revisar</span>}
    </>
  );
  if (!conTacho) {
    return (
      <button className="fila" onClick={abrir}>
        {contenido}
      </button>
    );
  }
  return (
    <div className="fila quieta con-tacho">
      <button className="fila-abrir" onClick={abrir}>
        {contenido}
      </button>
      <button className="tacho" aria-label={`Borrar ${cancion.titulo}`} onClick={() => mandarALaPapelera(cancion)}>
        <Tacho />
      </button>
    </div>
  );
}
