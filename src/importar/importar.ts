/** Del texto pegado o compartido a una canción lista para tocar. Siempre por este camino. */
import { leerAcorde } from '../acordes/leerAcorde';
import { escribirCuerpo, leerLinea, type Linea, type Marca } from '../cancion/cuerpo';
import { esTablatura } from '../cancion/cuerpo';
import { leerSeccion } from '../cancion/secciones';
import { marcarComentarios } from './comentarios';
import { deducirTitulo } from './deducirTitulo';
import { detectarLineas, type LineaDetectada } from './detectarLineas';
import { esDescartable, esFin, ubicarCancion } from './limpiarPagina';

export type Duda = 'titulo' | 'artista' | 'acordes' | 'sin-acordes';

export interface Descartado {
  donde: 'antes' | 'medio' | 'despues';
  texto: string;
}

export interface CancionImportada {
  titulo: string;
  artista: string;
  cuerpo: string;
  textoOriginal: string;
  descartado: Descartado[];
  tono: string;
  cejilla: number;
  enlace: string;
  revisar: Duda[];
}

export type Resultado =
  | { tipo: 'vacio' }
  | { tipo: 'enlace'; enlace: string }
  | { tipo: 'cancion'; cancion: CancionImportada; pareceCancion: boolean };

export interface Pistas {
  busqueda?: string;
  tituloPagina?: string;
  enlace?: string;
  artistasConocidos?: string[];
}

