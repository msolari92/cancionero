/** Todo lo que usa Firebase. Se baja aparte, después de que la app ya abrió. Sin analíticas. */
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, GoogleAuthProvider, indexedDBLocalPersistence,
  initializeAuth, onAuthStateChanged, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache } from 'firebase/firestore';
import { CONFIG, EMULADOR } from './config';
import { nubeDeCanciones, nubeDeListas } from './nubeFirestore';

const app = initializeApp(CONFIG!);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'es-419';
// Las canciones ya se guardan en el dispositivo: no hace falta otra copia
const db = initializeFirestore(app, { localCache: memoryLocalCache() });
if (EMULADOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const alCambiarSesion = (f: (u: User | null) => void): (() => void) => onAuthStateChanged(auth, f);
export const nubesDe = (uid: string) => ({ canciones: nubeDeCanciones(db, uid), listas: nubeDeListas(db, uid) });

export async function entrar(): Promise<void> {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, google, browserPopupRedirectResolver);
}
export const salir = (): Promise<void> => signOut(auth);
