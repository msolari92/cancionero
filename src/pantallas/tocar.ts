/** Del texto a la pantalla de lectura, con los avisos que correspondan. */
import { avisar } from '../avisos';
import { preferir, type Guardada } from '../datos/repositorio';
import { traerTexto, type Traida } from '../datos/traer';
import type { Pistas } from '../importar/importar';
import { ir } from '../ruta';

/** Lo que no se pudo abrir directo y necesita una decisión. */
export type Problema = Exclude<Traida, { tipo: 'lista' }>;

export function abrirGuardada(g: Guardada, reemplazar = false): void {
  ir(`/c/${g.cancion.id}`, reemplazar);
  const { id, titulo, revisar } = g.cancion;
  const corregir = { nombre: 'Corregir', hacer: () => ir(`/editar/${id}`) };
  const quedarse = {
    nombre: 'Preferir esta',
    hacer: () => {
      void preferir(id);
      avisar('Al buscar va a aparecer esta versión');
    },
  };
  if (g.estado === 'repetida') avisar('Ya la tenías guardada');
  else if (g.estado === 'version') avisar('Ya tenías este tema: la guardé como otra versión', quedarse);
  else avisar(`Guardada: ${titulo}`, revisar.length ? corregir : undefined);
}

export async function tocarTexto(texto: string, pistas?: Pistas, reemplazar = false): Promise<Problema | null> {
  const r = await traerTexto(texto, pistas);
  if (r.tipo !== 'lista') return r;
  abrirGuardada(r, reemplazar);
  return null;
}
