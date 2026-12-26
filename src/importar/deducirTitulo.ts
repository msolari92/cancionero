/** Deduce título y artista de lo que había antes de la canción, del título de la página y de lo que se buscó. */
import { arreglarMayusculas, normalizar, parecido } from '../util/texto';
import { esDescartable } from './limpiarPagina';

export interface PistasTitulo {
  /** Líneas de la página que estaban antes de la canción. */
  antes: string[];
  tituloPagina?: string;
  busqueda?: string;
  artistasConocidos?: string[];
  primeraLetra?: string;
  /** Cifra Club siempre empieza con "Ir al contenido", el título y el artista, en ese orden. */
  esCifraClub?: boolean;
}

export interface TituloDeducido {
  titulo: string;
  artista: string;
  dudaTitulo: boolean;
  dudaArtista: boolean;
}

interface Candidato {
  titulo: string;
  artista: string;
  /** El orden título/artista está dicho con palabras ("de", "by") y no con un guion. */
  ordenSeguro: boolean;
  seguro: boolean;
}

const SITIO =
  /^(?:cifra ?club(?: com)?|la ?cuerda(?: net)?|acordes lacuerda net|ultimate guitar(?: com)?|songsterr|chordify|e chords|google)$/;
const ROTULO = '(?:letra y acordes|acordes y letra|acordes|letra|chords?|tabs?|tablatura|cifra|cifrado)';
const DATO =
  /^(?:tono|tom|key|tonalidad|capo|cejilla|cejuela|capotraste|sin cejilla|afinacion|tuning|dificultad|difficulty|autor|compositor|album|disco|ano|rasgueo|ritmo|bpm|tempo|version|ver|por|by|enviad[oa]|acordes|chords)\b/;

/** Los botones para ingresar, que LaCuerda deja pegados al título: "Patio de tizaConexiónInscripción". */
const sinSesion = (t: string) => t.replace(/\s*conexi[oó]n\s*inscripci[oó]n\s*$/i, '').trim();

