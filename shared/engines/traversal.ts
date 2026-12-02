import type { Engine } from './engine';
import { clone, norm } from './engine';
import type { BstNode } from './bst';

/**
 * Recorridos de árboles binarios (preorden, inorden y postorden): un inspector visita los
 * cruces del sistema de avenidas en el orden que indica la regla. El árbol se arma
 * insertando los valores en un árbol binario de búsqueda.
 */
export type Recorrido = 'preorden' | 'inorden' | 'postorden';

export interface TraversalState {
  nodes: BstNode[];
  root: number | null;
  tipo: Recorrido;
  /** Orden correcto de visita (índices de nodos). */
  orden: number[];
  k: number;
  done: boolean;
}

/** Construye un árbol binario de búsqueda (los iguales van a la derecha). */
export function construirBst(valores: number[]): { nodes: BstNode[]; root: number | null } {
  const nodes: BstNode[] = [];
  let root: number | null = null;
  for (const x of valores) {
    nodes.push({ v: x, l: null, r: null });
    const i = nodes.length - 1;
    if (root === null) {
      root = i;
      continue;
    }
    let c = root;
    for (;;) {
      const lado = x < nodes[c].v ? 'l' : 'r';
      const h = nodes[c][lado];
      if (h === null) {
        nodes[c][lado] = i;
        break;
      }
      c = h;
    }
  }
  return { nodes, root };
}

export function ordenDe(nodes: BstNode[], root: number | null, tipo: Recorrido): number[] {
  const out: number[] = [];
  const go = (i: number | null) => {
    if (i === null) return;
    if (tipo === 'preorden') out.push(i);
    go(nodes[i].l);
    if (tipo === 'inorden') out.push(i);
    go(nodes[i].r);
    if (tipo === 'postorden') out.push(i);
  };
  go(root);
  return out;
}

const REGLA: Record<Recorrido, string> = {
  preorden: 'cruce → avenida izquierda → avenida derecha',
  inorden: 'avenida izquierda → cruce → avenida derecha',
  postorden: 'avenida izquierda → avenida derecha → cruce',
};

/** Etiqueta única de cada nodo (si hay valores repetidos, se distinguen). */
export function etiquetaNodo(s: { nodes: BstNode[] }, i: number): string {
  const v = s.nodes[i].v;
  const antes = s.nodes.slice(0, i).filter((n) => n.v === v).length;
  return antes ? `${v}(${antes + 1})` : String(v);
}

function padre(s: TraversalState, i: number): number | null {
  const p = s.nodes.findIndex((n) => n.l === i || n.r === i);
  return p < 0 ? null : p;
}

function subarbol(s: TraversalState, i: number | null, out: number[] = []): number[] {
  if (i === null) return out;
  out.push(i);
  subarbol(s, s.nodes[i].l, out);
  subarbol(s, s.nodes[i].r, out);
  return out;
}

