/** Direcciones con "#", que GitHub Pages no tiene que conocer: #/, #/c/ID, #/c/ID/LISTA, #/editar/ID... */
import { useSyncExternalStore } from 'react';

const oyentes = new Set<() => void>();
const leer = () => window.location.hash.replace(/^#/, '') || '/';

/** Cuántas pantallas de la app hay antes de esta en el botón Atrás. */
const anteriores = (): number => (window.history.state as { n?: number } | null)?.n ?? 0;

export function useRuta(): string {
  return useSyncExternalStore((f) => {
    oyentes.add(f);
    window.addEventListener('popstate', f);
    window.addEventListener('hashchange', f);
    return () => {
      oyentes.delete(f);
      window.removeEventListener('popstate', f);
      window.removeEventListener('hashchange', f);
    };
  }, leer);
}

/** Con `reemplazar`, la pantalla actual no queda en el historial del botón Atrás. */
export function ir(ruta: string, reemplazar = false): void {
  if (reemplazar) window.history.replaceState({ n: anteriores() }, '', `#${ruta}`);
  else window.history.pushState({ n: anteriores() + 1 }, '', `#${ruta}`);
  oyentes.forEach((f) => f());
}

/** Vuelve a la pantalla anterior de la app; si se entró directo (por Compartir), va al inicio. */
export function volver(): void {
  if (anteriores() > 0) window.history.back();
  else ir('/', true);
}
