/** Las reglas de seguridad de verdad, contra el simulador de Firebase. */
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, setLogLevel, Timestamp, updateDoc, type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearNube } from '../../src/nube/nubeFirestore';
import type { Cancion } from '../../src/datos/tipos';
import { cancion, Dispositivo } from '../nubeDePrueba';

let entorno: RulesTestEnvironment;
const como = (uid: string | null): Firestore =>
  (uid ? entorno.authenticatedContext(uid) : entorno.unauthenticatedContext()).firestore() as unknown as Firestore;
const ficha = (db: Firestore, uid = 'duena', id = 'tema') => doc(db, 'usuarios', uid, 'canciones', id);
const datos = (rev: number, mas = {}) => ({ titulo: 'Luna de cartón', rev, eliminada: false, sello: serverTimestamp(), ...mas });

beforeAll(async () => {
  setLogLevel('silent');
  entorno = await initializeTestEnvironment({
    projectId: 'demo-cancionero',
    firestore: { rules: readFileSync('firestore.rules', 'utf8').replace("'PEGAR_ACA_EL_UID'", "'duena'") },
  });
});
beforeEach(() => entorno.clearFirestore());
afterAll(() => entorno.cleanup());

describe('reglas', () => {
  it('mi cuenta puede leer y escribir lo suyo', async () => {
    const db = como('duena');
    await assertSucceeds(setDoc(ficha(db), datos(1)));
    await assertSucceeds(getDoc(ficha(db)));
    await assertSucceeds(getDocs(collection(db, 'usuarios/duena/canciones')));
    await assertSucceeds(updateDoc(ficha(db), datos(2)));
  });

  it.each([['otra persona con cuenta de Google', 'intrusa'], ['alguien sin entrar', null]])('%s no puede nada', async (_, uid) => {
    await assertSucceeds(setDoc(ficha(como('duena')), datos(1)));
    const db = como(uid);
    for (const carpeta of ['duena', 'intrusa']) {
      await assertFails(getDoc(ficha(db, carpeta)));
      await assertFails(getDocs(collection(db, `usuarios/${carpeta}/canciones`)));
      await assertFails(setDoc(ficha(db, carpeta), datos(2)));
      await assertFails(setDoc(ficha(db, carpeta, 'nueva'), datos(1)));
      await assertFails(deleteDoc(ficha(db, carpeta)));
    }
  });

  it('ni siquiera mi cuenta escribe en otro lado', async () => {
    const db = como('duena');
    await assertFails(setDoc(ficha(db, 'otra'), datos(1)));
    await assertFails(setDoc(doc(db, 'suelta/x'), datos(1)));
    await assertFails(setDoc(doc(db, 'usuarios/duena'), datos(1)));
    await assertFails(getDocs(collection(db, 'usuarios')));
  });

  it('un dispositivo atrasado no puede pisar un cambio', async () => {
    const db = como('duena');
    await assertSucceeds(setDoc(ficha(db), datos(1)));
    await assertSucceeds(setDoc(ficha(db), datos(2)));
    await assertFails(setDoc(ficha(db), datos(2)));
    await assertFails(setDoc(ficha(db), datos(4)));
    await assertFails(setDoc(ficha(db), datos(3, { sello: Timestamp.fromMillis(1) })));
    await assertFails(deleteDoc(ficha(db)));
  });

  it('con las reglas sin completar, no entra nadie', async () => {
    const cerrado = await initializeTestEnvironment({
      projectId: 'demo-cerrado',
      firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    });
    await assertFails(getDoc(ficha(cerrado.authenticatedContext('duena').firestore() as unknown as Firestore)));
    await cerrado.cleanup();
  });
});

describe('sincronización contra Firestore', () => {
  const abiertos: Dispositivo[] = [];
  const abrir = (uid = 'duena') => {
    const d = new Dispositivo({ para: () => crearNube(como(uid), uid) });
    abiertos.push(d);
    return d;
  };
  const hasta = async (listo: () => boolean) => {
    for (let i = 0; i < 150 && !listo(); i++) await new Promise((r) => setTimeout(r, 100));
    expect(listo()).toBe(true);
  };
  beforeEach(() => () => abiertos.splice(0).forEach((d) => d.sinc.cerrar()));

  it('lo del celular llega a la tablet, con todos sus datos', async () => {
    const celular = abrir();
    const completa: Cancion = cancion('Luna de cartón', '{Estribillo}\n[Am]Luna [F#m7]de cartón', {
      descartado: [{ donde: 'antes', texto: 'menú' }], revisar: ['artista'], cejilla: 2, tono: 'Am', favorita: true, notas: 'púa', tocada: 5,
    });
    celular.lista.set(completa.id, completa);
    for (let i = 0; i < 24; i++) {
      const c = cancion(`Tema ${i}`, `[C]letra ${i}`);
      celular.lista.set(c.id, c);
    }
    celular.sinc.conectar();
    await hasta(() => celular.estado?.fase === 'al-dia');
    const tablet = abrir();
    tablet.sinc.conectar();
    await hasta(() => tablet.lista.size === 25);
    expect(tablet.lista.get(completa.id)).toEqual({ ...completa, tocada: 0 });

    tablet.cambiar(completa.id, { cuerpo: '[Am]corregida en la tablet' });
    await hasta(() => celular.lista.get(completa.id)!.cuerpo === '[Am]corregida en la tablet');
    expect(celular.lista.get(completa.id)!.tocada).toBe(5);

    tablet.borrarParaSiempre(completa.id);
    await hasta(() => !celular.lista.has(completa.id));
    const ultima = await getDoc(ficha(como('duena'), 'duena', completa.id));
    expect(Object.keys(ultima.data()!).sort()).toEqual(['eliminada', 'rev', 'sello']);
  });

  it('cambios a la vez en dos dispositivos: quedan las dos versiones', async () => {
    const celular = abrir();
    const c = cancion('Luna de cartón', '[Am]Luna');
    celular.lista.set(c.id, c);
    celular.sinc.conectar();
    await hasta(() => celular.estado?.fase === 'al-dia');
    const tablet = abrir();
    tablet.sinc.conectar();
    await hasta(() => tablet.lista.size === 1 && tablet.estado?.fase === 'al-dia');
    celular.cambiar(c.id, { cuerpo: '[Am]del celular' });
    tablet.cambiar(c.id, { cuerpo: '[Am]de la tablet' });
    await hasta(() => celular.lista.size === 2 && tablet.lista.size === 2 && !celular.estado!.pendientes && !tablet.estado!.pendientes);
    expect(celular.ver).toEqual(['Luna de cartón|[Am]de la tablet', 'Luna de cartón|[Am]del celular']);
    expect(tablet.ver).toEqual(celular.ver);
  });

  it('otra cuenta ve que no tiene permiso y no sube nada', async () => {
    const intrusa = abrir('intrusa');
    intrusa.lista.set('x', cancion('X', '[C]x', { id: 'x' }));
    intrusa.sinc.conectar();
    await hasta(() => intrusa.estado?.fase === 'sin-permiso');
    expect(intrusa.estado!.pendientes).toBe(1);
  });
});
