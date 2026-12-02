import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, op } from './opciones';

/**
 * Árbol AVL: se inserta como en un árbol de búsqueda (girando en cada cruce) y, tras cada
 * inserción, el estudiante decide si el sistema de avenidas sigue balanceado o qué
 * rotación lo equilibra (LL, RR, LR o RL).
 */
export interface AvlNode {
  v: number;
  l: number | null;
  r: number | null;
}

export type CasoAvl = 'ok' | 'LL' | 'RR' | 'LR' | 'RL';

export interface AvlState {
  nodes: AvlNode[];
  root: number | null;
  queue: number[];
  k: number;
  cursor: number | null;
  fase: 'bajar' | 'balance';
  /** Último nodo insertado (para resaltarlo). */
  nuevo: number | null;
  done: boolean;
  rotaciones: number;
}

export function altura(s: { nodes: AvlNode[] }, i: number | null): number {
  return i === null ? 0 : 1 + Math.max(altura(s, s.nodes[i].l), altura(s, s.nodes[i].r));
}

/** Factor de balance: altura izquierda − altura derecha. */
export function factor(s: { nodes: AvlNode[] }, i: number): number {
  return altura(s, s.nodes[i].l) - altura(s, s.nodes[i].r);
}

/** Camino desde la raíz hasta el nodo i (incluido). */
function camino(s: AvlState, i: number): number[] {
  const out: number[] = [];
  let c = s.root;
  const x = s.nodes[i].v;
  while (c !== null) {
    out.push(c);
    if (c === i) break;
    c = x < s.nodes[c].v ? s.nodes[c].l : s.nodes[c].r;
  }
  return out;
}

/** Nodo desbalanceado más profundo en el camino del último insertado y su caso. */
export function diagnostico(s: AvlState): { z: number | null; caso: CasoAvl } {
  if (s.nuevo === null) return { z: null, caso: 'ok' };
  const path = camino(s, s.nuevo);
  for (let k = path.length - 2; k >= 0; k--) {
    const z = path[k];
    const bf = factor(s, z);
    if (Math.abs(bf) > 1) {
      const y = path[k + 1];
      const x = path[k + 2] ?? y;
      const p1 = s.nodes[z].l === y ? 'L' : 'R';
      const p2 = s.nodes[y].l === x ? 'L' : 'R';
      return { z, caso: (p1 + p2) as CasoAvl };
    }
  }
  return { z: null, caso: 'ok' };
}

function rotDer(s: AvlState, y: number): number {
  const x = s.nodes[y].l!;
  s.nodes[y].l = s.nodes[x].r;
  s.nodes[x].r = y;
  return x;
}

function rotIzq(s: AvlState, x: number): number {
  const y = s.nodes[x].r!;
  s.nodes[x].r = s.nodes[y].l;
  s.nodes[y].l = x;
  return y;
}

function reemplazar(s: AvlState, viejo: number, nuevo: number, padre: number | null) {
  if (padre === null) s.root = nuevo;
  else if (s.nodes[padre].l === viejo) s.nodes[padre].l = nuevo;
  else s.nodes[padre].r = nuevo;
}

function siguienteClave(s: AvlState) {
  s.k++;
  s.fase = 'bajar';
  s.cursor = s.root;
  if (s.k >= s.queue.length) {
    s.done = true;
    s.cursor = null;
  }
}

const NOMBRE_CASO: Record<CasoAvl, string> = {
  ok: 'sin rotación',
  LL: 'rotación simple a la derecha (caso LL)',
  RR: 'rotación simple a la izquierda (caso RR)',
  LR: 'rotación doble izquierda-derecha (caso LR)',
  RL: 'rotación doble derecha-izquierda (caso RL)',
};

const lado = (c: string) => (c === 'L' ? 'izquierda' : 'derecha');

