import { avisar } from '../avisos';
import { borrar, restaurar, verTodas } from '../datos/repositorio';
import type { Cancion } from '../datos/tipos';
import { versionesDe } from '../datos/versiones';

/** Sin preguntar antes: se puede deshacer ahí mismo y, si no, queda en la papelera. */
export function mandarALaPapelera(c: Cancion): void {
  // Las otras versiones siguen en la lista con el mismo nombre: sin decirlo, parecería que no se borró
  const quedan = versionesDe(c, verTodas()).filter((v) => v.id !== c.id).length;
  void borrar(c.id);
  avisar(quedan ? `Una versión de “${c.titulo}” fue a la papelera. ${quedan === 1 ? 'Queda otra' : `Quedan ${quedan}`}` : `“${c.titulo}” fue a la papelera`, { nombre: 'Deshacer', hacer: () => void restaurar(c.id) }, 8);
}

export function Tacho() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9.5 7V4.5h5V7M6.3 7l.9 12.5h9.6l.9-12.5M10.2 11v5M13.8 11v5" />
    </svg>
  );
}
