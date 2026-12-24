/** Guardar el respaldo en un archivo, y acordarse de cuándo fue el último. */
import { avisar } from '../avisos';
import { dejarGuardado, leerGuardado, verAjustes } from './ajustes';
import { verListas } from './listas';
import { verTodas } from './repositorio';
import { cambiosDesde, crearRespaldo, nombreDeArchivo } from './respaldo';
import type { Cancion, Lista } from './tipos';

const MUCHOS = 20;
const UN_MES = 30 * 24 * 60 * 60 * 1000;

interface Anotado {
  /** Cuándo se guardó el último archivo desde este dispositivo, o 0. */
  hora: number;
  /** No recordar hasta entonces. */
  hasta: number;
}
const anotado = (): Anotado => leerGuardado<Anotado>('respaldo', { hora: 0, hasta: 0 });
export const ultimoRespaldo = (): number => anotado().hora;

export function bajarRespaldo(): void {
  const respaldo = crearRespaldo(verTodas(), verListas(), verAjustes());
  if (!respaldo.canciones.length) {
    avisar('Todavía no hay canciones para guardar');
    return;
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(respaldo, null, 1)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreDeArchivo();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  dejarGuardado('respaldo', { hora: Date.now(), hasta: 0 });
  const n = respaldo.canciones.length;
  avisar(`Respaldo de ${n === 1 ? '1 canción' : `${n} canciones`} en Descargas`);
}

export const dejarParaDespues = (): void => dejarGuardado('respaldo', { ...anotado(), hasta: Date.now() + UN_MES });

/**
 * Cuántos cambios hay sin respaldo, o 0 si no hace falta recordarlo.
 * Con la cuenta conectada lo recuerda solo la computadora: en el celular molestaría en el asado, y las canciones ya están a salvo.
 */
export function convieneRespaldar(cosas: (Cancion | Lista)[], sincronizado: boolean): number {
  const { hora, hasta } = anotado();
  if (Date.now() < hasta || (sincronizado && !matchMedia('(pointer: fine)').matches)) return 0;
  const n = cambiosDesde(hora, cosas);
  return n >= MUCHOS ? n : 0;
}
