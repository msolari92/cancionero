import { useEffect } from 'react';

/** Mantiene la pantalla encendida mientras se lee. Al volver a la app hay que pedirlo otra vez. */
export function usePantallaEncendida(): void {
  useEffect(() => {
    let permiso: WakeLockSentinel | null = null;
    let activo = true;
    const pedir = async () => {
      if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
      try {
        const nuevo = await navigator.wakeLock.request('screen');
        if (activo) permiso = nuevo;
        else await nuevo.release();
      } catch {
        // Poca batería o navegador sin soporte: la pantalla se apaga como siempre
      }
    };
    void pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => {
      activo = false;
      document.removeEventListener('visibilitychange', pedir);
      void permiso?.release().catch(() => undefined);
    };
  }, []);
}
