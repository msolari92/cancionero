/** Encuentra la canción dentro de una página entera pegada: menús, avisos, comentarios, otras canciones. */
import { leerAcorde } from '../acordes/leerAcorde';
import { normalizar, parecido } from '../util/texto';
import type { LineaDetectada } from './detectarLineas';

/** Después de esto ya no hay canción. Tienen que ser frases que nadie cantaría. */
const FIN = new RegExp(
  [
    '^(?:\\d+ )?(?:comentarios?|comments?)(?: \\d+)?$',
    '^(?:ver|todos los|dejar?|deja tu|escribi|escribe|agregar|enviar) (?:un |tu |los )?comentarios?',
    '^(?:responder|reply|denunciar|reportar)$',
    '(?:canciones|acordes|temas|tabs|videos?) (?:relacionad|similar|recomendad)',
    '^(?:mas|otras|otros) (?:canciones|temas|acordes|tabs|versiones)\\b',
    '(?:canciones|acordes|temas|artistas|tabs) mas (?:tocad|popular|buscad|vist|escuchad)',
    '^(?:tambien )?te pueden? (?:interesar|gustar)$',
    'copyright', 'todos los derechos reservados', 'all rights reserved', 'politica de privacidad', 'privacy policy',
    'terminos (?:y condiciones|de uso|de servicio)', 'related (?:songs|tabs|artists)', '^more (?:songs|versions|tabs)',
    '^please rate this tab$', '^(?:composicion|composicao) ', '^esta informacion es incorrecta$',
    '^acordes (?:usados|utilizados)', '^(?:publicado|enviado|subido|transcrito) por\\b',
  ].join('|'),
);

/** Ruido que puede aparecer en cualquier parte, también en el medio de la canción. */
const RUIDO = new RegExp(
  [
    '^https? ', '^www ', '^(?:ir al contenido|skip to content|pular para o conteudo)$', '^x$', '\\bcookies\\b', '^inicia(?:r)? sesion', '^registr(?:arse|ate)', '^crear (?:una )?cuenta',
    '^olvidaste tu contrasena', '^suscri(?:bite|bete|birse)',
    '^(?:publicidad|anuncio|advertisement|continua despues de la publicidad)$', '^cerrar (?:el |la )?(?:anuncio|publicidad)',
    '^(?:descarga|baja|descargar|bajate) (?:la|nuestra) app', 'app store', 'google play',
    '^(?:seguinos|siguenos|compartir|compartilo) en\\b', '^(?:facebook|twitter|instagram|whatsapp|youtube|telegram|pinterest)$',
    '^(?:log ?in|sign (?:up|in))$', '^\\d[\\d .,]* (?:visitas|vistas|votos|reproducciones|views)$',
    '^(?:calificar|valoracion|puntuacion)\\b', '^hace \\d+ (?:segundos?|minutos?|horas?|dias?|semanas?|mes|meses|anos?)$',
    '^(?:corregir|editar|imprimir|descargar) (?:esta |la )?(?:cancion|cifra|acordes|pdf)',
  ].join('|'),
);

const MENU = new Set(
  (
    'inicio|home|buscar|menu|canciones|artistas|acordes|letra|letras|letra y acordes|tablatura|tablaturas|tab|tabs|bajo|' +
    'bateria|piano|ukelele|ukulele|guitarra|teclado|cavaquinho|imprimir|compartir|favoritos|favorito|guardar|editar|corregir|' +
    'enviar|cancelar|cerrar|aceptar|transportar|transponer|tono|autoscroll|auto scroll|desplazamiento|velocidad|' +
    'tamano de letra|tamano|siguiente|anterior|metronomo|afinador|video|videos|simplificar|simplificada|me gusta|ayuda|' +
    'contacto|herramientas|opciones|ver mas|ver menos|ver todo|ver todos|generos|academia|foro|noticias|entrar|principal|' +
    'version|versiones|dificultad|restaurar|sostenidos|bemoles|aa|chords|lyrics|guitar|bass|drums|print|share|save|search|' +
    'songs|artists|font size|chordify|listen|pdf|transpose|add to favorites|repertorio|agregar al repertorio|anadir a favoritos|agregar a favoritos|' +
    'versiones del artista|historial|versiones del artista historial|mostrar ocultar menu|desfile automatico|diagramas de acordes|cambio de tono|cifrado ingles latino|formato del texto'
  ).split('|'),
);

export function esFin(texto: string): boolean {
  return texto.includes('©') || FIN.test(normalizar(texto));
}

export function esRuido(texto: string): boolean {
  const n = normalizar(texto);
  return RUIDO.test(n) || MENU.has(n) || (!n && texto.trim().length > 0);
}

export const esDescartable = (texto: string) => esFin(texto) || esRuido(texto);

interface Parrafo {
  desde: number;
  hasta: number;
}

function parrafos(lineas: LineaDetectada[], desde: number): Parrafo[] {
  const salida: Parrafo[] = [];
  let inicio = -1;
  for (let i = desde; i <= lineas.length; i++) {
    const llena = i < lineas.length && lineas[i]!.tipo !== 'vacia';
    if (llena && inicio < 0) inicio = i;
    if (!llena && inicio >= 0) {
      salida.push({ desde: inicio, hasta: i - 1 });
      inicio = -1;
    }
  }
  return salida;
}

