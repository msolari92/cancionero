import { beforeEach, describe, expect, it } from 'vitest';
import { cancion, Dispositivo, NubeDePrueba, tranquilos } from './nubeDePrueba';

let nube: NubeDePrueba;
let celular: Dispositivo;
let tablet: Dispositivo;

beforeEach(() => {
  nube = new NubeDePrueba();
  celular = new Dispositivo(nube);
  tablet = new Dispositivo(nube);
});
const conectar = async () => {
  celular.sinc.conectar();
  await tranquilos(celular);
  tablet.sinc.conectar();
  await tranquilos(celular, tablet);
};
/** Una canción que ya está en los dos. */
const compartida = async (cuerpo = '[Am]Luna de cartón') => {
  const c = cancion('Luna de cartón', cuerpo);
  celular.lista.set(c.id, c);
  await conectar();
  return c.id;
};

describe('primera vez', () => {
  it('lo que ya estaba en cada dispositivo termina en los dos', async () => {
    for (let i = 0; i < 25; i++) celular.agregar(cancion(`Del celular ${i}`, `[Am]letra ${i}`));
    tablet.agregar(cancion('De la tablet', '[C]otra'));
    await conectar();
    expect(celular.lista.size).toBe(26);
    expect(tablet.ver).toEqual(celular.ver);
    expect([celular.estado, tablet.estado]).toEqual(Array(2).fill({ fase: 'al-dia', pendientes: 0, rechazadas: 0 }));
  });

  it('la misma canción traída en los dos queda una sola, sin perder la estrella ni las notas', async () => {
    celular.agregar(cancion('Luna de cartón', '[Am]Luna', { favorita: true }));
    tablet.agregar(cancion('LUNA DE CARTON', '[Am]Luna', { artista: '', notas: 'púa suave', tocada: 77 }));
    await conectar();
    for (const d of [celular, tablet]) {
      expect(d.ver).toEqual(['Luna de cartón|[Am]Luna']);
      expect([...d.lista.values()][0]).toMatchObject({ favorita: true, notas: 'púa suave', artista: 'Los Inventados' });
    }
    expect([...tablet.lista.values()][0]!.tocada).toBe(77);
    expect([...celular.lista.values()][0]!.tocada).toBe(0);
  });

  it('el mismo tema con otros acordes queda como dos versiones del mismo grupo', async () => {
    celular.agregar(cancion('Luna de cartón', '[Am]Luna'));
    tablet.agregar(cancion('Luna de cartón', '[Em]Luna'));
    await conectar();
    expect(celular.ver).toEqual(['Luna de cartón|[Am]Luna', 'Luna de cartón|[Em]Luna']);
    expect(tablet.ver).toEqual(celular.ver);
    for (const d of [celular, tablet]) expect(new Set([...d.lista.values()].map((c) => c.grupoVersion)).size).toBe(1);
  });

  it('al reabrir no se vuelve a subir nada', async () => {
    await compartida();
    const antes = nube.escrituras;
    celular.reabrir();
    tablet.reabrir();
    await tranquilos(celular, tablet);
    expect(nube.escrituras).toBe(antes);
  });
});

describe('cambios', () => {
  it('una corrección llega sola al otro, y tocarla no cuenta como cambio', async () => {
    const id = await compartida();
    celular.cambiar(id, { cuerpo: '[Am]Luna [F]de cartón', cejilla: 2 });
    await tranquilos(celular, tablet);
    expect(tablet.lista.get(id)).toMatchObject({ cuerpo: '[Am]Luna [F]de cartón', cejilla: 2 });
    const antes = nube.escrituras;
    celular.agregar({ ...celular.lista.get(id)!, tocada: 999 });
    await tranquilos(celular, tablet);
    expect(nube.escrituras).toBe(antes);
    expect(tablet.lista.get(id)!.tocada).toBe(0);
  });

  it('sin señal se guarda igual, avisa y sube al volver', async () => {
    const id = await compartida();
    celular.cortar();
    celular.cambiar(id, { favorita: true });
    celular.agregar(cancion('Nueva', '[C]nueva'));
    await tranquilos(celular, tablet);
    expect(celular.estado).toMatchObject({ fase: 'sin-conexion', pendientes: 2 });
    expect(tablet.lista.size).toBe(1);
    celular.volver();
    await tranquilos(celular, tablet);
    expect(tablet.lista.size).toBe(2);
    expect(tablet.lista.get(id)!.favorita).toBe(true);
    expect(celular.estado).toMatchObject({ fase: 'al-dia', pendientes: 0 });
  });

  it('lo que quedó sin subir se sube aunque se haya cerrado la app', async () => {
    const id = await compartida();
    celular.cortar();
    celular.cambiar(id, { tono: 'Am' });
    await tranquilos(celular);
    celular.conectado = true;
    celular.reabrir();
    await tranquilos(celular, tablet);
    expect(tablet.lista.get(id)!.tono).toBe('Am');
  });
});

