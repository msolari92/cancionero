import { useSyncExternalStore } from 'react';
import { huboErrorAlGuardar, obtener, suscribir, verTodas } from './repositorio';
import type { Cancion } from './tipos';

/** Todas, incluidas las de la papelera. */
export const useCanciones = (): Cancion[] => useSyncExternalStore(suscribir, verTodas);
export const useCancion = (id: string): Cancion | undefined => useSyncExternalStore(suscribir, () => obtener(id));
export const useErrorAlGuardar = (): boolean => useSyncExternalStore(suscribir, huboErrorAlGuardar);
