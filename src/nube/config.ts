/**
 * Datos públicos del proyecto de Firebase. No son una contraseña: solo dicen a qué proyecto conectarse.
 * Lo que protege las canciones son las reglas de firestore.rules.
 * Null: la app funciona igual, sin ingreso ni sincronización.
 */
export interface ConfigNube {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

const REAL: ConfigNube | null = {
  apiKey: 'AIzaSyAfzDoER8ZMz1h-OWm8WQctlNP3KPFWISA',
  authDomain: 'cancionero-37f84.firebaseapp.com',
  projectId: 'cancionero-37f84',
  appId: '1:973472532307:web:353c99060870da3f5343a6',
};

/** Solo para probar en la PC, contra el simulador de Firebase. */
export const EMULADOR: boolean = import.meta.env?.VITE_EMULADOR === 'si';

export const CONFIG: ConfigNube | null = EMULADOR
  ? { apiKey: 'de-prueba', authDomain: 'localhost', projectId: 'demo-cancionero', appId: 'de-prueba' }
  : REAL;
