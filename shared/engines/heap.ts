import type { Engine } from './engine';
import { clone } from './engine';

/**
 * Heap Sort con heapify: primero se construye un montículo de máximos "hundiendo"
 * cada padre (de la mitad hacia la raíz) y luego se extrae la raíz al final de la avenida.
 * Usa las mismas acciones que Bubble Sort: "intercambia" (hundir o extraer) y "avanza".
 */
export interface HeapState {
  a: number[];
  /** Tamaño actual del montículo: A[m..] ya está ordenado. */
  m: number;
  fase: 'construir' | 'extraer';
  /** Construcción: índice del padre desde el que empezó el hundimiento actual. */
  i: number;
  /** Nodo que se está hundiendo (null si toca extraer la raíz). */
  c: number | null;
  done: boolean;
  comps: number;
  swaps: number;
}

const hijos = (s: HeapState, c: number) => [2 * c + 1, 2 * c + 2].filter((k) => k < s.m);

/** Hijo mayor del nodo c (el que competiría con el padre). */
export function hijoMayor(s: HeapState, c: number): number | null {
  const h = hijos(s, c);
  if (!h.length) return null;
  return h.length === 2 && s.a[h[1]] > s.a[h[0]] ? h[1] : h[0];
}

/** El hundimiento actual terminó: pasa al siguiente padre o a extraer la raíz. */
function terminar(s: HeapState): void {
  if (s.fase === 'construir') {
    s.i--;
    if (s.i >= 0) {
      s.c = s.i;
      return;
    }
    s.fase = 'extraer';
  }
  s.c = null; // toca intercambiar la raíz con el último del montículo
  if (s.m <= 1) s.done = true;
}

/** Avanza solo los pasos sin decisión (nodos sin hijos). */
function normalize(s: HeapState): void {
  while (!s.done && s.c !== null && hijoMayor(s, s.c) === null) terminar(s);
}

