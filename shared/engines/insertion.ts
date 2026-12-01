import type { Engine } from './engine';
import { clone } from './engine';

/**
 * Insertion Sort: el edificio "nuevo" (la clave) camina hacia la izquierda por la zona
 * ya ordenada mientras su vecino izquierdo sea más alto. Usa las mismas acciones que
 * Bubble Sort ("intercambia" / "avanza") para no agregar comandos nuevos.
 */
export interface InsertionState {
  a: number[];
  labels: string[] | null;
  /** Índice de la clave que se está insertando (empieza en 1). */
  i: number;
  /** Posición actual de la clave mientras camina a la izquierda. */
  j: number;
  done: boolean;
  comps: number;
  swaps: number;
}

export const insertion: Engine<InsertionState> = {
  id: 'insertion',
  nombre: 'Insertion Sort',
  escena: 'Una avenida que se ordena de izquierda a derecha: cada edificio nuevo camina hacia la izquierda hasta encontrar su lote.',
  pseudocodigo: [
    'para i ← 1 hasta n-1',
    '  j ← i',
    '  mientras j > 0 y A[j-1] > A[j]',
    '    intercambiar(A[j-1], A[j]); j ← j - 1',
    '  // la clave ya está en su lugar dentro de A[0..i]',
    'devolver A',
  ],
  acciones: ['swap', 'skip'],

  init(ex) {
    const a = [...(ex.datos ?? [])];
    return {
      a,
      labels: ex.etiquetas && ex.etiquetas.length === a.length ? [...ex.etiquetas] : null,
      i: 1, j: 1, done: a.length < 2, comps: 0, swaps: 0,
    };
  },

  done: (s) => s.done,

  expected(s) {
    if (s.done) return [];
    return s.a[s.j - 1] > s.a[s.j] ? [{ kind: 'swap' }] : [{ kind: 'skip' }];
  },

  step(s, act) {
    if (act.kind !== 'swap' && act.kind !== 'skip') {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En Insertion Sort solo puedes decir "intercambia" o "avanza".' };
    }
    const izq = s.a[s.j - 1], clave = s.a[s.j];
    if (act.kind === 'swap' && act.values) {
      const [p, q] = act.values;
      if (!((p === izq && q === clave) || (p === clave && q === izq))) {
        return {
          ok: false, state: s, error: 'pareja-equivocada',
          message: 'Embotellamiento: esa no es la pareja que se está comparando.',
          why: `La clave ${clave} solo se compara con su vecino izquierdo A[${s.j - 1}] = ${izq}.`,
        };
      }
    }
    const debe = izq > clave;
    if (act.kind === 'swap' && !debe) {
      return {
        ok: false, state: s, error: 'insertar-clave',
        message: 'Embotellamiento: la clave ya encontró su lote.',
        why: `${izq} ≤ ${clave}: el vecino izquierdo no es más alto, así que la clave se queda aquí. Había que avanzar a la siguiente clave.`,
      };
    }
    if (act.kind === 'skip' && debe) {
      return {
        ok: false, state: s, error: 'insertar-clave',
        message: 'Embotellamiento: la clave se detuvo antes de tiempo.',
        why: `${izq} > ${clave}: el vecino izquierdo es más alto, así que la clave ${clave} debe seguir caminando a la izquierda.`,
      };
    }
    const n = clone(s);
    n.comps++;
    let message: string;
    let milestone: string | undefined;
    const siguiente = () => {
      n.i++;
      n.j = n.i;
      if (n.i >= n.a.length) n.done = true;
    };
    if (debe) {
      [n.a[n.j - 1], n.a[n.j]] = [n.a[n.j], n.a[n.j - 1]];
      if (n.labels) [n.labels[n.j - 1], n.labels[n.j]] = [n.labels[n.j], n.labels[n.j - 1]];
      n.swaps++;
      n.j--;
      message = `Bien: ${izq} > ${clave}, así que la clave ${clave} pasa a la izquierda.`;
      if (n.j === 0) {
        milestone = `La clave ${clave} llegó al inicio de la avenida: es la más baja hasta ahora.`;
        siguiente();
      }
    } else {
      message = `Bien: ${izq} ≤ ${clave}, la clave ${clave} se queda en su lote.`;
      milestone = `Los primeros ${n.i + 1} edificios ya están ordenados entre sí.`;
      siguiente();
    }
    return { ok: true, state: n, message, milestone };
  },

  line: (s) => (s.done ? 5 : 2),
  focus: (s) => (s.done ? {} : { indices: [s.j - 1, s.j] }),

  intro(s) {
    if (s.done) return 'La avenida está ordenada.';
    return `Clave ${s.a[s.j]} (posición ${s.j}). Su vecino izquierdo A[${s.j - 1}] = ${s.a[s.j - 1]}. ¿Intercambias o avanzas?`;
  },

  describe(s) {
    return `Arreglo [${s.a.join(', ')}]. Zona ordenada: A[0..${s.i - 1}]. Insertando la clave ${s.a[s.j]} que está en la posición ${s.j}.`;
  },

  hints(s) {
    const izq = s.a[s.j - 1], clave = s.a[s.j];
    return [
      'La zona de la izquierda ya está ordenada. La clave camina a la izquierda solo si su vecino es más alto.',
      `¿El edificio de ${izq} pisos es más alto que la clave de ${clave}? Si lo es, ¿la clave debe seguir caminando?`,
      `Ejemplo: con [3, 7, 5] y clave 5, como 7 > 5 se intercambian → [3, 5, 7]; luego 3 ≤ 5 y se avanza. Aquí ${izq} ${izq > clave ? '>' : '≤'} ${clave}: toca "${izq > clave ? 'intercambia' : 'avanza'}".`,
    ];
  },

  final: (s) => `¡Avenida ordenada por inserción! [${s.a.join(', ')}] con ${s.comps} comparaciones y ${s.swaps} intercambios.`,
};