function limpiarRotulo(t: string): string {
  return t
    .replace(new RegExp(`[\\s,]*[([]\\s*(?:${ROTULO}|ver\\.? ?\\d+|versi[oó]n \\d+)(?: (?:para|de) guitarra)?\\s*[)\\]]`, 'gi'), ' ')
    .replace(new RegExp(`\\s+${ROTULO}(?: (?:para|de) guitarra)?\\s*$`, 'i'), '')
    .replace(/\s+(?:ver\.? ?\d+|versi[oó]n \d+)\s*$/i, '')
    .replace(/^["“'«\s]+|["”'»\s:.,-]+$/g, '')
    .trim();
}

function armar(titulo: string, artista: string, ordenSeguro: boolean, seguro: boolean): Candidato | null {
  const t = limpiarRotulo(titulo);
  return t ? { titulo: t, artista: limpiarRotulo(artista), ordenSeguro, seguro } : null;
}

/** Busca "Título - Artista", "Acordes de Título de Artista", "Título chords by Artista"... */
function partir(linea: string): Candidato | null {
  const texto = linea.trim().replace(/\s+/g, ' ');
  if (texto.length < 4 || texto.length > 140) return null;
  const trozos = texto.split(/\s+[-–—|·•]\s+/).filter((p) => !SITIO.test(normalizar(p)));
  const limpio = trozos.join(' - ');

  const de = new RegExp(`^${ROTULO}\\s+(?:de|para)\\s+(.+)$`, 'i').exec(limpio);
  if (de) {
    // LaCuerda: "Acordes de Artista: Título". Si después del título quedó algo pegado, hay que revisarlo
    const dosPuntos = de[1]!.includes(' - ') ? null : /^(.+?):\s*(.+)$/.exec(de[1]!);
    if (dosPuntos) return armar(dosPuntos[2]!, dosPuntos[1]!, true, !/\p{Ll}\p{Lu}/u.test(dosPuntos[2]!));
    const conGuion = /^(.+?)\s+(?:-|por)\s+(.+)$/i.exec(de[1]!);
    if (conGuion) return armar(conGuion[1]!, conGuion[2]!, true, true);
    const ultimoDe = /^(.+)\s+de\s+(.+)$/i.exec(de[1]!);
    if (ultimoDe) return armar(ultimoDe[1]!, ultimoDe[2]!, true, false);
    return armar(de[1]!, '', true, true);
  }
  const por = new RegExp(`^(.+?)\\s+${ROTULO}(?:\\s*\\(?ver\\.? ?\\d+\\)?)?\\s+(?:by|de|por)\\s+(.+)$`, 'i').exec(limpio);
  if (por) return armar(por[1]!, por[2]!, true, true);
  if (trozos.length >= 2) return armar(trozos[0]!, trozos[1]!, false, trozos.length === 2);
  return null;
}

/**
 * LaCuerda: "Acordes de Artista: Título" (pegado a otras palabras del menú) y, más abajo, el título y el artista en dos renglones.
 * Debajo de esos dos viene siempre la nota: "8.08/10 (147)". Si se copió desde el artista, el título queda vacío.
 */
function deLaCuerda(antes: string[]): Candidato | null {
  let cabecera: Candidato | null = null;
  for (const [i, l] of antes.entries()) {
    const m = /^(?:acordes|tablaturas?|letra)(?: y \p{L}+)? de (.+?):\s*(.+)$/iu.exec(l);
    if (!m) continue;
    cabecera ??= partir(l);
    const j = antes.findIndex(
      (a, k) => k > i + 1 && normalizar(a) === normalizar(m[1]!) && normalizar(m[2]!).startsWith(normalizar(antes[k - 1]!)),
    );
    if (j >= 0) return armar(antes[j - 1]!, antes[j]!, true, true);
  }
  if (cabecera) return cabecera;
  const nota = antes.findIndex((l) => /^\d{1,2}(?:[.,]\d+)?\/10\s*\(\d/.test(l));
  if (nota < 1 || esDescartable(antes[nota - 1]!)) return null;
  const titulo = nota > 1 && !esDescartable(antes[nota - 2]!) && !partir(antes[nota - 2]!) ? limpiarRotulo(antes[nota - 2]!) : '';
  return { titulo, artista: limpiarRotulo(antes[nota - 1]!), ordenSeguro: true, seguro: true };
}

export function deducirTitulo(pistas: PistasTitulo): TituloDeducido {
  const busqueda = sinSesion(pistas.busqueda ?? '');
  const conocidos = new Set((pistas.artistasConocidos ?? []).map(normalizar).filter(Boolean));
  const antes = pistas.antes.map(sinSesion).filter(Boolean).slice(-60);

  // Los pendientes se anotan como "Tema - Artista"
  let [tema = '', quien = ''] = busqueda.split(/\s+[-–—]\s+/);
  if (quien && conocidos.has(normalizar(tema)) && !conocidos.has(normalizar(quien))) [tema, quien] = [quien, tema];
  /** Cuánto se parece un título a lo buscado. */
  const comoLoBuscado = (t: string) => Math.max(parecido(t, busqueda), quien ? parecido(t, tema) : 0);

  const escrito = (patron: RegExp) => {
    for (const l of antes) {
      const m = patron.exec(l);
      if (m) return m[1]!.trim();
    }
    return '';
  };
  const tituloEscrito = escrito(/^(?:t[ií]tulo|canci[oó]n|tema|title|song)\s*:\s*(.+)$/i);
  const artistaEscrito = escrito(/^(?:artista|banda|int[eé]rprete|grupo|artist)\s*:\s*(.+)$/i);

  // Desde la más cercana a la canción hacia arriba
  const cercanas = antes.filter((l) => !esDescartable(l) && !DATO.test(normalizar(l)) && l.length <= 90).reverse();
  const partidas = antes
    .filter((l) => !esDescartable(l))
    .reverse()
    .flatMap((l) => {
      const c = partir(l);
      return c ? [{ c, lejos: !c.ordenSeguro && cercanas.indexOf(l) > 1 }] : [];
    });
  const sueltas = cercanas.filter((l) => !partir(l) && limpiarRotulo(l));

  const candidatos: Candidato[] = [];
  if (tituloEscrito) candidatos.push({ titulo: tituloEscrito, artista: artistaEscrito, ordenSeguro: true, seguro: true });
  if (pistas.esCifraClub) {
    const i = antes.findIndex((l) => /^(?:ir al contenido|pular para o conteudo|skip to content)$/.test(normalizar(l)));
    const [titulo, artista] = i < 0 ? [] : antes.slice(i + 1);
    if (titulo && artista && !DATO.test(normalizar(artista))) {
      candidatos.push({ titulo: limpiarRotulo(titulo), artista: limpiarRotulo(artista), ordenSeguro: true, seguro: true });
    }
  }
  const laCuerda = deLaCuerda(antes);
  if (laCuerda?.titulo) candidatos.push(laCuerda);
  const dePagina = pistas.tituloPagina ? partir(sinSesion(pistas.tituloPagina)) : null;
  if (dePagina) candidatos.push(dePagina);
  candidatos.push(...partidas.filter((p) => !p.lejos).map((p) => p.c));
  // Título y artista en dos renglones seguidos, justo antes de la canción
  if (sueltas.length >= 2) {
    candidatos.push({ titulo: limpiarRotulo(sueltas[1]!), artista: limpiarRotulo(sueltas[0]!), ordenSeguro: false, seguro: false });
  }
  candidatos.push(...partidas.filter((p) => p.lejos).map((p) => ({ ...p.c, seguro: false })));

  /** A veces se busca al artista y el tema se elige en el sitio: lo buscado no es el título. */
  const buscoArtista =
    !!busqueda &&
    !quien &&
    !candidatos.some((c) => c.ordenSeguro && parecido(c.titulo, busqueda) >= 0.66) &&
    (conocidos.has(normalizar(busqueda)) ||
      [...candidatos, laCuerda].some((c) => c?.ordenSeguro && parecido(c.artista, busqueda) >= 0.75));

  const terminar = (c: Candidato, confirmado: boolean): TituloDeducido => {
    const artista = c.artista || artistaEscrito || (quien && comoLoBuscado(c.titulo) >= 0.66 ? quien : '');
    return {
      titulo: arreglarMayusculas(c.titulo, false),
      artista: arreglarMayusculas(artista, true),
      dudaTitulo: !confirmado && !c.seguro,
      dudaArtista: !artista || (!c.seguro && !conocidos.has(normalizar(artista))),
    };
  };
  /** Con "A - B" no se sabe cuál es el artista: lo decide el cancionero o lo que se buscó. */
  const ordenar = (c: Candidato): Candidato => {
    if (c.ordenSeguro || !c.artista) return c;
    const alReves = { ...c, titulo: c.artista, artista: c.titulo };
    if (conocidos.has(normalizar(c.artista))) return c;
    if (conocidos.has(normalizar(c.titulo))) return alReves;
    if (buscoArtista) return parecido(c.titulo, busqueda) > parecido(c.artista, busqueda) ? alReves : c;
    // Buscado como "Tema - Artista": el orden ya está dicho
    if (tema && quien) return parecido(c.artista, tema) > parecido(c.titulo, tema) ? alReves : c;
    // Se buscaron los dos juntos: no dice cuál es cuál, aunque el artista tenga el nombre más largo
    if (parecido(`${c.titulo} ${c.artista}`, busqueda) >= 0.9) return c;
    // Puede ser el tema, o el artista si se buscó por artista: se da vuelta, pero queda para revisar
    if (parecido(c.artista, busqueda) > Math.max(parecido(c.titulo, busqueda), 0.7)) return { ...alReves, seguro: false };
    return c;
  };

  if (buscoArtista) {
    const suyo = candidatos.map(ordenar).find((c) => parecido(c.artista, busqueda) >= 0.75);
    if (suyo) return terminar(suyo, false);
  } else if (busqueda) {
    let mejor: Candidato | null = null;
    let nota = 0;
    for (const crudo of candidatos) {
      const c = ordenar(crudo);
      const n = Math.max(comoLoBuscado(c.titulo), parecido(`${c.titulo} ${c.artista}`, busqueda));
      if (n > nota) {
        mejor = c;
        nota = n;
      }
    }
    if (mejor && nota >= 0.66) return terminar(mejor, true);

    const i = cercanas.findIndex((l) => comoLoBuscado(limpiarRotulo(l)) >= 0.75);
    if (i >= 0) {
      const artista = quien || laCuerda?.artista ? quien || laCuerda!.artista : i > 0 && !partir(cercanas[i - 1]!) ? limpiarRotulo(cercanas[i - 1]!) : '';
      return terminar({ titulo: limpiarRotulo(cercanas[i]!), artista, ordenSeguro: true, seguro: false }, true);
    }
  }

  // Se copió desde el nombre del artista: lo que hay entre él y la canción no es el título
  const soloArtista = laCuerda && !laCuerda.titulo ? laCuerda.artista : '';
  if (candidatos[0] && !soloArtista) return terminar(ordenar(candidatos[0]), false);

  const suelta = sueltas[0] && !soloArtista ? limpiarRotulo(sueltas[0]) : '';
  const esArtista = conocidos.has(normalizar(suelta)) || (buscoArtista && parecido(suelta, busqueda) >= 0.75);
  const respaldo =
    (!esArtista && suelta) ||
    (!buscoArtista && tema) ||
    (pistas.primeraLetra ?? '').replace(/[,.;:!?…]+$/, '').trim() ||
    'Canción sin título';
  const artista =
    artistaEscrito || soloArtista || (esArtista && suelta) || (buscoArtista && busqueda) || (respaldo === tema && quien) || '';
  return {
    titulo: arreglarMayusculas(respaldo.slice(0, 70), false),
    artista: arreglarMayusculas(artista, true),
    dudaTitulo: true,
    dudaArtista: !artistaEscrito && !soloArtista && !conocidos.has(normalizar(artista)),
  };
}
