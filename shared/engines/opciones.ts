import type { Action } from '../types';
import type { Opcion } from './engine';

/** Crea una opción "elegir" con su atajo numérico. */
export function op(option: string, label: string, alias: string[], atajo?: string): Opcion {
  return { action: { kind: 'pick', option }, label, alias, atajo };
}

/** Numera las opciones 1, 2, 3… como atajos de teclado. */
export function numerar(ops: Opcion[]): Opcion[] {
  return ops.map((o, k) => ({ ...o, atajo: o.atajo ?? String(k + 1) }));
}

/** Id de la opción elegida, o null si la acción no es una elección. */
export function elegida(a: Action): string | null {
  return a.kind === 'pick' ? a.option : null;
}
