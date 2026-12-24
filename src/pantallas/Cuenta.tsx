/** Ingreso con Google y estado de la sincronización. */
import { useEffect, useState } from 'react';
import { entrar, preparar, reintentarAhora, salir, useNube, type EstadoDeCuenta } from '../nube/cuenta';
import { ir } from '../ruta';

const cuantas = (n: number) => (n === 1 ? '1 canción' : `${n} canciones`);

/** Las listas van aparte. Solo se nombran si tienen algún problema: lo demás ya lo cuentan las canciones. */
function explicarListas({ sinc, listas }: EstadoDeCuenta): string {
  if (!listas || sinc?.fase !== 'al-dia') return '';
  switch (listas.fase) {
    case 'sin-permiso':
      return 'Las listas todavía no se pasan a los otros dispositivos: falta actualizar las reglas en la consola de Firebase. Las canciones, sí.';
    case 'error':
      return 'Algo falló al sincronizar las listas. Están guardadas en este dispositivo.';
    case 'al-dia':
      return listas.rechazadas ? 'Una lista no se pudo subir. Sigue guardada acá.' : '';
    default:
      return listas.pendientes ? 'Faltan pasar las listas a los otros dispositivos…' : '';
  }
}

/** En palabras simples, qué está pasando. */
export function explicar({ sinc }: EstadoDeCuenta): { texto: string; problema: boolean } {
  const n = sinc?.pendientes ?? 0;
  switch (sinc?.fase) {
    case 'al-dia':
      return sinc.rechazadas
        ? { texto: `${cuantas(sinc.rechazadas)} no se pudo subir por ser demasiado larga. Sigue guardada acá.`, problema: true }
        : { texto: 'Todo sincronizado.', problema: false };
    case 'subiendo':
      return { texto: n ? `Sincronizando, faltan ${cuantas(n)}…` : 'Sincronizando…', problema: false };
    case 'sin-permiso':
      return { texto: 'Esta cuenta no tiene permiso para usar este cancionero. Salí y entrá con la tuya.', problema: true };
    case 'sin-cupo':
      return { texto: 'Se llegó al límite gratuito de hoy. Sigue solo más tarde; mientras tanto, todo queda guardado acá.', problema: true };
    case 'error':
      return { texto: 'Algo falló al sincronizar. Tus canciones están guardadas en este dispositivo.', problema: true };
    case 'sin-conexion':
      return { texto: n ? `Sin conexión: ${cuantas(n)} por subir. Se sube solo cuando vuelva la señal.` : 'Sin conexión.', problema: false };
    default:
      return { texto: n ? `Conectando… ${cuantas(n)} por subir.` : 'Conectando…', problema: false };
  }
}

export function Cuenta() {
  const nube = useNube();
  const disponible = nube.sesion !== 'no-disponible';
  // Se baja antes de que la persona toque el botón, así la ventana de Google abre enseguida
  useEffect(() => {
    if (disponible) void preparar().catch(() => {});
  }, [disponible]);
  if (!disponible) return null;
  const { texto, problema } = explicar(nube);
  const deListas = explicarListas(nube);
  return (
    <section>
      <h2>Mis dispositivos</h2>
      {nube.sesion === 'adentro' ? (
        <>
          <p className="chico">Entraste como {nube.correo}</p>
          <p className={problema ? 'alerta' : ''} role="status">
            {texto}
          </p>
          {deListas && (
            <p className="alerta suave" role="status">
              {deListas}
            </p>
          )}
          <div className="opciones">
            {((nube.sinc?.fase !== 'al-dia' && nube.sinc?.fase !== 'subiendo') || deListas) && (
              <button className="boton" onClick={reintentarAhora}>
                Probar ahora
              </button>
            )}
            <button
              className="boton"
              onClick={() => {
                if (confirm('¿Salir de tu cuenta en este dispositivo? Las canciones quedan guardadas acá, pero dejan de sincronizarse.')) void salir();
              }}
            >
              Salir de la cuenta
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="chico">
            {nube.caida
              ? 'La sesión se cerró. Volvé a entrar para seguir sincronizando.'
              : 'Entrá con tu cuenta de Google para tener las mismas canciones en el celular, la tablet y la PC. Lo que ya guardaste acá se suma: no se pierde nada.'}
          </p>
          <button className="boton principal" disabled={nube.sesion === 'entrando'} onClick={() => void entrar()}>
            {nube.sesion === 'entrando' ? 'Esperando a Google…' : 'Entrar con Google'}
          </button>
        </>
      )}
    </section>
  );
}

/** En el inicio, solo si algo quedó sin sincronizar un rato o hace falta hacer algo. */
export function AvisoDeNube() {
  const nube = useNube();
  const { fase } = nube.sinc ?? {};
  const pendientes = (nube.sinc?.pendientes ?? 0) + (nube.listas?.pendientes ?? 0);
  const atascada = nube.sesion === 'adentro' && pendientes > 0;
  const [paso, setPaso] = useState(false);
  useEffect(() => {
    setPaso(false);
    if (!atascada) return;
    const reloj = setTimeout(() => setPaso(true), 8000);
    return () => clearTimeout(reloj);
  }, [atascada]);

  const texto = nube.caida
    ? 'Entrá de nuevo para sincronizar'
    : fase === 'sin-permiso'
      ? 'Cuenta sin permiso'
      : atascada && paso
        ? nube.sinc?.pendientes
          ? `${pendientes} sin sincronizar`
          : 'Listas sin sincronizar'
        : '';
  if (!texto) return null;
  return (
    <button className="aviso-nube" onClick={() => ir('/ajustes')}>
      {texto}
    </button>
  );
}
