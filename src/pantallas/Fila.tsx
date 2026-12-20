import type { Cancion } from '../datos/tipos';
import { ir } from '../ruta';

/** "versión 2" cuando hay más de una del mismo tema. */
export function numeroDeVersion(c: Cancion, todas: Cancion[]): number {
  const grupo = todas.filter((o) => o.grupoVersion === c.grupoVersion && o.borrada === null);
  if (grupo.length < 2) return 0;
  return grupo.sort((a, b) => a.creada - b.creada).findIndex((o) => o.id === c.id) + 1;
}

export function Fila({ cancion, todas }: { cancion: Cancion; todas: Cancion[] }) {
  const version = numeroDeVersion(cancion, todas);
  return (
    <button className="fila" onClick={() => ir(`/c/${cancion.id}`)}>
      <span className="fila-texto">
        <strong>{cancion.titulo}</strong>
        <span>
          {cancion.artista || 'Artista sin anotar'}
          {version > 0 && ` · versión ${version}`}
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
