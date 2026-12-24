/**
 * Única puerta a las canciones. Las pantallas no saben dónde se guardan ni si se sincronizan:
 * de eso se ocupa src/nube, que mira los cambios desde afuera.
 */
import type { CancionImportada } from '../importar/importar';
import { mismoTema } from '../nube/combinar';
import { fichasDeCanciones } from '../nube/fichas';
import { Cajon } from './cajon';
import { abrirDB } from './db';
import { completar, nuevoId, type Cancion } from './tipos';
import { versionesDe } from './versiones';

const cajon = new Cajon<Cancion>('cancionero', {
  leerTodo: async () => (await (await abrirDB()).getAll('canciones')).map(completar),
  async guardar(poner, quitar) {
    const tx = (await abrirDB()).transaction('canciones', 'readwrite');
    await Promise.all([...poner.map((c) => tx.store.put(c)), ...quitar.map((id) => tx.store.delete(id)), tx.done]);
  },
});

export const { iniciar, suscribir, verTodas, verMapa, obtener, huboError: huboErrorAlGuardar } = cajon;
/** Para recuperar un respaldo: guarda las canciones tal como vienen. */
export const guardarTalCual = cajon.escribir;
/** Lo que llegó de otros dispositivos. Falla si no se pudo guardar, para volver a pedirlo. */
export const recibirDeLaNube = cajon.aplicar;

/** Pide al navegador que no borre los datos para hacer lugar. */
function pedirPermanencia(): void {
  void navigator.storage?.persist?.().catch(() => false);
}

export type Guardada = { cancion: Cancion; estado: 'nueva' | 'version' | 'repetida' };

/** Guarda una canción recién traída. Si el tema ya estaba, queda como otra versión: nunca pisa. */
export async function agregar(nueva: CancionImportada): Promise<Guardada> {
  const iguales = verTodas().filter((c) => c.borrada === null && mismoTema(c, nueva));
  const repetida = iguales.find((c) => c.cuerpo === nueva.cuerpo || c.textoOriginal === nueva.textoOriginal);
  if (repetida) return { cancion: repetida, estado: 'repetida' };

  const ahora = Date.now();
  const id = nuevoId();
  const cancion: Cancion = completar({
    ...nueva,
    id,
    grupoVersion: iguales[0]?.grupoVersion ?? id,
    notas: '',
    favorita: false,
    creada: ahora,
    actualizada: ahora,
    tocada: 0,
    borrada: null,
  });
  await cajon.escribir([cancion]);
  pedirPermanencia();
  return { cancion, estado: iguales.length ? 'version' : 'nueva' };
}

export async function cambiar(id: string, cambios: Partial<Omit<Cancion, 'id'>>): Promise<void> {
  const c = obtener(id);
  if (c) await cajon.escribir([{ ...c, ...cambios, actualizada: Date.now() }]);
}

/** Abrirla para tocar no cuenta como una corrección. */
export async function marcarTocada(id: string): Promise<void> {
  const c = obtener(id);
  if (c) await cajon.escribir([{ ...c, tocada: Date.now() }]);
}

export const alternarFavorita = (id: string) => cambiar(id, { favorita: !obtener(id)?.favorita });
export const borrar = (id: string) => cambiar(id, { borrada: Date.now() });
export const restaurar = (id: string) => cambiar(id, { borrada: null });

/** Al buscar va a aparecer solo esta. Si alguna versión tenía la estrella, la toma. */
export async function preferir(id: string): Promise<void> {
  const c = obtener(id);
  if (c) await cambiar(id, { preferida: Date.now(), favorita: versionesDe(c, verTodas()).some((v) => v.favorita) });
}

/** Vuelven a aparecer todas las versiones. */
export async function dejarDePreferir(id: string): Promise<void> {
  const c = obtener(id);
  if (!c) return;
  const elegidas = versionesDe(c, verTodas()).filter((v) => v.preferida);
  await cajon.escribir(elegidas.map((v) => ({ ...v, preferida: 0, actualizada: Date.now() })));
}

export async function borrarParaSiempre(ids: string[]): Promise<void> {
  await fichasDeCanciones.marcarBorradas(ids).catch((e: unknown) => console.error('No se pudo anotar el borrado', e));
  await cajon.aplicar([], ids);
}