describe('la misma canción en dos dispositivos sin señal', () => {
  const separados = async (enCelular: object, enTablet: object) => {
    const id = await compartida();
    celular.cortar();
    tablet.cortar();
    celular.cambiar(id, enCelular);
    tablet.cambiar(id, enTablet);
    await tranquilos(celular, tablet);
    celular.volver();
    await tranquilos(celular, tablet);
    tablet.volver();
    await tranquilos(celular, tablet);
    expect(tablet.ver).toEqual(celular.ver);
    expect([celular.estado!.pendientes, tablet.estado!.pendientes]).toEqual([0, 0]);
    return id;
  };

  it('si los dos tocaron la letra, quedan las dos versiones y avisa', async () => {
    const id = await separados({ cuerpo: '[Am]del celular' }, { cuerpo: '[Am]de la tablet' });
    expect(celular.ver).toEqual(['Luna de cartón|[Am]de la tablet', 'Luna de cartón|[Am]del celular']);
    expect(new Set([...celular.lista.values()].map((c) => c.grupoVersion))).toEqual(new Set([id]));
    expect(tablet.avisos).toEqual(['Luna de cartón']);
  });

  it('si tocaron cosas distintas, se juntan', async () => {
    const id = await separados({ cuerpo: '[Am]corregida' }, { favorita: true, notas: 'rasgueo lento' });
    expect(celular.lista.size).toBe(1);
    expect(celular.lista.get(id)).toMatchObject({ cuerpo: '[Am]corregida', favorita: true, notas: 'rasgueo lento' });
    expect(tablet.avisos).toEqual([]);
  });

  it('si los dos anotaron algo, quedan las dos notas', async () => {
    const id = await separados({ notas: 'una' }, { notas: 'otra' });
    expect(celular.lista.get(id)!.notas).toBe('una\n\notra');
  });

  it('el rasgueo y la versión preferida pasan al otro, y manda la última elegida', async () => {
    const id = await separados({ rasgueo: '↓ ↓↑', preferida: 100 }, { preferida: 200 });
    expect(celular.lista.get(id)).toMatchObject({ rasgueo: '↓ ↓↑', preferida: 200 });
  });

  it('si hicieron el mismo cambio, no se duplica', async () => {
    await separados({ cuerpo: '[Am]igual' }, { cuerpo: '[Am]igual' });
    expect(celular.ver).toEqual(['Luna de cartón|[Am]igual']);
  });

  it('una corrección le gana a mandarla a la papelera', async () => {
    await separados({ borrada: 5 }, { cuerpo: '[Am]corregida' });
    expect(celular.ver).toEqual(['Luna de cartón|[Am]corregida']);
  });
});

