/** Ajustes y preferencias de este dispositivo. */
import { useSyncExternalStore } from 'react';
import { FORMATO_INICIAL, type FormatoAcordes } from '../acordes/formatearAcorde';

export interface Sitio {
  id: string;
  nombre: string;
  /** "lacuerda.net", o vacío para buscar en toda la web. */
  dominio: string;
  activo: boolean;
}

export interface Ajustes {
  formato: FormatoAcordes;
  tema: 'oscuro' | 'claro';
  /** Tamaño más chico que puede elegir "Ajustar a pantalla". */
  letraMinima: number;
  sitios: Sitio[];
}

/** Primero los que dejan copiar el texto. */
export const SITIOS_INICIALES: Sitio[] = [
  { id: 'cifraclub', nombre: 'Cifra Club', dominio: 'cifraclub.com', activo: true },
  { id: 'ultimate', nombre: 'Ultimate Guitar', dominio: 'ultimate-guitar.com', activo: true },
  { id: 'web', nombre: 'Toda la web', dominio: '', activo: true },
  { id: 'lacuerda', nombre: 'LaCuerda', dominio: 'lacuerda.net', activo: true },
  { id: 'songsterr', nombre: 'Songsterr', dominio: 'songsterr.com', activo: true },
  { id: 'chordify', nombre: 'Chordify', dominio: 'chordify.net', activo: false },
];

/**
 * Sitios que sirven para mirar, pero no para traer la canción (visto en diciembre de 2026):
 * Songsterr dibuja la tablatura y LaCuerda no deja seleccionar el texto en el celular.
 */
export function soloParaVer(id: string, navegador = navigator.userAgent): boolean {
  return id === 'songsterr' || (id === 'lacuerda' && /Mobile/.test(navegador));
}

/** El orden que traía la primera versión. Quien no lo tocó pasa al nuevo. */
const PRIMER_ORDEN = 'lacuerda+ cifraclub+ ultimate+ songsterr+ web+ chordify-';
export function ponerSitiosAlDia(guardados: Sitio[] | undefined): Sitio[] {
  if (!guardados || guardados.map((s) => s.id + (s.activo ? '+' : '-')).join(' ') === PRIMER_ORDEN) return SITIOS_INICIALES;
  return [...guardados, ...SITIOS_INICIALES.filter((s) => !guardados.some((g) => g.id === s.id))];
}

/** Google limitado al sitio. La app nunca lee esas páginas: solo abre la búsqueda en el navegador. */
export function enlaceDeBusqueda(sitio: Pick<Sitio, 'dominio'>, texto: string): string {
  const consulta = sitio.dominio ? `${texto} site:${sitio.dominio}` : `${texto} acordes letra`;
  return `https://www.google.com/search?q=${encodeURIComponent(consulta)}`;
}

/** "https://www.ejemplo.com/acordes" → "ejemplo.com". Devuelve vacío si no es una dirección. */
export function limpiarDominio(texto: string): string {
  const d = texto.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0]!;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? d : '';
}

export function leerGuardado<T>(clave: string, porDefecto: T): T {
  try {
    const texto = localStorage.getItem(`cancionero.${clave}`);
    return texto ? (JSON.parse(texto) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

export function dejarGuardado(clave: string, valor: unknown): void {
  try {
    if (valor === null) localStorage.removeItem(`cancionero.${clave}`);
    else localStorage.setItem(`cancionero.${clave}`, JSON.stringify(valor));
  } catch {
    // Sin lugar o sin permiso: la preferencia dura hasta cerrar la app
  }
}

function ajustesIniciales(): Ajustes {
  const esTablet = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) >= 600;
  const porDefecto: Ajustes = {
    formato: FORMATO_INICIAL,
    tema: 'oscuro',
    letraMinima: esTablet ? 14 : 13,
    sitios: SITIOS_INICIALES,
  };
  const guardados = leerGuardado<Partial<Ajustes>>('ajustes', {});
  return { ...porDefecto, ...guardados, sitios: ponerSitiosAlDia(guardados.sitios) };
}

let ajustes: Ajustes | null = null;
const oyentes = new Set<() => void>();

export function verAjustes(): Ajustes {
  ajustes ??= ajustesIniciales();
  return ajustes;
}

export function cambiarAjustes(cambios: Partial<Ajustes>): void {
  ajustes = { ...verAjustes(), ...cambios };
  dejarGuardado('ajustes', ajustes);
  oyentes.forEach((f) => f());
}

export function useAjustes(): Ajustes {
  return useSyncExternalStore((f) => {
    oyentes.add(f);
    return () => oyentes.delete(f);
  }, verAjustes);
}

/** Cómo se ve cada canción en este dispositivo. */
export interface Vista {
  /** Tamaño elegido a mano, o null para "Ajustar a pantalla". */
  tam: number | null;
  tabsPlegadas: boolean;
}

export const verVista = (id: string): Vista =>
  leerGuardado<Record<string, Vista>>('vistas', {})[id] ?? { tam: null, tabsPlegadas: false };

export function guardarVista(id: string, vista: Vista): void {
  const todas = leerGuardado<Record<string, Vista>>('vistas', {});
  if (vista.tam === null && !vista.tabsPlegadas) delete todas[id];
  else todas[id] = vista;
  dejarGuardado('vistas', todas);
}

/** Lo que se estaba buscando al salir hacia un sitio. Se olvida a las 3 horas. */
export interface Pendiente {
  texto: string;
  hora: number;
}

const TRES_HORAS = 3 * 60 * 60 * 1000;

export function verPendiente(): string {
  const p = leerGuardado<Pendiente | null>('pendiente', null);
  return p && Date.now() - p.hora < TRES_HORAS ? p.texto : '';
}

export function guardarPendiente(texto: string): void {
  dejarGuardado('pendiente', texto ? { texto, hora: Date.now() } : null);
}
