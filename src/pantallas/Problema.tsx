import { ir } from '../ruta';
import { abrirGuardada, type Problema } from './tocar';

/** Explica qué pasó cuando lo pegado o compartido no se pudo abrir directo. */
export function CartelProblema({ problema, alCerrar }: { problema: Problema; alCerrar: () => void }) {
  return (
    <div className="cartel" role="alertdialog" aria-label="No se pudo abrir la canción">
      {problema.tipo === 'vacio' && (
        <>
          <h2>No hay nada copiado</h2>
          <p>Entrá a la página de la canción, mantené apretado sobre el título, tocá “Seleccionar todo” y después “Copiar”.</p>
          <p className="chico">Si el sitio no te deja, probá con Cifra Club o Ultimate Guitar.</p>
        </>
      )}
      {problema.tipo === 'enlace' && (
        <>
          <h2>Copiaste el enlace, no la canción</h2>
          <p>Abrí la página, mantené apretado sobre el título, tocá “Seleccionar todo” y después “Copiar” o “Compartir → Cancionero”.</p>
          <p className="chico">{problema.enlace}</p>
          <a className="boton principal" href={problema.enlace} target="_blank" rel="noopener noreferrer" onClick={alCerrar}>
            Abrir esa página
          </a>
        </>
      )}
      {problema.tipo === 'dudosa' && (
        <>
          <h2>Esto no parece una canción</h2>
          <p className="chico">“{problema.muestra}”</p>
          <button className="boton" onClick={async () => abrirGuardada(await problema.guardarIgual(), true)}>
            Guardar igual
          </button>
        </>
      )}
      {problema.tipo !== 'enlace' && (
        <button className="boton" onClick={() => ir('/pegar')}>
          Pegar a mano
        </button>
      )}
      <button className="boton" onClick={alCerrar}>
        Cerrar
      </button>
    </div>
  );
}