describe('borrar', () => {
  it('la papelera y recuperar pasan al otro', async () => {
    const id = await compartida();
    celular.cambiar(id, { borrada: 5 });
    await tranquilos(celular, tablet);
    expect(tablet.lista.get(id)!.borrada).toBe(5);
    tablet.cambiar(id, { borrada: null });
    await tranquilos(celular, tablet);
    expect(celular.lista.get(id)!.borrada).toBeNull();
  });

  it('borrar para siempre la saca de los dos y no vuelve', async () => {
    const id = await compartida();
    celular.cortar();
    celular.borrarParaSiempre(id);
    await tranquilos(celular);
    expect(celular.estado!.pendientes).toBe(1);
    celular.volver();
    await tranquilos(celular, tablet);
    celular.reabrir();
    tablet.reabrir();
    await tranquilos(celular, tablet);
    expect([celular.lista.size, tablet.lista.size]).toEqual([0, 0]);
    expect(nube.docs.get(id)!.contenido).toBeNull();
  });

  it('si en el otro se corrigió mientras tanto, no se pierde la corrección', async () => {
    const id = await compartida();
    celular.cortar();
    tablet.cambiar(id, { cuerpo: '[Am]corregida' });
    celular.borrarParaSiempre(id);
    await tranquilos(celular, tablet);
    celular.volver();
    await tranquilos(celular, tablet);
    expect(celular.ver).toEqual(['Luna de cartón|[Am]corregida']);
    expect(tablet.ver).toEqual(celular.ver);
  });

  it('una corrección sin subir le gana a un borrado para siempre', async () => {
    const id = await compartida();
    tablet.cortar();
    tablet.cambiar(id, { cuerpo: '[Am]corregida' });
    celular.borrarParaSiempre(id);
    await tranquilos(celular, tablet);
    tablet.volver();
    await tranquilos(celular, tablet);
    expect(celular.ver).toEqual(['Luna de cartón|[Am]corregida']);
  });
});

describe('problemas', () => {
  it('una canción que la nube no acepta no frena a las demás', async () => {
    celular.agregar(cancion('Enorme', 'x'.repeat(2000)));
    celular.agregar(cancion('Normal', '[C]normal'));
    await conectar();
    expect(tablet.ver).toEqual(['Normal|[C]normal']);
    expect(celular.estado).toEqual({ fase: 'al-dia', pendientes: 1, rechazadas: 1 });
  });

  it('si la nube se vació, se vuelve a llenar desde los dispositivos', async () => {
    const id = await compartida();
    celular.cambiar(id, { tono: 'Am' });
    await tranquilos(celular, tablet);
    nube.docs.clear();
    celular.cambiar(id, { tono: 'Em' });
    await tranquilos(celular, tablet);
    tablet.cambiar(id, { cejilla: 3 });
    await tranquilos(celular, tablet);
    expect(celular.lista.get(id)).toMatchObject({ tono: 'Em', cejilla: 3 });
    expect(tablet.ver).toEqual(celular.ver);
  });

  it.each([7, 21, 99, 1234, 5150])('cambios al azar con cortes de señal (%i): los tres quedan iguales y no se pierde ninguna corrección', async (inicio) => {
    const pc = new Dispositivo(nube);
    const todos = [celular, tablet, pc];
    todos.forEach((d) => d.sinc.conectar());
    let semilla = inicio;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    // Una corrección deja de importar solo cuando alguien corrige encima de ella
    const vigentes = new Set<string>();
    let corregidas = 0;
    for (let i = 0; i < 400; i++) {
      const d = todos[azar(3)]!;
      const vivas = [...d.lista.keys()];
      const id = vivas[azar(Math.max(1, vivas.length))];
      const que = azar(12);
      if (que < 2 || !id) d.agregar(cancion(`Tema ${azar(8)}`, `[C]inicial ${azar(4)}`));
      else if (que < 6) {
        const cuerpo = `[Am]corrección ${i}`;
        vigentes.delete(d.lista.get(id)!.cuerpo);
        d.cambiar(id, { cuerpo });
        vigentes.add(cuerpo);
        corregidas++;
      } else if (que < 8) d.cambiar(id, { favorita: !d.lista.get(id)!.favorita });
      else if (que === 8) d.cambiar(id, { borrada: d.lista.get(id)!.borrada ? null : i + 1 });
      else if (que === 9) d.cortar();
      else if (!d.conectado) d.volver();
      else d.reabrir();
      if (azar(3) === 0) await tranquilos(...todos);
    }
    todos.forEach((d) => d.volver());
    await tranquilos(...todos);
    await tranquilos(...todos);
    expect(tablet.ver).toEqual(celular.ver);
    expect(pc.ver).toEqual(celular.ver);
    expect(todos.map((d) => d.estado!.pendientes)).toEqual([0, 0, 0]);
    const finales = new Set([...celular.lista.values()].map((c) => c.cuerpo));
    expect([...vigentes].filter((c) => !finales.has(c))).toEqual([]);
    expect(corregidas).toBeGreaterThan(50);
    expect(vigentes.size).toBeGreaterThan(10);
  });
});