/** ¿Este párrafo parece una estrofa? Descarta menús (muy cortos) y textos corridos (muy largos). */
function pareceLetra(lineas: LineaDetectada[], p: Parrafo, minimo: number): boolean {
  const grupo = lineas.slice(p.desde, p.hasta + 1).filter((l) => l.tipo === 'letra');
  if (grupo.length < minimo) return false;
  const palabras = grupo.map((l) => l.texto.trim().split(/\s+/).length);
  const promedio = palabras.reduce((a, b) => a + b, 0) / grupo.length;
  return promedio >= 3.4 && promedio <= 13 && grupo.every((l) => l.texto.trim().length <= 110 && !esDescartable(l.texto));
}

/**
 * Versos cortos ("sin mar", "y nada más,"): a diferencia de un menú o una lista de canciones,
 * muchos empiezan en minúscula o terminan con coma o punto.
 */
function sonVersosCortos(lineas: LineaDetectada[], p: Parrafo): boolean {
  const grupo = lineas.slice(p.desde, p.hasta + 1).flatMap((l) => (l.tipo === 'letra' ? [l.texto.trim()] : []));
  if (grupo.length < 3 || grupo.some((t) => t.length > 60 || esDescartable(t))) return false;
  const palabras = grupo.reduce((s, t) => s + t.split(/\s+/).length, 0);
  const deVerso = grupo.filter((t) => /^[^\p{L}]*\p{Ll}/u.test(t) || /[,;.…!?]$/.test(t)).length;
  return palabras / grupo.length >= 1.8 && deVerso / grupo.length >= 0.3;
}

/** La letra puede seguir acá. */
function sigue(l: LineaDetectada): boolean {
  return (
    l.tipo === 'seccion' ||
    l.tipo === 'comentario' ||
    (l.tipo === 'letra' && !esDescartable(l.texto) && l.texto.trim().length <= 110)
  );
}

/** Un párrafo que es la explicación de quien pasó los acordes. Puede traer un dato suelto, como el tono. */
function esComentario(lineas: LineaDetectada[], p: Parrafo): boolean {
  const grupo = lineas.slice(p.desde, p.hasta + 1);
  const comentarios = grupo.filter((l) => l.tipo === 'comentario').length;
  return comentarios > 0 && comentarios >= grupo.length - 1 && grupo.every((l) => l.tipo === 'comentario' || l.tipo === 'letra');
}

export interface Ubicacion {
  inicio: number;
  fin: number;
  conAcordes: boolean;
}

/** Listas de acordes sueltos, uno por renglón: son el diccionario de la página, no la canción. */
function acordesDeDiccionario(lineas: LineaDetectada[]): Set<number> {
  const suelta = lineas.map(
    (l, i) =>
      l.tipo === 'acordes' &&
      l.marcas.length === 1 &&
      !!leerAcorde(l.texto.trim()) &&
      (lineas[i + 1]?.tipo !== 'letra' || esRuido(lineas[i + 1]!.texto)),
  );
  const ignoradas = new Set<number>();
  for (let i = 0; i < lineas.length; i++) {
    if (!suelta[i]) continue;
    const grupo: number[] = [];
    let j = i;
    for (; j < lineas.length && (suelta[j] || lineas[j]!.tipo === 'vacia'); j++) if (suelta[j]) grupo.push(j);
    let previa = i - 1;
    while (previa >= 0 && lineas[previa]!.tipo === 'vacia') previa--;
    const conRotulo = /^(?:chords|acordes)\b/.test(normalizar(lineas[previa]?.texto ?? ''));
    if ((grupo.length >= 3 || conRotulo) && lineas[previa]?.tipo !== 'seccion') grupo.forEach((g) => ignoradas.add(g));
    i = j - 1;
  }
  return ignoradas;
}

