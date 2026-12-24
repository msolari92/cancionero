/** Avisos cortos que aparecen abajo y se van solos. */
import { useSyncExternalStore } from 'react';

interface Aviso {
  id: number;
  texto: string;
  accion?: { nombre: string; hacer: () => void };
}

let actual: Aviso | null = null;
let reloj: ReturnType<typeof setTimeout> | undefined;
const oyentes = new Set<() => void>();

function poner(a: Aviso | null): void {
  actual = a;
  oyentes.forEach((f) => f());
}

export function avisar(texto: string, accion?: Aviso['accion'], segundos = accion ? 6 : 3.5): void {
  clearTimeout(reloj);
  poner({ id: Date.now(), texto, accion });
  reloj = setTimeout(() => poner(null), segundos * 1000);
}

export function Avisos() {
  const aviso = useSyncExternalStore((f) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, () => actual);
  return (
    <div className="avisos" role="status" aria-live="polite">
      {aviso && (
        <div className="aviso" key={aviso.id}>
          <span>{aviso.texto}</span>
          {aviso.accion && (
            <button
              onClick={() => {
                // Primero se cierra: lo que hace el botón puede mostrar otro aviso
                poner(null);
                aviso.accion!.hacer();
              }}
            >
              {aviso.accion.nombre}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