const INVISIBLE = '\u200b';
const esDeCifraClub = (lineas: string[]) => lineas.filter((l) => l.startsWith(INVISIBLE)).length >= 4;
const esTrozoDeAcordes = (linea: string) =>
  /^\s*\(?\s*[A-G]/.test(linea) &&
  linea.trim().split(/\s+/).every((p) => leerAcorde(p) || leerAcorde(p.replace(/^\(|\)$/g, '')) || /^[()|]+$/.test(p));

/**
 * En el celular, Cifra Club parte los renglones largos e intercala las mitades: acordes, letra, acordes, letra.
 * Cada renglón verdadero empieza con un carácter invisible; el que no lo tiene es la continuación
 * de uno anterior. Pegadas de nuevo, cada acorde vuelve a su columna original.
 */
function unirPartidos(lineas: string[]): string[] {
  if (!esDeCifraClub(lineas)) return lineas;
  const salida: string[] = [];
  let acordes = -1;
  let letra = -1;
  for (const l of lineas) {
    const contenido = l.replaceAll(INVISIBLE, '');
    const deAcordes = esTrozoDeAcordes(contenido);
    // Las tablaturas y el pie de la página no traen la marca, pero no son la continuación de nada
    if (!l.startsWith(INVISIBLE) && (esTablatura(contenido) || esFin(contenido))) {
      salida.push(contenido);
      acordes = letra = -1;
      continue;
    }
    if (!l.startsWith(INVISIBLE) && contenido.trim()) {
      const destino = deAcordes ? acordes : letra;
      if (destino >= 0) {
        salida[destino] += contenido;
        continue;
      }
    }
    salida.push(contenido);
    const i = salida.length - 1;
    if (!l.startsWith(INVISIBLE)) acordes = letra = -1;
    else if (deAcordes) {
      acordes = i;
      letra = -1;
    } else {
      if (acordes !== i - 1) acordes = -1;
      letra = i;
    }
  }
  return salida;
}

function prepararLineas(crudo: string): string[] {
  const lineas = unirPartidos(crudo.replace(/\r\n?/g, '\n').split('\n'))
    .join('\n')
    // Ultimate Guitar en la PC pega los datos: "Tuning: E A D G B EKey: GCapo: 2nd fret"
    .replace(/([A-G][#b]?m?)(?=(?:Key|Capo): )/g, '$1\n')
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
    .split('\n')
    .map((l) => {
      let salida = '';
      for (const c of l) salida += c === '\t' ? ' '.repeat(8 - (salida.length % 8)) : c;
      return /^[\s\-–—_=*~•·.]{3,}$/.test(salida) ? '' : salida.trimEnd();
    });
  // Algunos sitios copian un renglón vacío entre cada línea: se quita para que el acorde vuelva con su letra
  let pegadas = 0;
  let separadas = 0;
  for (let i = 0; i + 1 < lineas.length; i++) {
    if (!lineas[i]) continue;
    if (lineas[i + 1]) pegadas++;
    else if (lineas[i + 2]) separadas++;
  }
  if (separadas >= 6 && pegadas <= separadas * 0.1) return lineas.filter((l, i) => l || !lineas[i - 1]);
  return lineas;
}

function soloEnlace(texto: string): string | null {
  const m = /https?:\/\/[^\s"”]+/.exec(texto);
  if (!m) return null;
  const resto = texto.replace(m[0], '').trim();
  return resto.length <= 160 && resto.split('\n').length <= 2 ? m[0] : null;
}

const CORCHETES = /\[([^[\]]{1,24})\]/g;

/** Texto con los acordes ya entre corchetes: ChordPro o copiado de un sitio que los muestra así. */
function tieneAcordesEntreCorchetes(lineas: string[]): boolean {
  return lineas.filter((l) => [...l.matchAll(CORCHETES)].some((m) => leerAcorde(m[1]!.trim()))).length >= 2;
}

interface Leido {
  lineas: LineaDetectada[];
  titulo: string;
  artista: string;
  tono: string;
  cejilla: number;
}

function leerConCorchetes(crudas: string[]): Leido {
  const r: Leido = { lineas: [], titulo: '', artista: '', tono: '', cejilla: 0 };
  const seccion = (texto: string) => r.lineas.push({ tipo: 'seccion', texto, marcas: [], dudosa: false });
  for (const cruda of crudas) {
    const orden = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(cruda);
    if (orden) {
      const nombre = orden[1]!.toLowerCase();
      const valor = orden[2] ?? '';
      if (/^(?:title|t)$/.test(nombre)) r.titulo = valor;
      else if (/^(?:artist|subtitle|st)$/.test(nombre)) r.artista ||= valor;
      else if (nombre === 'key') r.tono = valor;
      else if (nombre === 'capo') r.cejilla = Number.parseInt(valor, 10) || 0;
      else if (/^(?:soc|start_of_chorus)$/.test(nombre)) seccion(valor || 'Estribillo');
      else if (/^(?:sov|start_of_verse)$/.test(nombre)) seccion(valor || 'Estrofa');
      else if (/^(?:sob|start_of_bridge)$/.test(nombre)) seccion(valor || 'Puente');
      else if (/^(?:c|comment|ci)$/.test(nombre) && valor) seccion(leerSeccion(valor)?.nombre ?? valor);
      else if (leerSeccion(nombre)) seccion(leerSeccion(nombre)!.nombre);
      continue;
    }
    const s = leerSeccion(cruda);
    if (s && !s.resto) {
      seccion(s.nombre);
      continue;
    }
    if (s?.separada) seccion(s.nombre);
    // Un corchete que no es acorde ni repetición es texto común
    const limpia = (s?.separada ? s.resto : cruda).replace(/\[([^[\]]*)\]/g, (todo, a: string) =>
      leerAcorde(a.trim()) || /^x ?\d+$/i.test(a.trim()) ? todo : `(${a})`,
    );
    const l = leerLinea(limpia);
    if (l.tipo === 'acordes') {
      // "[Lam]    [FA]" con la letra abajo: se trata como un renglón de acordes común
      const marcas = [...limpia.matchAll(CORCHETES)].map((m) => ({ col: m.index, texto: m[1]!.trim() }));
      const texto = limpia.replace(CORCHETES, (_, a: string) => a.trim().padEnd(a.length + 2));
      r.lineas.push({ tipo: 'acordes', texto, marcas, dudosa: false });
    } else {
      r.lineas.push({
        tipo: l.tipo,
        texto: 'texto' in l ? l.texto : '',
        marcas: 'marcas' in l ? l.marcas : [],
        dudosa: false,
      });
    }
  }
  return r;
}

const SOLO_SIGNOS = /^[()|\-–—:./~>*%,+…→\s]+$/;
const sinCorchetes = (t: string) => t.replace(/[[{]/g, '(').replace(/[\]}]/g, ')');

/** Saca la sangría común a los acordes y la letra, sin cambiar dónde cae cada acorde. */
function sinSangria<T extends { texto: string; marcas: Marca[] }>(l: T): T {
  const propia = l.texto.trim() ? /^ */.exec(l.texto)![0].length : Number.POSITIVE_INFINITY;
  const n = Math.min(propia, ...l.marcas.map((m) => m.col));
  if (!Number.isFinite(n) || n === 0) return l;
  return { ...l, texto: l.texto.slice(n), marcas: l.marcas.map((m) => ({ ...m, col: m.col - n })) };
}

/** Pone cada renglón de acordes sobre la letra que tiene debajo. */
function unir(lineas: LineaDetectada[]): Linea[] {
  const salida: Linea[] = [];
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]!;
    switch (l.tipo) {
      case 'vacia':
        salida.push({ tipo: 'vacia' });
        break;
      case 'tab':
        salida.push({ tipo: 'tab', texto: l.texto });
        break;
      case 'comentario':
        salida.push({ tipo: 'comentario', texto: sinCorchetes(l.texto.trim()) });
        break;
      case 'seccion':
        salida.push({ tipo: 'seccion', texto: sinCorchetes(l.texto) });
        break;
      case 'letra':
        salida.push(sinSangria({ tipo: 'letra', texto: sinCorchetes(l.texto), marcas: l.marcas }));
        break;
      case 'acordes': {
        const letra = lineas[i + 1];
        if (letra?.tipo === 'letra' && !letra.marcas.length) {
          const marcas = l.marcas
            .filter((m) => !SOLO_SIGNOS.test(m.texto))
            .map((m) => ({ ...m, texto: sinCorchetes(m.texto) }));
          salida.push(sinSangria({ tipo: 'letra', texto: sinCorchetes(letra.texto), marcas }));
          i++;
          break;
        }
        // Sin letra debajo: los acordes son marcas y lo demás ("|", "x2") queda como texto
        const marcas = l.marcas.filter((m) => leerAcorde(m.texto));
        let texto = l.texto;
        for (const m of marcas) {
          texto = texto.slice(0, m.col) + ' '.repeat(m.texto.length) + texto.slice(m.col + m.texto.length);
        }
        texto = sinCorchetes(texto)
          .replace(/(^|\s)[(),]+(?=\s|$)/g, (t) => ' '.repeat(t.length))
          .trimEnd();
        const solos: Linea = { tipo: 'acordes', texto, marcas };
        // Sobre una tablatura, la columna exacta importa
        salida.push(letra?.tipo === 'tab' ? solos : sinSangria(solos));
        break;
      }
      case 'diagrama':
        break;
    }
  }
  return salida;
}

const TONO = /^(?:tono|tonalidad|tom|key)(?: original)?\s*[:=-]?\s*([A-Za-z#♯♭]+)?(?:\s*[(,].*)?$/i;
const CEJILLA = /\b(?:cejilla|cejuela|capo(?:traste)?)\b\D{0,24}(\d{1,2})/i;
const SIN_CEJILLA = /^(?:sin (?:cejilla|capo)|no capo|capo\s*:?\s*no)\b/i;

interface Dato {
  tono: string;
  cejilla: number;
}

function leerDato(l: LineaDetectada, siguiente: LineaDetectada | undefined): Dato | null {
  const t = l.texto.trim();
  if ((l.tipo !== 'letra' && l.tipo !== 'comentario') || l.marcas.length || t.length > 70) return null;
  const dato: Dato = { tono: '', cejilla: 0 };
  let hay = SIN_CEJILLA.test(t);
  const tono = TONO.exec(t);
  if (tono?.[1] && leerAcorde(tono[1])) {
    dato.tono = tono[1];
    hay = true;
  } else if (tono && !tono[1] && siguiente?.marcas.length === 1) dato.tono = siguiente.marcas[0]!.texto;
  const cejilla = CEJILLA.exec(t);
  if (cejilla && Number(cejilla[1]) <= 12 && t.split(/\s+/).length <= 9) {
    dato.cejilla = Number(cejilla[1]);
    hay = true;
  }
  return hay || dato.tono ? dato : null;
}

export function importar(crudo: string, pistas: Pistas = {}): Resultado {
  if (!crudo.trim()) return { tipo: 'vacio' };
  let texto = crudo;
  let enlace = pistas.enlace?.trim() ?? '';

  // Chrome comparte lo seleccionado entre comillas y con el enlace al final
  const compartido = /^\s*["“]([\s\S]+)["”]\s*(https?:\/\/\S+)\s*$/.exec(texto);
  if (compartido) {
    texto = compartido[1]!;
    enlace ||= compartido[2]!;
  }
  const unico = soloEnlace(texto);
  if (unico) return { tipo: 'enlace', enlace: unico };
  enlace ||= /\n\s*(https?:\/\/\S+)\s*$/.exec(texto)?.[1] ?? '';
  enlace = enlace.replace(/#:~:text=.*$/, '');

  const crudas = prepararLineas(texto);
  const leido: Leido = tieneAcordesEntreCorchetes(crudas)
    ? leerConCorchetes(crudas)
    : { lineas: detectarLineas(crudas), titulo: '', artista: '', tono: '', cejilla: 0 };
  const lineas = marcarComentarios(leido.lineas);
  // La letra que ya trae sus acordes encima cuenta como acordes para ubicar la canción
  const paraUbicar = lineas.map((l) => (l.tipo === 'letra' && l.marcas.length ? { ...l, tipo: 'acordes' as const } : l));
  const lugar = ubicarCancion(paraUbicar, pistas.busqueda) ?? { inicio: 0, fin: lineas.length - 1, conAcordes: false };

  let { tono, cejilla } = leido;
  const medio: string[] = [];
  const propias: LineaDetectada[] = [];
  lineas.forEach((l, i) => {
    const dato = i <= lugar.fin + 3 ? leerDato(l, lineas[i + 1]) : null;
    tono ||= dato?.tono ?? '';
    cejilla ||= dato?.cejilla ?? 0;
    if (i < lugar.inicio || i > lugar.fin) return;
    const esLetraDeAcordes = i > lugar.inicio && lineas[i - 1]!.tipo === 'acordes';
    const sobra = l.tipo === 'letra' && !l.marcas.length && !esLetraDeAcordes && esDescartable(l.texto);
    if (l.tipo === 'diagrama' || dato || sobra) medio.push(l.texto);
    else propias.push(l);
  });

  const trozo = (desde: number, hasta: number) =>
    lineas.slice(desde, hasta).map((l) => l.texto).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const antes = trozo(0, lugar.inicio);
  const despues = trozo(lugar.fin + 1, lineas.length);
  const descartado: Descartado[] = [];
  if (antes) descartado.push({ donde: 'antes', texto: antes });
  if (medio.length) descartado.push({ donde: 'medio', texto: medio.join('\n') });
  if (despues) descartado.push({ donde: 'despues', texto: despues });

  const unidas = unir(propias);
  const cuerpo = escribirCuerpo(unidas);
  if (!cuerpo.trim()) return { tipo: 'vacio' };

  const letras = unidas.flatMap((l) => (l.tipo === 'letra' && l.texto.trim() ? [l.texto.trim()] : []));
  const nombre = deducirTitulo({
    ...pistas,
    antes: antes.split('\n'),
    primeraLetra: letras.find((t) => t.length > 2),
    esCifraClub: esDeCifraClub(texto.split('\n')),
  });
  if (leido.titulo) {
    nombre.titulo = leido.titulo;
    nombre.dudaTitulo = false;
  }
  if (leido.artista) {
    nombre.artista = leido.artista;
    nombre.dudaArtista = false;
  }

  const conAcordes = unidas.filter((l) => l.tipo === 'tab' || ('marcas' in l && l.marcas.length > 0)).length;
  const revisar: Duda[] = [];
  if (nombre.dudaTitulo) revisar.push('titulo');
  if (nombre.dudaArtista) revisar.push('artista');
  if (!conAcordes) revisar.push('sin-acordes');
  else if (propias.some((l) => l.dudosa)) revisar.push('acordes');

  return {
    tipo: 'cancion',
    pareceCancion: conAcordes >= 2 || (conAcordes === 1 && letras.length > 0) || (conAcordes === 0 && letras.length >= 4),
    cancion: {
      titulo: nombre.titulo,
      artista: nombre.artista,
      cuerpo,
      textoOriginal: crudo,
      descartado,
      tono,
      cejilla,
      enlace,
      revisar,
    },
  };
}

/**
 * Lo escrito en el editor. Lo que ya tiene corchetes o llaves se respeta tal cual;
 * si se pegó una estrofa con los acordes en el renglón de arriba, se pasa al formato con corchetes.
 */
export function leerEditado(texto: string): string {
  const salida: Linea[] = [];
  let sueltas: string[] = [];
  const cerrar = () => {
    if (sueltas.length) salida.push(...unir(detectarLineas(sueltas)));
    sueltas = [];
  };
  for (const cruda of prepararLineas(texto)) {
    if (/\[[^[\]]+\]|\{[^{}]+\}|^\s*>/.test(cruda)) {
      cerrar();
      salida.push(leerLinea(cruda));
    } else sueltas.push(cruda);
  }
  cerrar();
  return escribirCuerpo(salida);
}
