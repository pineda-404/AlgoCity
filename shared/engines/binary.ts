import type { Engine } from './engine';
import { clone } from './engine';

/**
 * Búsqueda binaria: en una avenida ya ordenada se busca un edificio con cierta altura.
 * Se mira siempre el edificio del medio del tramo y se descarta la mitad donde no puede estar.
 */
export interface BinaryState {
  a: number[];
  target: number;
  lo: number;
  hi: number;
  found: number | null;
  done: boolean;
  comps: number;
  /** Índices consultados, en orden. */
  vistos: number[];
}

export const mid = (s: BinaryState) => Math.floor((s.lo + s.hi) / 2);

export const binary: Engine<BinaryState> = {
  id: 'binary',
  nombre: 'Búsqueda binaria',
  escena: 'Una avenida ordenada: miras el edificio del medio y descartas la mitad donde no puede estar el que buscas.',
  pseudocodigo: [
    'bajo ← 0; alto ← n-1',
    'mientras bajo ≤ alto',
    '  medio ← (bajo + alto) / 2',
    '  si A[medio] = objetivo: devolver medio',
    '  si objetivo < A[medio]: alto ← medio - 1   // izquierda',
    '  si no: bajo ← medio + 1                    // derecha',
    'devolver "no está"',
  ],
  acciones: ['left', 'right', 'found'],

  init(ex) {
    const a = [...(ex.datos ?? [])].sort((x, y) => x - y);
    return { a, target: ex.objetivo ?? a[0] ?? 0, lo: 0, hi: a.length - 1, found: null, done: a.length === 0, comps: 0, vistos: [] };
  },

  done: (s) => s.done,

  expected(s) {
    if (s.done) return [];
    const v = s.a[mid(s)];
    if (v === s.target) return [{ kind: 'found' }];
    return s.target < v ? [{ kind: 'left' }] : [{ kind: 'right' }];
  },

  step(s, act) {
    if (act.kind !== 'left' && act.kind !== 'right' && act.kind !== 'found') {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En la búsqueda binaria di "izquierda", "derecha" o "encontrado".' };
    }
    const m = mid(s), v = s.a[m], t = s.target;
    if (act.kind === 'found' && v !== t) {
      return {
        ok: false, state: s, error: 'buscar-mitad', message: 'Embotellamiento: ese no es el edificio que buscas.',
        why: `El edificio del medio mide ${v} y buscas ${t}. Solo se dice "encontrado" cuando A[medio] = objetivo.`,
      };
    }
    if (act.kind !== 'found' && v === t) {
      return {
        ok: false, state: s, error: 'buscar-mitad', message: 'Embotellamiento: ¡lo tenías enfrente!',
        why: `A[${m}] = ${v} es justo el objetivo ${t}. Había que decir "encontrado".`,
      };
    }
    if (act.kind === 'left' && t > v) {
      return {
        ok: false, state: s, error: 'buscar-mitad', message: 'Embotellamiento: descartaste la mitad equivocada.',
        why: `${t} > ${v}: como la avenida está ordenada, todos los edificios a la izquierda del medio miden ${v} o menos. El objetivo solo puede estar a la derecha.`,
      };
    }
    if (act.kind === 'right' && t < v) {
      return {
        ok: false, state: s, error: 'buscar-mitad', message: 'Embotellamiento: descartaste la mitad equivocada.',
        why: `${t} < ${v}: todos los edificios a la derecha del medio miden ${v} o más. El objetivo solo puede estar a la izquierda.`,
      };
    }
    const n = clone(s);
    n.comps++;
    n.vistos.push(m);
    if (act.kind === 'found') {
      n.found = m;
      n.done = true;
      return { ok: true, state: n, message: `¡Bien! A[${m}] = ${v}: encontraste el edificio en ${n.comps} consulta${n.comps === 1 ? '' : 's'}.` };
    }
    if (act.kind === 'left') n.hi = m - 1;
    else n.lo = m + 1;
    const lado = act.kind === 'left' ? 'izquierda' : 'derecha';
    let milestone: string | undefined;
    if (n.lo > n.hi) {
      n.done = true;
      milestone = `El tramo quedó vacío: ${t} no está en la avenida.`;
    }
    return { ok: true, state: n, message: `Bien: ${t} ${act.kind === 'left' ? '<' : '>'} ${v}, así que buscas a la ${lado}. Quedan ${Math.max(0, n.hi - n.lo + 1)} edificios por revisar.`, milestone };
  },

  line: (s) => (s.done ? (s.found !== null ? 3 : 6) : 2),
  focus: (s) => (s.done ? (s.found !== null ? { indices: [s.found] } : {}) : { indices: [mid(s)] }),

  intro(s) {
    if (s.done) return s.found !== null ? `Encontraste ${s.target} en la posición ${s.found}.` : `${s.target} no está en la avenida.`;
    const m = mid(s);
    return `Buscas ${s.target}. Tramo A[${s.lo}..${s.hi}], el medio es A[${m}] = ${s.a[m]}. ¿Izquierda, derecha o encontrado?`;
  },

  describe(s) {
    return `Arreglo ordenado [${s.a.join(', ')}]. Objetivo ${s.target}. Tramo activo desde ${s.lo} hasta ${s.hi}${s.done ? '' : `, medio ${mid(s)}`}.`;
  },

  hints(s) {
    const m = mid(s), v = s.a[m], t = s.target;
    const acc = v === t ? 'encontrado' : t < v ? 'izquierda' : 'derecha';
    return [
      'La avenida está ordenada: compara el objetivo solo con el edificio del medio del tramo activo.',
      `¿${t} es igual, menor o mayor que ${v}? ¿En qué mitad podría estar?`,
      `Ejemplo: en [2, 5, 8, 11, 14] buscando 11, el medio es 8 y 11 > 8, así que se busca a la derecha. Aquí toca "${acc}".`,
    ];
  },

  final: (s) => (s.found !== null
    ? `¡Encontrado! ${s.target} está en la posición ${s.found}, con solo ${s.comps} consultas de ${s.a.length} edificios.`
    : `Búsqueda terminada: ${s.target} no está. Bastaron ${s.comps} consultas para estar seguros.`),
};
