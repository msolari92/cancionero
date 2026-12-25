/**
 * "Ajustar a pantalla": prueba cantidades de columnas y busca la letra más grande con la que entra toda la canción.
 * Mide sobre la página real, así el resultado vale para cualquier tipo de letra y pantalla.
 */

export interface LineaDeTab {
  texto: string;
  /** Renglón de acordes que va arriba de la tablatura. */
  esAcorde: boolean;
}

export interface Pedido {
  ancho: number;
  alto: number;
  minimo: number;
  /** Tamaño elegido a mano, o null para ajustar. */
  tam: number | null;
}

export interface Resultado {
  tam: number;
  columnas: number;
  /** Se ve toda la canción sin scroll. */
  entra: boolean;
}

const MAXIMO = 30;
/** Hasta este tamaño se acepta cortar versos largos; más grande, no vale la pena. */
const COMODO = 15;
/** Si hay que usar scroll, letra cómoda pero no enorme: cuanto más se vea sin mover, mejor. */
const MAXIMO_CON_SCROLL = 16;
const TAB_MINIMA = 9;
/** Hasta dónde se achica la letra para no partir una estrofa entre dos columnas. */
const ACHICAR_HASTA = 0.88;
/** Una columna más tiene que agrandar la letra al menos esto. Si no, puede quedar vacía sin que se gane nada. */
const VALE_OTRA_COLUMNA = 1.08;

export const tablaturas = new WeakMap<HTMLElement, LineaDeTab[]>();

let anchoMono = 0;
function anchoDeLetraMono(): number {
  if (!anchoMono) {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.font = '100px monospace';
      anchoMono = ctx.measureText('0000000000').width / 1000;
    }
    anchoMono ||= 0.6;
  }
  return anchoMono;
}

/** Corta la tablatura en tramos que entran, siempre las seis cuerdas juntas y, si se puede, en una barra. */
export function cortarTablatura(lineas: LineaDeTab[], porRenglon: number): LineaDeTab[][] {
  const largo = Math.max(0, ...lineas.map((l) => l.texto.length));
  const cuerda = lineas.find((l) => !l.esAcorde)?.texto ?? '';
  const tramos: LineaDeTab[][] = [];
  let desde = 0;
  while (desde < largo) {
    let hasta = Math.min(largo, desde + porRenglon);
    if (hasta < largo) {
      const barra = cuerda.lastIndexOf('|', hasta - 1);
      if (barra > desde + porRenglon * 0.4) hasta = barra + 1;
    }
    tramos.push(
      lineas
        .map((l) => ({ ...l, texto: l.texto.slice(desde, hasta).trimEnd() }))
        .filter((l) => !l.esAcorde || l.texto.trim()),
    );
    desde = hasta;
  }
  return tramos;
}

function dibujarTablatura(pre: HTMLElement, anchoColumna: number, tam: number): void {
  const lineas = tablaturas.get(pre);
  if (!lineas) return;
  const largo = Math.max(1, ...lineas.map((l) => l.texto.length));
  const letra = anchoDeLetraMono();
  const ideal = tam * 0.86;
  const queEntra = (anchoColumna - 2) / (largo * letra);
  // Antes que achicarla hasta que no se lea, se corta en tramos
  const minima = Math.max(TAB_MINIMA, Math.min(13, tam * 0.62));
  const propio = Math.min(ideal, Math.max(minima, queEntra));
  const porRenglon = Math.max(12, Math.floor((anchoColumna - 2) / (propio * letra)));
  pre.style.fontSize = `${propio}px`;
  const clave = `${porRenglon >= largo ? 'entera' : porRenglon}`;
  if (pre.dataset.corte === clave) return;
  pre.dataset.corte = clave;
  pre.replaceChildren(
    ...cortarTablatura(lineas, porRenglon).map((tramo) => {
      const bloque = document.createElement('span');
      bloque.className = 'tramo';
      tramo.forEach((l, i) => {
        const renglon = document.createElement('span');
        if (l.esAcorde) renglon.className = 'ac-tab';
        renglon.textContent = l.texto + (i < tramo.length - 1 ? '\n' : '');
        bloque.append(renglon);
      });
      return bloque;
    }),
  );
}

