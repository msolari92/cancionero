/** "Pegar y tocar", Compartir y pegar a mano terminan todos acá. */
import { importar, type CancionImportada, type Pistas } from '../importar/importar';
import { dejarGuardado, guardarPendiente, leerGuardado, verPendiente } from './ajustes';
import { agregar, verTodas, type Guardada } from './repositorio';

export type Traida =
  | ({ tipo: 'lista' } & Guardada)
  | { tipo: 'vacio' }
  | { tipo: 'enlace'; enlace: string }
  | { tipo: 'dudosa'; muestra: string; guardarIgual: () => Promise<Guardada> };

/** Resumen corto de un texto, para reconocer si ya se trajo. */
function huella(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
  return `${texto.length}-${h}`;
}

function pistasPropias(): Pistas {
  return {
    busqueda: verPendiente(),
    artistasConocidos: [...new Set(verTodas().map((c) => c.artista))].filter(Boolean),
  };
}

async function guardar(cancion: CancionImportada): Promise<Guardada> {
  const r = await agregar(cancion);
  guardarPendiente('');
  return r;
}

export async function traerTexto(texto: string, pistas: Pistas = {}): Promise<Traida> {
  const r = importar(texto, { ...pistasPropias(), ...pistas });
  if (r.tipo === 'vacio') return { tipo: 'vacio' };
  if (r.tipo === 'enlace') return r;
  dejarGuardado('huella', huella(texto));
  if (!r.pareceCancion) {
    const muestra = texto.trim().replace(/\s+/g, ' ').slice(0, 120);
    return { tipo: 'dudosa', muestra, guardarIgual: () => guardar(r.cancion) };
  }
  return { tipo: 'lista', ...(await guardar(r.cancion)) };
}

/** Al volver a la app: si ya hay permiso, mira si se copió una canción nueva. Nunca pide permiso. */
export async function mirarPortapapeles(): Promise<{ texto: string; titulo: string } | null> {
  try {
    if (!document.hasFocus() || !navigator.clipboard?.readText) return null;
    const permiso = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
    if (permiso.state !== 'granted') return null;
    const texto = await navigator.clipboard.readText();
    if (!texto || huella(texto) === leerGuardado('huella', '')) return null;
    const r = importar(texto, pistasPropias());
    if (r.tipo !== 'cancion' || !r.pareceCancion || r.cancion.revisar.includes('sin-acordes')) return null;
    return { texto, titulo: r.cancion.titulo };
  } catch {
    return null;
  }
}
