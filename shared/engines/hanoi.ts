import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, numerar, op } from './opciones';

/**
 * Torres de Hanói: mudar una torre de pisos del lote A al lote C con una grúa que carga
 * un piso a la vez y sin poner nunca un piso ancho sobre uno angosto. Se exige la
 * secuencia óptima (2^n − 1 movimientos), la que produce la solución recursiva.
 */
export type Lote = 'A' | 'B' | 'C';
export const LOTES: Lote[] = ['A', 'B', 'C'];

export interface HanoiState {
  n: number;
  /** Pisos de cada lote, de abajo hacia arriba (1 = el más angosto). */
  torres: Record<Lote, number[]>;
  /** Movimientos de la solución óptima ("AC" = de A a C). */
  plan: string[];
  k: number;
  done: boolean;
}

function resolver(n: number, de: Lote, a: Lote, aux: Lote, out: string[]): void {
  if (n === 0) return;
  resolver(n - 1, de, aux, a, out);
  out.push(de + a);
  resolver(n - 1, aux, a, de, out);
}

const tope = (s: HanoiState, l: Lote) => s.torres[l][s.torres[l].length - 1];

/** Ciclo que sigue el piso más pequeño: A→C→B→A si n es impar y A→B→C→A si es par. */
const cicloChico = (n: number) => (n % 2 ? 'A → C → B → A' : 'A → B → C → A');

export const hanoi: Engine<HanoiState> = {
  id: 'hanoi',
  nombre: 'Torres de Hanói',
  escena: 'Una grúa muda una torre de pisos del lote A al lote C, de un piso a la vez y sin poner nunca un piso ancho sobre uno angosto.',
  pseudocodigo: [
    'hanoi(n, origen, destino, auxiliar):',
    '  si n = 0: terminar',
    '  hanoi(n-1, origen, auxiliar, destino)   // despejar',
    '  mover el piso n de origen a destino',
    '  hanoi(n-1, auxiliar, destino, origen)   // reconstruir encima',
  ],
  acciones: ['pick'],

  init(ex) {
    const n = Math.max(1, Math.min(6, ex.discos ?? ex.datos?.length ?? 3));
    const plan: string[] = [];
    resolver(n, 'A', 'C', 'B', plan);
    return { n, torres: { A: Array.from({ length: n }, (_, k) => n - k), B: [], C: [] }, plan, k: 0, done: false };
  },

  done: (s) => s.done,

  expected: (s) => (s.done ? [] : [{ kind: 'pick', option: s.plan[s.k] }]),

  opciones(s) {
    const ops: Opcion[] = [];
    for (const de of LOTES) for (const a of LOTES) if (de !== a) {
      ops.push(op(de + a, `${de} → ${a}`, [`${de} ${a}`, `de ${de} a ${a}`, `${de} a ${a}`, `${de} hacia ${a}`, `del ${de} al ${a}`, `lote ${de} al lote ${a}`].map((x) => x.toLowerCase())));
    }
    return numerar(ops);
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'La torre ya está en el lote C.' };
    const m = elegida(act);
    if (!m || !/^[ABC]{2}$/.test(m) || m[0] === m[1]) {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En Hanói di el movimiento de la grúa, por ejemplo "de A a C".' };
    }
    const de = m[0] as Lote, a = m[1] as Lote;
    const piso = tope(s, de);
    if (piso === undefined) {
      return { ok: false, state: s, error: 'mover-disco', message: `Embotellamiento: el lote ${de} está vacío.`, why: `No hay ningún piso en ${de} que la grúa pueda cargar.` };
    }
    const debajo = tope(s, a);
    if (debajo !== undefined && debajo < piso) {
      return {
        ok: false, state: s, error: 'mover-disco',
        message: 'Embotellamiento: ese piso no cabe ahí.',
        why: `El piso ${piso} es más ancho que el piso ${debajo} que está arriba en ${a}: nunca se pone un piso ancho sobre uno angosto.`,
      };
    }
    const esperado = s.plan[s.k];
    if (m !== esperado) {
      const chico = s.k % 2 === 0;
      return {
        ok: false, state: s, error: 'mover-disco',
        message: 'Embotellamiento: el movimiento es válido, pero aleja la torre del camino más corto.',
        why: chico
          ? `En los turnos impares (1.º, 3.º, 5.º…) siempre se mueve el piso más angosto, y siempre en el mismo sentido: ${cicloChico(s.n)}.`
          : 'En los turnos pares se hace el único movimiento válido que NO toca el piso más angosto.',
      };
    }
    const n = clone(s);
    n.torres[a].push(n.torres[de].pop()!);
    n.k++;
    n.done = n.k >= n.plan.length;
    const mitad = n.k === 2 ** (n.n - 1);
    return {
      ok: true, state: n,
      message: `Bien: la grúa lleva el piso ${piso} de ${de} a ${a}.`,
      milestone: mitad && !n.done ? `¡El piso más ancho (${n.n}) ya está en C! Ahora se reconstruyen encima los ${n.n - 1} pisos que esperan en B.` : undefined,
    };
  },

  line(s) {
    if (s.done) return 1;
    // El piso más ancho se mueve justo a la mitad del plan.
    const piso = tope(s, s.plan[s.k][0] as Lote);
    return piso === s.n ? 3 : s.k < s.plan.length / 2 ? 2 : 4;
  },

  focus: (s) => (s.done ? {} : { nodes: [] }),

  intro(s) {
    if (s.done) return 'La torre completa está en el lote C.';
    return `Movimiento ${s.k + 1} de ${s.plan.length}. ¿Qué piso mueve la grúa ahora? Elige de qué lote a qué lote.`;
  },

  describe(s) {
    const t = (l: Lote) => (s.torres[l].length ? s.torres[l].join(', ') : 'vacío');
    return `Lote A: ${t('A')}; lote B: ${t('B')}; lote C: ${t('C')} (pisos de abajo hacia arriba, 1 es el más angosto). Movimientos hechos: ${s.k} de ${s.plan.length}.`;
  },

  hints(s) {
    const m = s.plan[s.k] ?? 'AC';
    const piso = tope(s, m[0] as Lote);
    const chico = s.k % 2 === 0;
    return [
      chico
        ? 'Este es un turno del piso más angosto: en la solución óptima se mueve una vez sí y una vez no.'
        : 'En este turno no se toca el piso más angosto: solo hay un movimiento válido entre los otros dos lotes.',
      chico
        ? `El piso 1 siempre gira en el mismo sentido: ${cicloChico(s.n)}. ¿Dónde está ahora y a qué lote le toca ir?`
        : 'Mira los dos lotes donde NO está el piso 1: ¿cuál de sus pisos de arriba es más angosto?',
      `Ejemplo con 2 pisos: A→B, A→C, B→C. Aquí toca mover el piso ${piso}: "de ${m[0]} a ${m[1]}".`,
    ];
  },

  final: (s) => `¡Mudanza terminada! ${s.n} pisos en ${s.plan.length} movimientos, el mínimo posible (2^${s.n} − 1).`,
};