export const avl: Engine<AvlState> = {
  id: 'avl',
  nombre: 'Rotaciones AVL',
  escena: 'Un sistema de avenidas que se mantiene parejo: si un lado de un cruce queda dos niveles más largo que el otro, se rota el cruce para equilibrar el tráfico.',
  pseudocodigo: [
    'insertar x como en un árbol de búsqueda',
    'subir desde x revisando el factor de balance (alt. izq − alt. der)',
    'si |factor(z)| ≤ 1 en todos: está balanceado',
    'caso LL: rotar z a la derecha',
    'caso RR: rotar z a la izquierda',
    'caso LR: rotar el hijo a la izquierda y luego z a la derecha',
    'caso RL: rotar el hijo a la derecha y luego z a la izquierda',
  ],
  acciones: ['left', 'right', 'pick'],

  init(ex) {
    const queue = [...(ex.inserciones ?? ex.datos ?? [])];
    const s: AvlState = { nodes: [], root: null, queue, k: 0, cursor: null, fase: 'bajar', nuevo: null, done: queue.length === 0, rotaciones: 0 };
    if (queue.length) {
      s.nodes.push({ v: queue[0], l: null, r: null });
      s.root = 0;
      s.nuevo = 0;
      s.k = 0;
      siguienteClave(s);
    }
    return s;
  },

  done: (s) => s.done,

  expected(s) {
    if (s.done) return [];
    if (s.fase === 'balance') return [{ kind: 'pick', option: diagnostico(s).caso }];
    return s.queue[s.k] < s.nodes[s.cursor!].v ? [{ kind: 'left' }] : [{ kind: 'right' }];
  },

  opciones(s): Opcion[] | null {
    if (s.fase !== 'balance') return null;
    return [
      op('ok', 'Está balanceado', ['balanceado', 'esta balanceado', 'equilibrado', 'sin rotacion', 'no rotar', 'ninguna', 'no hace falta'], '1'),
      op('LL', 'Rotación simple derecha (LL)', ['ll', 'caso ll', 'rotacion derecha', 'rotacion simple derecha', 'simple derecha', 'simple a la derecha', 'rotar a la derecha', 'izquierda izquierda'], '2'),
      op('RR', 'Rotación simple izquierda (RR)', ['rr', 'caso rr', 'rotacion izquierda', 'rotacion simple izquierda', 'simple izquierda', 'simple a la izquierda', 'rotar a la izquierda', 'derecha derecha'], '3'),
      op('LR', 'Doble izquierda-derecha (LR)', ['lr', 'caso lr', 'doble izquierda derecha', 'izquierda derecha', 'doble lr'], '4'),
      op('RL', 'Doble derecha-izquierda (RL)', ['rl', 'caso rl', 'doble derecha izquierda', 'derecha izquierda', 'doble rl'], '5'),
    ];
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'Todas las avenidas están construidas.' };
    if (s.fase === 'bajar') {
      if (act.kind !== 'left' && act.kind !== 'right') {
        return { ok: false, state: s, error: 'comando-no-valido', message: `Primero ubica el ${s.queue[s.k]}: di "izquierda" o "derecha" en cada cruce.` };
      }
      const x = s.queue[s.k], v = s.nodes[s.cursor!].v;
      const izq = x < v;
      if ((act.kind === 'left') !== izq) {
        return {
          ok: false, state: s, error: 'insertar-bst',
          message: `Embotellamiento: el ${x} tomó la avenida equivocada en el cruce ${v}.`,
          why: `${x} ${izq ? '<' : '≥'} ${v}: igual que en un árbol de búsqueda, los menores van a la izquierda y los mayores a la derecha.`,
        };
      }
      const n = clone(s);
      const nodo = n.nodes[n.cursor!];
      const hijo = izq ? nodo.l : nodo.r;
      if (hijo !== null) {
        n.cursor = hijo;
        return { ok: true, state: n, message: `Bien: ${x} ${izq ? '<' : '≥'} ${v}, sigue por la ${lado(izq ? 'L' : 'R')} hasta el cruce ${n.nodes[hijo].v}.` };
      }
      n.nodes.push({ v: x, l: null, r: null });
      if (izq) nodo.l = n.nodes.length - 1;
      else nodo.r = n.nodes.length - 1;
      n.nuevo = n.nodes.length - 1;
      n.fase = 'balance';
      n.cursor = null;
      return { ok: true, state: n, message: `Bien: el ${x} se construye a la ${lado(izq ? 'L' : 'R')} del ${v}. Revisa los factores de balance.` };
    }
    const elegido = elegida(act) as CasoAvl | null;
    if (!elegido || !(elegido in NOMBRE_CASO)) {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'Ahora decide: "está balanceado" o el nombre de la rotación (LL, RR, LR o RL).' };
    }
    const { z, caso } = diagnostico(s);
    if (elegido !== caso) {
      let why: string;
      if (z === null) why = 'Todos los cruces tienen factor de balance −1, 0 o 1: el árbol sigue siendo AVL y no hace falta rotar.';
      else {
        const path = camino(s, s.nuevo!);
        const kz = path.indexOf(z);
        const y = path[kz + 1], x = path[kz + 2] ?? y;
        const p1 = s.nodes[z].l === y ? 'L' : 'R';
        const p2 = s.nodes[y].l === x ? 'L' : 'R';
        const bf = factor(s, z);
        why = `El cruce ${s.nodes[z].v} quedó con factor ${bf > 0 ? '+' : ''}${bf}: su lado ${bf > 0 ? 'izquierdo' : 'derecho'} es 2 niveles más alto. Desde ${s.nodes[z].v}, el ${s.queue[s.k]} bajó primero a la ${lado(p1)} y luego a la ${lado(p2)}.`;
      }
      return { ok: false, state: s, error: 'rotacion-avl', message: 'Embotellamiento: esa decisión no equilibra el sistema de avenidas.', why };
    }
    const n = clone(s);
    let message: string;
    if (z === null) {
      message = `Bien: todos los cruces tienen factor −1, 0 o 1. El árbol sigue balanceado.`;
    } else {
      const path = camino(n, n.nuevo!);
      const kz = path.indexOf(z);
      const padre = kz > 0 ? path[kz - 1] : null;
      let nueva: number;
      if (caso === 'LL') nueva = rotDer(n, z);
      else if (caso === 'RR') nueva = rotIzq(n, z);
      else if (caso === 'LR') {
        n.nodes[z].l = rotIzq(n, n.nodes[z].l!);
        nueva = rotDer(n, z);
      } else {
        n.nodes[z].r = rotDer(n, n.nodes[z].r!);
        nueva = rotIzq(n, z);
      }
      reemplazar(n, z, nueva, padre);
      n.rotaciones++;
      message = `Bien: ${NOMBRE_CASO[caso]} sobre el ${s.nodes[z].v}. Ahora el ${n.nodes[nueva].v} ocupa ese cruce y el árbol vuelve a estar balanceado.`;
    }
    siguienteClave(n);
    return { ok: true, state: n, message, milestone: n.done ? undefined : `Ahora llega el ${n.queue[n.k]}.` };
  },

  line(s) {
    if (s.done) return 2;
    // En la fase de balance se resalta la revisión, no el caso (sería revelar la respuesta).
    return s.fase === 'bajar' ? 0 : 1;
  },

  focus: (s) => (s.fase === 'bajar' && s.cursor !== null ? { indices: [s.cursor] } : s.nuevo !== null ? { indices: [s.nuevo] } : {}),

  intro(s) {
    if (s.done) return 'Todas las avenidas están construidas y balanceadas.';
    if (s.fase === 'bajar') return `Insertando ${s.queue[s.k]}. Estás en el cruce ${s.nodes[s.cursor!].v}: ¿izquierda o derecha?`;
    return `Se construyó el ${s.queue[s.k]}. Mira los factores de balance: ¿está balanceado o qué rotación hace falta?`;
  },

  describe(s) {
    const fac = s.nodes.map((n, i) => `${n.v} (f ${factor(s, i) > 0 ? '+' : ''}${factor(s, i)})`).join(', ');
    return `AVL con raíz ${s.root === null ? '-' : s.nodes[s.root].v} y altura ${altura(s, s.root)}. Cruces y factores: ${fac}. Pendientes: [${s.queue.slice(s.fase === 'balance' ? s.k + 1 : s.k).join(', ')}].`;
  },

  hints(s) {
    if (s.fase === 'bajar') {
      const x = s.queue[s.k], v = s.nodes[s.cursor!].v;
      return ['Primero se inserta como en un árbol de búsqueda: compara con el cruce.', `¿${x} es menor que ${v}?`, `Aquí ${x} ${x < v ? '<' : '≥'} ${v}: di "${x < v ? 'izquierda' : 'derecha'}".`];
    }
    const { caso } = diagnostico(s);
    return [
      'Sube desde el cruce nuevo hacia la raíz: el primer cruce con factor +2 o −2 es el que se rota.',
      'Si el desbalance está en una línea recta (izquierda-izquierda o derecha-derecha) basta una rotación simple; si hace zigzag, se necesita una doble.',
      `Ejemplo: insertar 30, 20, 10 deja al 30 con factor +2 en línea recta a la izquierda (LL) y se rota a la derecha. Aquí: ${NOMBRE_CASO[caso]}.`,
    ];
  },

  final: (s) => `¡AVL construido! ${s.nodes.length} cruces, altura ${altura(s, s.root)} y ${s.rotaciones} rotación${s.rotaciones === 1 ? '' : 'es'}. Un árbol de búsqueda sin balancear podría tener altura ${s.nodes.length}.`,
};
