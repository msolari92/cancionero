/** Las canciones, para el sincronizador: qué se compara, cómo se juntan dos cambios y qué hacer con las que llegan. */
import type { Cancion } from '../datos/tipos';
import { aCancion, combinar, contenidoDe, iguales, mismaMusica, mismoTema, otraVersion, type Contenido } from './combinar';
import type { Clase, Trabajo } from './sincronizador';

export const CANCIONES: Clase<Cancion, Contenido> = {
  contenidoDe,
  iguales,
  mismoFondo: mismaMusica,
  armar: (id, c, antes) => aCancion(id, c, antes?.tocada),

  juntar(local, base, remota, t) {
    const { contenido, copia } = combinar(contenidoDe(local), base, remota);
    t.poner(aCancion(local.id, contenido, local.tocada));
    if (copia) {
      t.poner(otraVersion(copia));
      t.duplicadas.push(copia.titulo);
    }
  },

  estrenar(id, llega, t) {
    // Si ya estaba, traída por separado en cada dispositivo, quedan como una sola
    const sinSubir = [...t.cosas.values()].filter((c) => !t.metas.has(c.id) && mismoTema(c, llega));
    const gemela = sinSubir.find((c) => c.borrada === null && llega.borrada === null && c.cuerpo === llega.cuerpo);
    if (gemela) {
      const { contenido, copia } = combinar({ ...contenidoDe(gemela), titulo: llega.titulo }, null, llega);
      contenido.grupoVersion = llega.grupoVersion;
      contenido.favorita = gemela.favorita || llega.favorita;
      contenido.artista ||= gemela.artista;
      contenido.rasgueo ||= gemela.rasgueo || llega.rasgueo;
      contenido.preferida = Math.max(gemela.preferida, llega.preferida);
      // Distinto tono o cejilla: son dos versiones
      if (!copia || (gemela.tono === llega.tono && gemela.cejilla === llega.cejilla)) {
        t.quitar(gemela.id);
        t.poner(aCancion(id, contenido, gemela.tocada));
        t.reemplazos.push([gemela.id, id]);
        return;
      }
    }
    t.poner(aCancion(id, llega));
    juntarVersiones(id, t);
  },
};

/** Las versiones de un mismo tema comparten grupo, aunque se hayan traído en dispositivos distintos. */
function juntarVersiones(id: string, t: Trabajo<Cancion, Contenido>): void {
  const nueva = t.cosas.get(id)!;
  const parientes = [...t.cosas.values()].filter((c) => c.id !== id && c.grupoVersion !== nueva.grupoVersion && mismoTema(c, nueva));
  if (!parientes.length || nueva.borrada !== null) return;
  const grupos = new Set([nueva, ...parientes].map((c) => c.grupoVersion));
  // Todos los dispositivos eligen el mismo, así no se corrigen unos a otros para siempre
  const elegido = [...grupos].sort()[0]!;
  for (const c of t.cosas.values()) {
    if (grupos.has(c.grupoVersion) && c.grupoVersion !== elegido) t.poner({ ...c, grupoVersion: elegido });
  }
}
