/** Qué hacer cuando la misma lista cambió en dos dispositivos: se suman los temas de los dos y se respeta lo que se sacó. */
import type { Lista } from '../datos/tipos';
import type { Clase } from './sincronizador';

export type ContenidoDeLista = Omit<Lista, 'id'>;

const contenidoDe = ({ nombre, dia, temas, creada, actualizada, borrada }: ContenidoDeLista): ContenidoDeLista => ({
  nombre, dia, temas, creada, actualizada, borrada,
});

const mismosTemas = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

const iguales = (a: ContenidoDeLista, b: ContenidoDeLista): boolean =>
  a.nombre === b.nombre && a.dia === b.dia && a.creada === b.creada && a.actualizada === b.actualizada &&
  a.borrada === b.borrada && mismosTemas(a.temas, b.temas);

/** Manda el orden de `primero`; cada tema que solo está en `segundo` va después del que tenía adelante. */
function juntarTemas(primero: string[], segundo: string[], base: string[]): string[] {
  const enBase = new Set(base);
  const sacado = (id: string) => enBase.has(id) && !(primero.includes(id) && segundo.includes(id));
  const r = primero.filter((id) => !sacado(id));
  segundo.forEach((id, i) => {
    if (r.includes(id) || sacado(id)) return;
    let antes = i - 1;
    while (antes >= 0 && !r.includes(segundo[antes]!)) antes--;
    r.splice(antes < 0 ? 0 : r.indexOf(segundo[antes]!) + 1, 0, id);
  });
  return r;
}

export function combinarListas(local: ContenidoDeLista, base: ContenidoDeLista | null, remota: ContenidoDeLista): ContenidoDeLista {
  const [nueva, vieja] = local.actualizada >= remota.actualizada ? [local, remota] : [remota, local];
  const elegir = <T>(l: T, b: T | undefined, r: T, masNuevo: T): T => (!base || (l !== b && r !== b) ? masNuevo : l !== b ? l : r);
  const cambioLoDeAdentro = (l: ContenidoDeLista) => !base || l.nombre !== base.nombre || !mismosTemas(l.temas, base.temas);
  const orden = base && mismosTemas(nueva.temas, base.temas) ? [vieja.temas, nueva.temas] : [nueva.temas, vieja.temas];

  let borrada = elegir(local.borrada, base?.borrada, remota.borrada, nueva.borrada);
  // Si en un lado se borró y en el otro se cambió, la lista se queda
  if (base && borrada !== null) {
    if ((remota.borrada === null && cambioLoDeAdentro(remota)) || (local.borrada === null && cambioLoDeAdentro(local))) borrada = null;
  }
  return {
    nombre: base ? elegir(local.nombre, base.nombre, remota.nombre, nueva.nombre) : nueva.nombre || vieja.nombre,
    dia: local.dia || remota.dia,
    temas: juntarTemas(orden[0]!, orden[1]!, base?.temas ?? []),
    creada: Math.min(local.creada, remota.creada),
    actualizada: Math.max(local.actualizada, remota.actualizada),
    borrada,
  };
}

export const LISTAS: Clase<Lista, ContenidoDeLista> = {
  contenidoDe,
  iguales,
  mismoFondo: (a, b) => a.nombre === b.nombre && mismosTemas(a.temas, b.temas),
  armar: (id, c) => ({ ...c, id }),
  juntar(local, base, remota, t) {
    t.poner({ ...combinarListas(contenidoDe(local), base, remota), id: local.id });
  },
  estrenar: (id, contenido, t) => t.poner({ ...contenido, id }),
};