export function acomodar(hoja: HTMLElement, p: Pedido): Resultado {
  const estilo = getComputedStyle(hoja);
  const margen = Number.parseFloat(estilo.paddingLeft) + Number.parseFloat(estilo.paddingRight);
  const separacion = Number.parseFloat(estilo.columnGap) || 0;
  const util = p.ancho - margen;
  const tabs = [...hoja.querySelectorAll<HTMLElement>('pre.tab')];
  hoja.classList.remove('juntas');

  const aplicar = (columnas: number, tam: number, conScroll: boolean) => {
    hoja.style.fontSize = `${tam}px`;
    hoja.style.columnCount = String(columnas);
    hoja.style.height = conScroll ? 'auto' : `${p.alto}px`;
    const anchoColumna = (util - separacion * (columnas - 1)) / columnas;
    tabs.forEach((t) => dibujarTablatura(t, anchoColumna, tam));
  };
  const entra = (columnas: number, tam: number): boolean => {
    aplicar(columnas, tam, false);
    return hoja.scrollWidth <= hoja.clientWidth + 1 && hoja.scrollHeight <= hoja.clientHeight + 1;
  };

  // Ancho natural de los versos: sirve para no agrandar tanto que se corten todos
  hoja.style.fontSize = '20px';
  hoja.classList.add('midiendo');
  const anchos = [...hoja.querySelectorAll<HTMLElement>('.linea')].map((l) => l.offsetWidth / 20).sort((a, b) => a - b);
  hoja.classList.remove('midiendo');
  // Un solo renglón larguísimo no tiene que achicar toda la canción
  const casiTodos = anchos[Math.floor((anchos.length - 1) * 0.9)] ?? 10;
  const versoLargo = Math.min(anchos.at(-1) ?? 10, casiTodos * 1.5);
  const sinCortar = (columnas: number) => (util - separacion * (columnas - 1)) / columnas / versoLargo;

  const anchoMinimo = Math.max(190, p.minimo * 15);
  const maxColumnas = p.ancho < 600 ? 1 : Math.min(4, Math.max(1, Math.floor((util + separacion) / (anchoMinimo + separacion))));

  if (p.tam !== null) {
    for (let n = 1; n <= maxColumnas; n++) if (entra(n, p.tam)) return { tam: p.tam, columnas: n, entra: true };
    aplicar(1, p.tam, true);
    return { tam: p.tam, columnas: 1, entra: false };
  }

  /** De menos a más columnas, cada una con la letra más grande que la anterior. */
  const opciones: Resultado[] = [];
  for (let n = 1; n <= maxColumnas; n++) {
    const tope = Math.min(MAXIMO, Math.max(Math.max(COMODO, p.minimo), sinCortar(n)));
    const anterior = opciones.at(-1);
    let bajo: number = anterior ? anterior.tam * VALE_OTRA_COLUMNA : p.minimo;
    if (bajo > tope || !entra(n, bajo)) continue;
    let alto = tope;
    while (alto - bajo > 0.25) {
      const medio = (bajo + alto) / 2;
      if (entra(n, medio)) bajo = medio;
      else alto = medio;
    }
    // Los tamaños enteros se dibujan más parejos
    opciones.push({ tam: bajo >= 18 ? Math.floor(bajo) : Math.floor(bajo * 4) / 4, columnas: n, entra: true });
  }
  const mejor = opciones.at(-1);
  if (mejor) {
    // Si achicando apenas se puede, que ninguna estrofa quede partida entre dos columnas
    const piso = Math.max(p.minimo, mejor.tam * ACHICAR_HASTA);
    /** Sin partir estrofas, la primera puede irse entera a la segunda columna, o entrar todo en una menos. */
    const usaTodas = (columnas: number) => {
      const partes = [...hoja.querySelectorAll('.estrofa')].flatMap((e) => [...e.getClientRects()]);
      const enQue = (caja?: DOMRect) => (caja ? Math.floor((caja.left - hoja.getBoundingClientRect().left) / (p.ancho / columnas)) : 0);
      return enQue(partes[0]) === 0 && enQue(partes.at(-1)) === columnas - 1;
    };
    for (let i = opciones.length - 1; i >= 0 && opciones[i]!.tam >= piso; i--) {
      const { columnas, tam: desde } = opciones[i]!;
      if (columnas === 1) {
        aplicar(1, desde, false);
        return opciones[i]!;
      }
      hoja.classList.add('juntas');
      // Más chica que con menos columnas no tiene sentido: sobraría una columna
      const hasta = Math.max(piso, (opciones[i - 1]?.tam ?? 0) + 0.5);
      for (let tam = desde; tam >= hasta; tam -= 0.5) {
        if (entra(columnas, tam) && usaTodas(columnas)) return { tam, columnas, entra: true };
      }
      hoja.classList.remove('juntas');
    }
    aplicar(mejor.columnas, mejor.tam, false);
    return mejor;
  }
  const tam = Math.max(p.minimo, Math.min(MAXIMO_CON_SCROLL, sinCortar(1)));
  aplicar(1, tam, true);
  return { tam, columnas: 1, entra: false };
}