export function ubicarCancion(lineas: LineaDetectada[], busqueda = ''): Ubicacion | null {
  const ignoradas = acordesDeDiccionario(lineas);
  const nucleo = lineas.flatMap((l, i) => ((l.tipo === 'acordes' || l.tipo === 'tab') && !ignoradas.has(i) ? [i] : []));
  if (!nucleo.length) return ubicarSoloLetra(lineas);

  // La página puede traer más de una canción o acordes en los comentarios: se arman grupos y gana el mejor
  const grupos: number[][] = [[nucleo[0]!]];
  for (let k = 1; k < nucleo.length; k++) {
    const a = nucleo[k - 1]!;
    const b = nucleo[k]!;
    // La línea pegada debajo de los acordes es su letra, diga lo que diga
    const desde = lineas[a]!.tipo === 'acordes' ? a + 2 : a + 1;
    const medio = lineas.slice(desde, b).filter((l) => l.tipo !== 'vacia');
    const deTexto = medio.filter((l) => l.tipo === 'letra');
    const corte = medio.length > 28 || deTexto.some((l) => esFin(l.texto)) || deTexto.filter((l) => esRuido(l.texto)).length >= 4;
    if (corte) grupos.push([b]);
    else grupos[grupos.length - 1]!.push(b);
  }
  const valor = (g: number[]) => {
    let v = 0;
    for (const i of g) v += lineas[i]!.tipo === 'tab' ? 0.5 : lineas[i + 1]?.tipo === 'letra' ? 3 : 1;
    if (busqueda) {
      const cerca = lineas.slice(Math.max(0, g[0]! - 14), g[0]).filter((l) => l.tipo === 'letra');
      // Si el título buscado está justo arriba y es una canción de verdad, gana aunque sea más corta
      if (cerca.some((l) => parecido(l.texto, busqueda) >= 0.75)) v += v >= 6 ? 1000 : 4;
    }
    return v;
  };
  const elegido = grupos.reduce((mejor, g) => (valor(g) > valor(mejor) ? g : mejor));

  let inicio = elegido[0]!;
  let fin = elegido[elegido.length - 1]!;
  if (lineas[fin]!.tipo === 'acordes' && lineas[fin + 1]?.tipo === 'letra') fin++;

  inicio = extenderArriba(lineas, inicio);
  fin = extenderAbajo(lineas, fin, inicio);
  while (fin > inicio && lineas[fin]!.tipo === 'seccion') fin--;
  return { inicio, fin, conAcordes: true };
}

/** Suma las secciones y las estrofas sin acordes que están justo antes. */
function extenderArriba(lineas: LineaDetectada[], desde: number): number {
  let inicio = desde;
  let i = desde - 1;
  for (;;) {
    while (i >= 0 && lineas[i]!.tipo === 'vacia') i--;
    if (i < 0) return inicio;
    const hasta = i;
    while (i > 0 && lineas[i - 1]!.tipo !== 'vacia') i--;
    const seccion = lineas.findIndex((l, n) => n >= i && n <= hasta && l.tipo === 'seccion');
    if (esComentario(lineas, { desde: i, hasta })) inicio = i;
    else if (seccion >= 0) {
      inicio = seccion;
      if (seccion > i) return inicio;
    } else if (pareceLetra(lineas, { desde: i, hasta }, 3)) inicio = i;
    else return inicio;
    i--;
  }
}

/** Casi todas sus palabras ya están en la letra: es una parte que se repite, aunque esté cortada en renglones cortos. */
function repiteLetra(lineas: LineaDetectada[], p: Parrafo, letra: Set<string>): boolean {
  const grupo = lineas.slice(p.desde, p.hasta + 1);
  if (grupo.length < 2 || grupo.some((l) => l.tipo !== 'letra' || esDescartable(l.texto))) return false;
  const palabras = grupo.flatMap((l) => normalizar(l.texto).split(' ').filter(Boolean));
  return palabras.length >= 6 && palabras.filter((w) => letra.has(w)).length >= palabras.length * 0.7;
}

/** Suma el resto de la estrofa y las estrofas finales sin acordes. */
function extenderAbajo(lineas: LineaDetectada[], desde: number, inicio: number): number {
  let fin = desde;
  const letraHastaAca = () =>
    new Set(lineas.slice(inicio, fin + 1).flatMap((l) => (l.tipo === 'letra' ? normalizar(l.texto).split(' ').filter(Boolean) : [])));
  while (fin + 1 < lineas.length && sigue(lineas[fin + 1]!)) fin++;
  for (const p of parrafos(lineas, fin + 1)) {
    // Un aviso entre estrofas se saltea
    const grupo = lineas.slice(p.desde, p.hasta + 1);
    if (grupo.length <= 3 && grupo.every((l) => l.tipo === 'letra' && esRuido(l.texto) && !esFin(l.texto))) continue;
    const corte = lineas.findIndex((l, i) => i >= p.desde && i <= p.hasta && !sigue(l));
    const hasta = corte < 0 ? p.hasta : corte - 1;
    if (hasta < p.desde) break;
    const propio = { desde: p.desde, hasta };
    const esLetra =
      lineas[p.desde]!.tipo === 'seccion' ||
      lineas[p.desde]!.tipo === 'comentario' ||
      pareceLetra(lineas, propio, 2) ||
      sonVersosCortos(lineas, propio) ||
      repiteLetra(lineas, propio, letraHastaAca());
    if (!esLetra) break;
    fin = hasta;
    if (corte >= 0) break;
  }
  return fin;
}

function ubicarSoloLetra(lineas: LineaDetectada[]): Ubicacion | null {
  const buenos: Parrafo[] = [];
  for (const p of parrafos(lineas, 0)) {
    const corte = lineas.findIndex((l, i) => i >= p.desde && i <= p.hasta && esFin(l.texto));
    const hasta = corte < 0 ? p.hasta : corte - 1;
    if (hasta >= p.desde && pareceLetra(lineas, { desde: p.desde, hasta }, 2)) buenos.push({ desde: p.desde, hasta });
    if (corte >= 0 && buenos.length) break;
  }
  if (!buenos.length) return null;
  return { inicio: buenos[0]!.desde, fin: buenos[buenos.length - 1]!.hasta, conAcordes: false };
}
