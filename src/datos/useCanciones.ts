import { useSyncExternalStore } from 'react';
import { cajonDeListas, obtenerLista, verListas } from './listas';
import { huboErrorAlGuardar, obtener, suscribir, verTodas } from './repositorio';
import type { Cancion, Lista } from './tipos';

/** Todas, incluidas las de la papelera. */
export const useCanciones = (): Cancion[] => useSyncExternalStore(suscribir, verTodas);
export const useCancion = (id: string): Cancion | undefined => useSyncExternalStore(suscribir, () => obtener(id));

export const useListas = (): Lista[] => useSyncExternalStore(cajonDeListas.suscribir, verListas);
export const useLista = (id: string): Lista | undefined => useSyncExternalStore(cajonDeListas.suscribir, () => obtenerLista(id));

export function useErrorAlGuardar(): boolean {
  const canciones = useSyncExternalStore(suscribir, huboErrorAlGuardar);
  const listas = useSyncExternalStore(cajonDeListas.suscribir, cajonDeListas.huboError);
  return canciones || listas;
}
