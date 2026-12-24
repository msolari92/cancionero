import type { Cancion } from '../datos/tipos';
import { preferidaDe, versionesDe } from '../datos/versiones';
import { ir } from '../ruta';

/** "2 versiones" si ya se eligió la preferida; si no, cuál es cada una. */
function nombrarVersion(c: Cancion, todas: Cancion[]): string {
  const versiones = versionesDe(c, todas);
  if (versiones.length < 2) return '';
  if (preferidaDe(c, todas)?.id === c.id) return ` · ${versiones.length} versiones`;
  return ` · versión ${versiones.findIndex((o) => o.id === c.id) + 1}`;
}

export function Fila({ cancion, todas }: { cancion: Cancion; todas: Cancion[] }) {
  return (
    <button className="fila" onClick={() => ir(`/c/${cancion.id}`)}>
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
    </button>
  );
}
