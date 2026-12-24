/** Listas en vivo: la de hoy se arma sola al agregar el primer tema. Se guardan y sincronizan igual que las canciones. */
import { fichasDeListas } from '../nube/fichas';
import { Cajon } from './cajon';
import { abrirListas } from './db';
import { nuevoId, type Cancion, type Lista } from './tipos';

export const cajonDeListas = new Cajon<Lista>('cancionero-listas', {
  leerTodo: async () => (await abrirListas()).getAll('listas'),
  async guardar(poner, quitar) {
    const tx = (await abrirListas()).transaction('listas', 'readwrite');
    await Promise.all([...poner.map((l) => tx.store.put(l)), ...quitar.map((id) => tx.store.delete(id)), tx.done]);
  },
});

export const { iniciar: iniciarListas, verTodas: verListas, obtener: obtenerLista } = cajonDeListas;

/** Un asado que sigue después de medianoche es del mismo día: el día nuevo empieza a las 6 de la mañana. */
export function diaDeHoy(ahora = new Date()): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours() - 6);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Siempre el mismo para el mismo día: si se arma en dos dispositivos sin señal, después son una sola. */
export const idDeHoy = (ahora = new Date()): string => `hoy-${diaDeHoy(ahora)}`;

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function nombreDeLista(l: Pick<Lista, 'nombre' | 'dia'>, ahora = new Date()): string {
  if (l.nombre) return l.nombre;
  const [anio, mes, dia] = l.dia.split('-').map(Number);
  if (!anio || !mes || !dia) return 'Lista sin nombre';
  if (l.dia === diaDeHoy(ahora)) return 'Hoy';
  const semana = DIAS[new Date(anio, mes - 1, dia).getDay()]!;
  return `Lista del ${semana} ${dia}/${mes}${anio === ahora.getFullYear() ? '' : `/${anio}`}`;
}

/** Las canciones de la lista que están en este dispositivo y no en la papelera. */
export const temasDe = (l: Lista, canciones: ReadonlyMap<string, Cancion>): Cancion[] =>
  l.temas.flatMap((id) => {
    const c = canciones.get(id);
    return c && c.borrada === null ? [c] : [];
  });

/** Cambia el orden de los temas que se ven. Los que no se ven (en la papelera, o que no llegaron todavía) quedan en su lugar. */
export function reordenar(temas: string[], visibles: string[]): string[] {
  const seVen = new Set(visibles);
  const orden = visibles.filter((id) => temas.includes(id));
  return temas.map((id) => (seVen.has(id) ? orden.shift()! : id));
}

const cambiarLista = async (id: string, cambios: Partial<Omit<Lista, 'id'>>): Promise<void> => {
  const l = obtenerLista(id);
  if (l) await cajonDeListas.escribir([{ ...l, ...cambios, actualizada: Date.now() }]);
};

export async function crearLista(nombre: string): Promise<Lista> {
  const ahora = Date.now();
  const lista: Lista = { id: nuevoId(), nombre: nombre.trim() || 'Lista nueva', dia: '', temas: [], creada: ahora, actualizada: ahora, borrada: null };
  await cajonDeListas.escribir([lista]);
  return lista;
}

export async function agregarTema(idLista: string, idCancion: string): Promise<void> {
  const l = obtenerLista(idLista);
  if (l && !l.temas.includes(idCancion)) await cambiarLista(idLista, { temas: [...l.temas, idCancion] });
}

export async function agregarAHoy(idCancion: string): Promise<void> {
  const id = idDeHoy();
  const l = obtenerLista(id);
  if (l && l.borrada === null) return agregarTema(id, idCancion);
  // Si la de hoy se había borrado, empieza de cero
  const ahora = Date.now();
  await cajonDeListas.escribir([
    { id, nombre: '', dia: diaDeHoy(), temas: [idCancion], creada: l?.creada ?? ahora, actualizada: ahora, borrada: null },
  ]);
}

export async function sacarTema(idLista: string, idCancion: string): Promise<void> {
  const l = obtenerLista(idLista);
  if (l) await cambiarLista(idLista, { temas: l.temas.filter((x) => x !== idCancion) });
}

export const ponerTemas = (idLista: string, temas: string[]) => cambiarLista(idLista, { temas });
export const renombrarLista = (id: string, nombre: string) => cambiarLista(id, { nombre: nombre.trim() });
export const borrarLista = (id: string) => cambiarLista(id, { borrada: Date.now() });
export const restaurarLista = (id: string) => cambiarLista(id, { borrada: null });

export async function borrarListasParaSiempre(ids: string[]): Promise<void> {
  await fichasDeListas.marcarBorradas(ids).catch((e: unknown) => console.error('No se pudo anotar el borrado', e));
  await cajonDeListas.aplicar([], ids);
}

/** Una canción traída en dos dispositivos quedó como una sola: las listas pasan a nombrar a la que quedó. */
export async function reemplazarEnListas(cambios: [viejo: string, nuevo: string][]): Promise<void> {
  const nuevos = new Map(cambios);
  const tocadas = verListas()
    .filter((l) => l.temas.some((id) => nuevos.has(id)))
    .map((l) => ({ ...l, temas: [...new Set(l.temas.map((id) => nuevos.get(id) ?? id))], actualizada: Date.now() }));
  if (tocadas.length) await cajonDeListas.escribir(tocadas);
}
