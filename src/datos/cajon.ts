/**
 * Lo que tienen en común las canciones y las listas: todo cambio se ve al instante en memoria
 * y se guarda después en el dispositivo. Si la app está abierta en dos ventanas, se avisan.
 */
export interface Deposito<T> {
  leerTodo(): Promise<T[]>;
  guardar(poner: T[], quitar: string[]): Promise<void>;
}

export class Cajon<T extends { id: string }> {
  private cosas = new Map<string, T>();
  private foto: T[] = [];
  private error = false;
  private readonly oyentes = new Set<() => void>();
  private readonly canal: BroadcastChannel | null;

  constructor(
    nombre: string,
    private readonly deposito: Deposito<T>,
  ) {
    this.canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(nombre);
  }

  iniciar = async (): Promise<void> => {
    await this.cargar();
    // Otra ventana de la app guardó algo
    this.canal?.addEventListener('message', () => void this.cargar());
  };

  suscribir = (f: () => void): (() => void) => {
    this.oyentes.add(f);
    return () => this.oyentes.delete(f);
  };

  /** Todas, también las de la papelera. Solo cambia de identidad cuando cambian los datos. */
  verTodas = (): T[] => this.foto;
  verMapa = (): ReadonlyMap<string, T> => this.cosas;
  obtener = (id: string): T | undefined => this.cosas.get(id);
  huboError = (): boolean => this.error;

  /** Si falla, lo muestra pero no se pierde: sigue en memoria. */
  escribir = async (lista: T[]): Promise<void> => {
    try {
      await this.aplicar(lista, []);
      if (this.error) {
        this.error = false;
        this.avisarCambio();
      }
    } catch (e) {
      console.error('No se pudo guardar en el dispositivo', e);
      this.error = true;
      this.avisarCambio();
    }
  };

  /** Falla si no se pudo guardar. */
  aplicar = async (poner: T[], quitar: string[]): Promise<void> => {
    for (const x of poner) this.cosas.set(x.id, x);
    for (const id of quitar) this.cosas.delete(id);
    this.avisarCambio();
    await this.deposito.guardar(poner, quitar);
    this.canal?.postMessage('cambio');
  };

  private async cargar(): Promise<void> {
    this.cosas = new Map((await this.deposito.leerTodo()).map((x) => [x.id, x]));
    this.avisarCambio();
  }

  private avisarCambio(): void {
    this.foto = [...this.cosas.values()];
    this.oyentes.forEach((f) => f());
  }
}
