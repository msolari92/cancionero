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
  /** 'claro' es de día y 'oscuro', de noche. */
  tema: 'oscuro' | 'claro';
  /** Si el tema se eligió a mano. Antes se guardaba el oscuro sin que nadie lo hubiera elegido. */
  temaElegido?: boolean;
  /** Tamaño más chico que puede elegir "Ajustar a pantalla". */
  letraMinima: number;
  sitios: Sitio[];
  /** Cambiar los estribillos repetidos por un renglón. Cada canción puede tener lo suyo. */
  resumir: boolean;
}

export const SITIOS_INICIALES: Sitio[] = [
  { id: 'lacuerda', nombre: 'LaCuerda', dominio: 'lacuerda.net', activo: true },
  { id: 'cifraclub', nombre: 'Cifra Club', dominio: 'cifraclub.com', activo: true },
  { id: 'ultimate', nombre: 'Ultimate Guitar', dominio: 'ultimate-guitar.com', activo: true },
  { id: 'songsterr', nombre: 'Songsterr', dominio: 'songsterr.com', activo: true },
  { id: 'web', nombre: 'Toda la web', dominio: '', activo: true },
  { id: 'chordify', nombre: 'Chordify', dominio: 'chordify.net', activo: false },
];

/** Songsterr dibuja la tablatura: no hay texto para copiar. */
export const soloParaVer = (id: string): boolean => id === 'songsterr';

/**
 * LaCuerda no deja seleccionar el texto en su versión para celulares, pero sí en la de computadoras.
 * Se pide una vez con la opción "Sitio para computadoras" de Chrome, que la recuerda para ese sitio.
 */
export const pideVersionPC = (id: string, navegador = navigator.userAgent): boolean =>
  id === 'lacuerda' && /Mobile/.test(navegador);

/** El orden que trajo una versión anterior. Quien no lo tocó vuelve al de siempre. */
const ORDEN_ANTERIOR = 'cifraclub+ ultimate+ web+ lacuerda+ songsterr+ chordify-';
export function ponerSitiosAlDia(guardados: Sitio[] | undefined): Sitio[] {
  if (!guardados || guardados.map((s) => s.id + (s.activo ? '+' : '-')).join(' ') === ORDEN_ANTERIOR) return SITIOS_INICIALES;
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

/** De día, salvo que se haya elegido otra cosa. Lo mismo hace `index.html` antes de que cargue la app. */
export const temaInicial = (guardados: Partial<Ajustes>): Ajustes['tema'] =>
  guardados.temaElegido && guardados.tema === 'oscuro' ? 'oscuro' : 'claro';

function ajustesIniciales(): Ajustes {
  const esTablet = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) >= 600;
  const porDefecto: Ajustes = {
    formato: FORMATO_INICIAL,
    tema: 'claro',
    letraMinima: esTablet ? 14 : 13,
    sitios: SITIOS_INICIALES,
    resumir: false,
  };
  const guardados = leerGuardado<Partial<Ajustes>>('ajustes', {});
  return { ...porDefecto, ...guardados, tema: temaInicial(guardados), sitios: ponerSitiosAlDia(guardados.sitios) };
}

let ajustes: Ajustes | null = null;
const oyentes = new Set<() => void>();

export function verAjustes(): Ajustes {
  ajustes ??= ajustesIniciales();
  return ajustes;
}

export function cambiarAjustes(cambios: Partial<Ajustes>): void {
  ajustes = { ...verAjustes(), ...cambios, ...(cambios.tema && { temaElegido: true }) };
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
  /** Ocultar los acordes propuestos para las partes que no los traían. */
  sinPropuestos?: boolean;
  /** Resumir los estribillos repetidos en esta canción. Si no está, vale lo de Ajustes. */
  resumir?: boolean;
}

export const verVista = (id: string): Vista =>
  leerGuardado<Record<string, Vista>>('vistas', {})[id] ?? { tam: null, tabsPlegadas: false };

export function guardarVista(id: string, vista: Vista): void {
  const todas = leerGuardado<Record<string, Vista>>('vistas', {});
  if (vista.tam === null && !vista.tabsPlegadas && !vista.sinPropuestos && vista.resumir === undefined) delete todas[id];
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
