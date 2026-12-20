/** La nube de verdad: Cloud Firestore, una ficha por canción en usuarios/UID/canciones. */
import {
  collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, Timestamp, where,
  type DocumentSnapshot, type Firestore,
} from 'firebase/firestore';
import { sanear } from '../datos/respaldo';
import { contenidoDe } from './combinar';
import type { Nube, Remota } from './sincronizador';

function aRemota(d: DocumentSnapshot): Remota {
  const datos = d.data() ?? {};
  const cancion = datos.eliminada ? null : sanear({ ...datos, id: d.id });
  return { id: d.id, rev: Number(datos.rev) || 0, contenido: cancion && contenidoDe(cancion) };
}

export function crearNube(db: Firestore, uid: string): Nube {
  const canciones = collection(db, 'usuarios', uid, 'canciones');
  return {
    escuchar(desde, alLlegar, alFallar) {
      // Solo se piden los cambios desde la última vez: alcanza de sobra el plan gratuito
      const pedido = desde
        ? query(canciones, where('sello', '>', Timestamp.fromMillis(desde)), orderBy('sello'))
        : query(canciones, orderBy('sello'));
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
      const ficha = doc(canciones, id);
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