export const traversal: Engine<TraversalState> = {
  id: 'traversal',
  nombre: 'Recorridos de árboles',
  escena: 'Un inspector recorre los cruces de un sistema de avenidas. Según la regla, anota el cruce antes, entre o después de recorrer sus dos avenidas.',
  pseudocodigo: [
    'recorrer(nodo):',
    '  si nodo es nulo: volver',
    '  [preorden]  visitar(nodo)',
    '  recorrer(nodo.izquierda)',
    '  [inorden]   visitar(nodo)',
    '  recorrer(nodo.derecha)',
    '  [postorden] visitar(nodo)',
  ],
  acciones: ['visit'],

  init(ex) {
    const { nodes, root } = construirBst([...(ex.inserciones ?? ex.datos ?? [])]);
    const tipo: Recorrido = ex.recorrido ?? 'inorden';
    return { nodes, root, tipo, orden: ordenDe(nodes, root, tipo), k: 0, done: nodes.length === 0 };
  },

  done: (s) => s.done,

  expected: (s) => (s.done ? [] : [{ kind: 'visit', node: etiquetaNodo(s, s.orden[s.k]) }]),

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'El recorrido ya terminó.' };
    if (act.kind !== 'visit') {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En el recorrido di el cruce que visitas, por ejemplo "visita 40".' };
    }
    const i = s.nodes.findIndex((_, k) => norm(etiquetaNodo(s, k)) === norm(act.node));
    if (i < 0) return { ok: false, state: s, error: 'comando-no-valido', message: `No hay un cruce "${act.node}" en el árbol.` };
    const e = s.orden[s.k];
    if (s.orden.indexOf(i) < s.k) {
      return { ok: false, state: s, error: 'orden-recorrido', message: `Embotellamiento: el cruce ${etiquetaNodo(s, i)} ya fue visitado.`, why: 'Cada cruce se anota una sola vez en el recorrido.' };
    }
    if (i !== e) {
      const L = etiquetaNodo(s, i);
      const visit = new Set(s.orden.slice(0, s.k));
      const pend = (r: number | null) => subarbol(s, r).some((x) => !visit.has(x));
      const p = padre(s, i);
      let why = `En ${s.tipo} la regla es: ${REGLA[s.tipo]}.`;
      if (s.tipo === 'preorden') {
        if (p !== null && !visit.has(p)) why = `En preorden un cruce se anota antes que sus avenidas: ${L} no puede ir antes que su cruce padre ${etiquetaNodo(s, p)}.`;
        else if (p !== null && s.nodes[p].r === i && pend(s.nodes[p].l)) why = `Antes de bajar por la avenida derecha de ${etiquetaNodo(s, p)} hay que terminar toda su avenida izquierda.`;
      } else if (s.tipo === 'inorden') {
        if (pend(s.nodes[i].l)) why = `En inorden primero va toda la avenida izquierda de ${L} (los valores menores) y recién después el cruce ${L}.`;
        else {
          let a = i, q = padre(s, a);
          while (q !== null && s.nodes[q].l === a) [a, q] = [q, padre(s, q)];
          if (q !== null && !visit.has(q)) why = `${L} está en la avenida derecha de ${etiquetaNodo(s, q)}: en inorden el cruce ${etiquetaNodo(s, q)} va antes que su avenida derecha.`;
        }
      } else {
        if (pend(s.nodes[i].l) || pend(s.nodes[i].r)) why = `En postorden un cruce se anota al final, cuando sus dos avenidas ya fueron recorridas: ${L} todavía tiene cruces pendientes debajo.`;
        else if (p !== null && s.nodes[p].r === i && pend(s.nodes[p].l)) why = `Antes de la avenida derecha de ${etiquetaNodo(s, p)} se recorre completa su avenida izquierda.`;
      }
      return { ok: false, state: s, error: 'orden-recorrido', message: `Embotellamiento: todavía no le toca al cruce ${L}.`, why };
    }
    const n = clone(s);
    n.k++;
    n.done = n.k >= n.orden.length;
    return { ok: true, state: n, message: `Bien: el inspector anota el ${etiquetaNodo(s, i)} (${n.k}.º de ${n.orden.length}).` };
  },

  line(s) {
    if (s.done) return 0;
    return { preorden: 2, inorden: 4, postorden: 6 }[s.tipo];
  },

  focus: (s) => (s.done ? {} : { indices: s.orden.slice(0, s.k) }),

  intro(s) {
    if (s.done) return 'Recorrido completo.';
    const ya = s.orden.slice(0, s.k).map((i) => etiquetaNodo(s, i));
    return `Recorrido en ${s.tipo} (${REGLA[s.tipo]}). ${ya.length ? `Llevas: ${ya.join(', ')}.` : 'Aún no visitas ningún cruce.'} ¿Qué cruce anota ahora el inspector?`;
  },

  describe(s) {
    const ya = s.orden.slice(0, s.k).map((i) => etiquetaNodo(s, i));
    return `Árbol con raíz ${s.root === null ? '-' : etiquetaNodo(s, s.root)} y ${s.nodes.length} cruces. Recorrido ${s.tipo}. Visitados en orden: [${ya.join(', ')}].`;
  },

  hints(s) {
    if (s.done) return ['', '', ''];
    const e = etiquetaNodo(s, s.orden[s.k]);
    const ult = s.k ? etiquetaNodo(s, s.orden[s.k - 1]) : null;
    return [
      `La regla del ${s.tipo} es: ${REGLA[s.tipo]}. Aplícala desde la raíz, como si fuera una receta recursiva.`,
      ult ? `Acabas de anotar ${ult}. ¿Le quedan avenidas sin recorrer a ese cruce o a su padre?` : '¿El recorrido empieza por la raíz o por el cruce más a la izquierda?',
      `Ejemplo con raíz 2, hijos 1 y 3: preorden 2,1,3; inorden 1,2,3; postorden 1,3,2. Aquí toca "visita ${e}".`,
    ];
  },

  final: (s) => `¡Recorrido ${s.tipo} completo! ${s.orden.map((i) => etiquetaNodo(s, i)).join(', ')}.${s.tipo === 'inorden' ? ' Fíjate: en un árbol de búsqueda el inorden sale ordenado.' : ''}`,
};
