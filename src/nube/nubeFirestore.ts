/** La nube de verdad: Cloud Firestore, una ficha por canción en usuarios/UID/canciones y una por lista en usuarios/UID/listas. */
import {
  collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, Timestamp, where,
  type DocumentSnapshot, type Firestore,
} from 'firebase/firestore';
import { sanear, sanearLista } from '../datos/respaldo';
import type { Cancion, Lista } from '../datos/tipos';
import { CANCIONES } from './canciones';
import type { Contenido } from './combinar';
import { LISTAS, type ContenidoDeLista } from './combinarListas';
import type { Clase, Cosa, Nube, Remota } from './sincronizador';

export const nubeDeCanciones = (db: Firestore, uid: string): Nube<Contenido> =>
  crearNube<Cancion, Contenido>(db, uid, 'canciones', sanear, CANCIONES);
export const nubeDeListas = (db: Firestore, uid: string): Nube<ContenidoDeLista> =>
  crearNube<Lista, ContenidoDeLista>(db, uid, 'listas', sanearLista, LISTAS);

function crearNube<T extends Cosa, C extends object>(
  db: Firestore,
  uid: string,
  carpeta: 'canciones' | 'listas',
  leer: (datos: unknown) => T | null,
  clase: Clase<T, C>,
): Nube<C> {
  const fichas = collection(db, 'usuarios', uid, carpeta);
  const aRemota = (d: DocumentSnapshot): Remota<C> => {
    const datos = d.data() ?? {};
    const x = datos.eliminada ? null : leer({ ...datos, id: d.id });
    return { id: d.id, rev: Number(datos.rev) || 0, contenido: x && clase.contenidoDe(x) };
  };
  return {
    escuchar(desde, alLlegar, alFallar) {
      // Solo se piden los cambios desde la última vez: alcanza de sobra el plan gratuito
      const pedido = desde
        ? query(fichas, where('sello', '>', Timestamp.fromMillis(desde)), orderBy('sello'))
        : query(fichas, orderBy('sello'));
      return onSnapshot(
        pedido,
        { includeMetadataChanges: true },
        (s) => {
          const llegaron = s.docChanges().filter((c) => c.type !== 'removed').map((c) => c.doc);
          const sellos = llegaron.map((d) => (d.get('sello') as Timestamp | null)?.toMillis() ?? 0);
          alLlegar({ remotas: llegaron.map(aRemota), sello: Math.max(0, ...sellos), alDia: !s.metadata.fromCache });
        },
        alFallar,
      );
    },

    async subir(id, contenido, rev) {
      // Firestore insiste un rato largo antes de avisar que no hay señal
      if (globalThis.navigator?.onLine === false) throw Object.assign(new Error('Sin señal'), { code: 'unavailable' });
      const ficha = doc(fichas, id);
      return runTransaction(db, async (t) => {
        const actual = await t.get(ficha);
        if (actual.exists() && actual.get('rev') !== rev) return { otra: aRemota(actual) };
        const control = { rev: rev + 1, sello: serverTimestamp(), eliminada: !contenido };
        if (contenido) t.set(ficha, { ...contenido, ...control }, { merge: true });
        else t.set(ficha, control);
        return { rev: rev + 1 };
      });
    },
  };
}
