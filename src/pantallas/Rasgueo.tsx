/** Anotar el rasgueo con botones, sin tener que buscar las flechas en el teclado. */
import { useRef } from 'react';

const GOLPES: [signo: string, dibujo: string, nombre: string][] = [
  ['↓', '↓', 'Hacia abajo'],
  ['↑', '↑', 'Hacia arriba'],
  ['✕', '✕', 'Golpe apagado'],
  [' ', 'espacio', 'Espacio'],
  [' | ', '|', 'Separar compases'],
];

export function Rasgueo({ valor, alCambiar }: { valor: string; alCambiar: (v: string) => void }) {
  const campo = useRef<HTMLInputElement>(null);
  /** Donde está el cursor, o al final si nunca se tocó el renglón. */
  const poner = (signo: string) => {
    const c = campo.current;
    const activo = c && document.activeElement === c;
    const desde = activo ? (c.selectionStart ?? valor.length) : valor.length;
    const hasta = activo ? (c.selectionEnd ?? desde) : desde;
    alCambiar(valor.slice(0, desde) + signo + valor.slice(hasta));
    if (activo) requestAnimationFrame(() => c.setSelectionRange(desde + signo.length, desde + signo.length));
  };
  return (
    <div className="campo-rasgueo">
      <label>
        Rasgueo
        <input
          ref={campo}
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          placeholder="↓ ↓↑ ↑↓↑"
          maxLength={200}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <div className="golpes">
        {GOLPES.map(([signo, dibujo, nombre]) => (
          // Sin sacar el foco del renglón: así se agrega donde está el cursor
          <button key={nombre} type="button" className="boton" aria-label={nombre} onMouseDown={(e) => e.preventDefault()} onClick={() => poner(signo)}>
            {dibujo}
          </button>
        ))}
        <button
          type="button"
          className="boton"
          aria-label="Borrar lo último"
          disabled={!valor}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => alCambiar(valor.endsWith(' | ') ? valor.slice(0, -3) : [...valor].slice(0, -1).join(''))}
        >
          ⌫
        </button>
      </div>
    </div>
  );
}
