import { leerAcorde, type Acorde } from './leerAcorde';

export interface FormatoAcordes {
  cifrado: 'latino' | 'americano';
  alteraciones: 'sostenidos' | 'bemoles';
}

export const FORMATO_INICIAL: FormatoAcordes = { cifrado: 'latino', alteraciones: 'sostenidos' };

const NOMBRES = {
  latino: {
    sostenidos: ['DO', 'DO#', 'RE', 'RE#', 'MI', 'FA', 'FA#', 'SOL', 'SOL#', 'LA', 'LA#', 'SI'],
    bemoles: ['DO', 'REb', 'RE', 'MIb', 'MI', 'FA', 'SOLb', 'SOL', 'LAb', 'LA', 'SIb', 'SI'],
  },
  americano: {
    sostenidos: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    bemoles: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
  },
} as const;

export function nombreNota(valor: number, formato: FormatoAcordes = FORMATO_INICIAL): string {
  return NOMBRES[formato.cifrado][formato.alteraciones][((valor % 12) + 12) % 12]!;
}

export function escribirAcorde(acorde: Acorde, formato: FormatoAcordes = FORMATO_INICIAL): string {
  let raiz = nombreNota(acorde.raiz, formato);
  if (acorde.menor && formato.cifrado === 'latino') {
    // Menores: solo la inicial en mayúscula (Rem, Fa#m, Sibm)
    raiz = raiz[0]! + raiz.slice(1).toLowerCase();
  }
  const bajo = acorde.bajo === null ? '' : `/${nombreNota(acorde.bajo, formato)}`;
  return raiz + (acorde.menor ? 'm' : '') + acorde.sufijo + bajo;
}

/** Pasa un acorde escrito de cualquier forma al formato elegido. Si no es un acorde, lo deja igual. */
export function convertirAcorde(texto: string, formato: FormatoAcordes = FORMATO_INICIAL): string {
  const acorde = leerAcorde(texto);
  return acorde ? escribirAcorde(acorde, formato) : texto;
}