export const heap: Engine<HeapState> = {
  id: 'heap',
  nombre: 'Heap Sort',
  escena: 'Un montículo de torres: cada torre padre debe ser más alta que sus dos torres hijas. La más alta (la raíz) se muda al final de la avenida.',
  pseudocodigo: [
    'para i ← n/2 - 1 hasta 0: hundir(i, n)      // heapify',
    'para fin ← n - 1 hasta 1',
    '  intercambiar(A[0], A[fin])                 // la raíz al final',
    '  hundir(0, fin)',
    'hundir(c, m):',
    '  g ← hijo mayor de c dentro de A[0..m)',
    '  si A[g] > A[c]: intercambiar(A[c], A[g]); c ← g; repetir',
    '  si no: el padre ya está bien, terminar',
  ],
  acciones: ['swap', 'skip'],

  init(ex) {
    const a = [...(ex.datos ?? [])];
    const s: HeapState = { a, m: a.length, fase: 'construir', i: Math.floor(a.length / 2) - 1, c: null, done: a.length < 2, comps: 0, swaps: 0 };
    if (!s.done) {
      s.c = s.i;
      normalize(s);
    }
    return s;
  },

  done: (s) => s.done,

  expected(s) {
    if (s.done) return [];
    if (s.c === null) return [{ kind: 'swap' }];
    const g = hijoMayor(s, s.c)!;
    return s.a[g] > s.a[s.c] ? [{ kind: 'swap' }] : [{ kind: 'skip' }];
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'La avenida ya está ordenada.' };
    if (act.kind !== 'swap' && act.kind !== 'skip') {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En Heap Sort di "intercambia" o "avanza".' };
    }
    // Extraer la raíz: siempre se intercambia con el último del montículo.
    if (s.c === null) {
      if (act.kind === 'skip') {
        return {
          ok: false, state: s, error: 'hundir-heap',
          message: 'Embotellamiento: la torre más alta todavía está en la raíz.',
          why: `El montículo ya está armado: la raíz (${s.a[0]}) es la mayor de A[0..${s.m - 1}]. Toca intercambiarla con el último del montículo (${s.a[s.m - 1]}) para fijarla al final.`,
        };
      }
      const n = clone(s);
      const fin = n.m - 1;
      [n.a[0], n.a[fin]] = [n.a[fin], n.a[0]];
      n.swaps++;
      n.m--;
      n.c = 0;
      normalize(n);
      return {
        ok: true, state: n,
        message: `Bien: la raíz ${s.a[0]} se muda al lote ${fin} y queda fija. Ahora ${n.a[0]} está en la raíz y hay que hundirla.`,
        milestone: n.done ? undefined : `Montículo de ${n.m} torres; ya hay ${n.a.length - n.m} fijas al final.`,
      };
    }
    const c = s.c;
    const g = hijoMayor(s, c)!;
    if (act.kind === 'swap' && act.values) {
      const [p, q] = act.values;
      const otro = hijos(s, c).find((k) => k !== g);
      const esPar = (x: number, y: number) => (p === x && q === y) || (p === y && q === x);
      if (!esPar(s.a[c], s.a[g])) {
        return {
          ok: false, state: s, error: 'hundir-heap',
          message: 'Embotellamiento: esa no es la pareja que se compara.',
          why: otro !== undefined && esPar(s.a[c], s.a[otro])
            ? `El padre ${s.a[c]} se compara con su hijo MAYOR (${s.a[g]}), no con ${s.a[otro]}: si subiera el menor, quedaría por encima de un hermano más alto.`
            : `Se compara el padre A[${c}] = ${s.a[c]} con su hijo mayor A[${g}] = ${s.a[g]}.`,
        };
      }
    }
    const debe = s.a[g] > s.a[c];
    if (act.kind === 'swap' && !debe) {
      return {
        ok: false, state: s, error: 'hundir-heap',
        message: 'Embotellamiento: esa torre padre ya está bien.',
        why: `${s.a[c]} ≥ ${s.a[g]} (su hijo mayor): el padre ya es más alto que sus hijos, así que el hundimiento termina aquí.`,
      };
    }
    if (act.kind === 'skip' && debe) {
      return {
        ok: false, state: s, error: 'hundir-heap',
        message: 'Embotellamiento: un hijo es más alto que su padre.',
        why: `${s.a[g]} > ${s.a[c]}: en un montículo de máximos el padre debe ser mayor que sus hijos. Hay que hundir ${s.a[c]} intercambiándolo con el hijo mayor.`,
      };
    }
    const n = clone(s);
    n.comps++;
    let message: string;
    if (debe) {
      [n.a[c], n.a[g]] = [n.a[g], n.a[c]];
      n.swaps++;
      n.c = g;
      message = `Bien: ${s.a[g]} > ${s.a[c]}, el ${s.a[c]} baja al lote ${g} y el ${s.a[g]} sube.`;
    } else {
      message = `Bien: ${s.a[c]} ≥ ${s.a[g]}, el ${s.a[c]} se queda; ese subárbol ya es un montículo.`;
      terminar(n);
    }
    normalize(n);
    const milestone = s.fase === 'construir' && n.fase === 'extraer' ? `¡Montículo construido! La raíz ${n.a[0]} es la torre más alta.` : undefined;
    return { ok: true, state: n, message, milestone };
  },

  line(s) {
    if (s.done) return 1;
    if (s.c === null) return 2;
    return 6;
  },

  focus(s) {
    if (s.done) return {};
    if (s.c === null) return { indices: [0, s.m - 1] };
    const g = hijoMayor(s, s.c);
    return { indices: g === null ? [s.c] : [s.c, g] };
  },

  intro(s) {
    if (s.done) return 'La avenida está ordenada.';
    if (s.c === null) return `El montículo tiene ${s.m} torres y la raíz ${s.a[0]} es la más alta. ¿Intercambias la raíz con el último del montículo (${s.a[s.m - 1]})?`;
    const g = hijoMayor(s, s.c)!;
    const quien = s.fase === 'construir' ? 'Construyendo el montículo' : 'Reacomodando tras la extracción';
    return `${quien}: el padre A[${s.c}] = ${s.a[s.c]} y su hijo mayor A[${g}] = ${s.a[g]}. ¿Intercambias o avanzas?`;
  },

  describe(s) {
    const fijos = s.a.slice(s.m);
    return `Arreglo [${s.a.join(', ')}]. Montículo: A[0..${s.m - 1}]${fijos.length ? `; fijos al final: [${fijos.join(', ')}]` : ''}. Fase: ${s.fase === 'construir' ? 'construir el montículo (heapify)' : 'extraer la raíz'}.`;
  },

  hints(s) {
    if (s.c === null) {
      return [
        'Cuando el montículo está armado, la raíz es la torre más alta de todas las que faltan.',
        `¿Dónde debería quedar la torre más alta (${s.a[0]}) en la avenida ordenada?`,
        `Ejemplo: con el montículo [9, 5, 7] se intercambia 9 con 7 → [7, 5 | 9] y el 9 queda fijo. Aquí di "intercambia".`,
      ];
    }
    const g = hijoMayor(s, s.c)!;
    const pa = s.a[s.c], hi = s.a[g];
    return [
      'Compara al padre solo con su hijo MAYOR: si el hijo es más alto, el padre baja.',
      `¿El hijo ${hi} es más alto que el padre ${pa}?`,
      `Ejemplo: padre 3 con hijos 8 y 5 → el mayor es 8 y 8 > 3, así que se intercambian. Aquí ${hi} ${hi > pa ? '>' : '≤'} ${pa}: toca "${hi > pa ? 'intercambia' : 'avanza'}".`,
    ];
  },

  final: (s) => `¡Avenida ordenada con un montículo! [${s.a.join(', ')}] con ${s.comps} comparaciones y ${s.swaps} intercambios.`,
};
