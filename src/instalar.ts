/** Guarda la invitación de Chrome para instalar la app y la ofrece desde Ajustes. */
import { useSyncExternalStore } from 'react';

interface Invitacion extends Event {
  prompt: () => Promise<void>;
}

let invitacion: Invitacion | null = null;
const oyentes = new Set<() => void>();
const poner = (i: Invitacion | null) => {
  invitacion = i;
  oyentes.forEach((f) => f());
};

export function escucharInstalacion(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    poner(e as Invitacion);
  });
  window.addEventListener('appinstalled', () => poner(null));
}

export function useSePuedeInstalar(): boolean {
  return useSyncExternalStore((f) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, () => invitacion !== null);
}

export async function instalar(): Promise<void> {
  await invitacion?.prompt();
  poner(null);
}
