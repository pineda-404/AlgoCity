import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, numerar, op } from './opciones';

/**
 * Búsqueda por rango en un quadtree: el mapa de la ciudad se divide en cuatro barrios
 * (NO, NE, SO, SE) hasta que cada barrio tenga a lo más un lugar. Para encontrar los
 * lugares dentro de una zona se descartan barrios enteros que no la tocan.
 */
export interface QPunto {
  id: string;
  x: number;
  y: number;
}

export interface QNodo {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Índice del lugar que guarda (solo hojas). */
  punto: number | null;
  hijos: number[] | null;
  nombre: string;
}

export interface QuadState {
  puntos: QPunto[];
  rango: [number, number, number, number];
  nodos: QNodo[];
  pila: number[];
  actual: number | null;
  fase: 'region' | 'punto';
  encontrados: number[];
  descartados: number[];
  revisados: number[];
  done: boolean;
  pasos: number;
}

const BARRIOS = ['NO', 'NE', 'SO', 'SE'];

function construir(puntos: QPunto[], idx: number[], x0: number, y0: number, x1: number, y1: number, nombre: string, nodos: QNodo[], prof = 0): number {
  const i = nodos.length;
  nodos.push({ x0, y0, x1, y1, punto: idx.length === 1 ? idx[0] : null, hijos: null, nombre });
  if (idx.length <= 1 || prof >= 6) return i;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const cuad: number[][] = [[], [], [], []];
  for (const k of idx) cuad[(puntos[k].y < my ? 0 : 2) + (puntos[k].x < mx ? 0 : 1)].push(k);
  const cajas: [number, number, number, number][] = [[x0, y0, mx, my], [mx, y0, x1, my], [x0, my, mx, y1], [mx, my, x1, y1]];
  const hijos = cuad.map((c, q) => (c.length ? construir(puntos, c, ...cajas[q], nombre === 'Ciudad' ? BARRIOS[q] : `${nombre}-${BARRIOS[q]}`, nodos, prof + 1) : -1));
  nodos[i].hijos = hijos.filter((h) => h >= 0);
  return i;
}

export const toca = (n: QNodo, r: [number, number, number, number]) => n.x0 <= r[2] && r[0] <= n.x1 && n.y0 <= r[3] && r[1] <= n.y1;
export const dentro = (p: QPunto, r: [number, number, number, number]) => p.x >= r[0] && p.x <= r[2] && p.y >= r[1] && p.y <= r[3];

/** Toma el siguiente barrio de la pila; la ciudad completa (raíz) se explora sola. */
function normalize(s: QuadState): void {
  while (s.actual === null && s.pila.length) {
    s.actual = s.pila.pop()!;
    s.fase = 'region';
    if (s.actual === 0) explorar(s);
  }
  if (s.actual === null) s.done = true;
}

function explorar(s: QuadState): void {
  const n = s.nodos[s.actual!];
  s.revisados.push(s.actual!);
  if (n.hijos) {
    for (let k = n.hijos.length - 1; k >= 0; k--) s.pila.push(n.hijos[k]);
    s.actual = null;
  } else if (n.punto !== null) s.fase = 'punto';
  else s.actual = null;
}

const fmt = (n: QNodo) => `x ${Math.round(n.x0)}–${Math.round(n.x1)}, y ${Math.round(n.y0)}–${Math.round(n.y1)}`;

export const quadtree: Engine<QuadState> = {
  id: 'quadtree',
  nombre: 'Quadtree: búsqueda por rango',
  escena: 'El mapa de la ciudad dividido en barrios NO, NE, SO y SE (y estos en sub-barrios). Para hallar los lugares de una zona se descartan barrios enteros que no la tocan.',
  pseudocodigo: [
    'buscar(nodo, rango):',
    '  si el barrio del nodo no toca el rango: descartarlo completo',
    '  si es hoja con un lugar:',
    '    si el lugar está dentro del rango: incluirlo',
    '  si no: buscar en sus barrios NO, NE, SO, SE',
  ],
  acciones: ['pick'],

  init(ex) {
    const puntos = (ex.puntos ?? []).map((p) => ({ ...p }));
    const rango = ex.rango ?? [25, 25, 75, 75];
    const nodos: QNodo[] = [];
    if (puntos.length) construir(puntos, puntos.map((_, k) => k), 0, 0, 100, 100, 'Ciudad', nodos);
    const s: QuadState = { puntos, rango, nodos, pila: nodos.length ? [0] : [], actual: null, fase: 'region', encontrados: [], descartados: [], revisados: [], done: false, pasos: 0 };
    normalize(s);
    return s;
  },

  done: (s) => s.done,

  expected(s) {
    if (s.done || s.actual === null) return [];
    const n = s.nodos[s.actual];
    if (s.fase === 'punto') return [{ kind: 'pick', option: dentro(s.puntos[n.punto!], s.rango) ? 'incluir' : 'descartar' }];
    return [{ kind: 'pick', option: toca(n, s.rango) ? 'explorar' : 'descartar' }];
  },

  opciones(s): Opcion[] {
    if (s.fase === 'punto') {
      return numerar([
        op('incluir', 'Incluir el lugar (está dentro)', ['incluir', 'incluye', 'incluyelo', 'dentro', 'esta dentro', 'agrega', 'agregalo', 'si esta']),
        op('descartar', 'Descartar el lugar (está fuera)', ['descartar', 'descarta', 'descartalo', 'fuera', 'esta fuera', 'no esta']),
      ]);
    }
    return numerar([
      op('explorar', 'Explorar este barrio (toca la zona)', ['explorar', 'explora', 'exploralo', 'entra', 'entrar', 'revisa', 'toca', 'toca la zona', 'se cruza', 'intersecta']),
      op('descartar', 'Descartar el barrio completo', ['descartar', 'descarta', 'descartalo', 'poda', 'podar', 'no toca', 'no toca la zona', 'ignora', 'fuera']),
    ]);
  },

  step(s, act) {
    if (s.done || s.actual === null) return { ok: false, state: s, message: 'La búsqueda ya terminó.' };
    const d = elegida(act);
    const validas = s.fase === 'punto' ? ['incluir', 'descartar'] : ['explorar', 'descartar'];
    if (!d || !validas.includes(d)) {
      return { ok: false, state: s, error: 'comando-no-valido', message: s.fase === 'punto' ? 'Di "incluir" o "descartar" el lugar.' : 'Di "explorar" o "descartar" el barrio.' };
    }
    const nodo = s.nodos[s.actual];
    const [rx0, ry0, rx1, ry1] = s.rango;
    const zona = `x ${rx0}–${rx1}, y ${ry0}–${ry1}`;
    if (s.fase === 'punto') {
      const p = s.puntos[nodo.punto!];
      const esta = dentro(p, s.rango);
      if ((d === 'incluir') !== esta) {
        return {
          ok: false, state: s, error: 'rango-quadtree', message: `Embotellamiento con ${p.id}.`,
          why: esta
            ? `${p.id} está en (${p.x}, ${p.y}): ${rx0} ≤ ${p.x} ≤ ${rx1} y ${ry0} ≤ ${p.y} ≤ ${ry1}, así que cae dentro de la zona (${zona}).`
            : `${p.id} está en (${p.x}, ${p.y}): ${p.x < rx0 || p.x > rx1 ? `x = ${p.x} queda fuera de ${rx0}–${rx1}` : `y = ${p.y} queda fuera de ${ry0}–${ry1}`}. Que su barrio toque la zona no significa que el lugar esté dentro.`,
        };
      }
      const n = clone(s);
      n.pasos++;
      if (esta) n.encontrados.push(nodo.punto!);
      n.actual = null;
      normalize(n);
      return { ok: true, state: n, message: esta ? `Bien: ${p.id} está dentro de la zona.` : `Bien: ${p.id} queda fuera de la zona.` };
    }
    const t = toca(nodo, s.rango);
    if ((d === 'explorar') !== t) {
      return {
        ok: false, state: s, error: 'rango-quadtree', message: `Embotellamiento en el barrio ${nodo.nombre}.`,
        why: t
          ? `El barrio ${nodo.nombre} (${fmt(nodo)}) se superpone con la zona (${zona}): podría tener lugares dentro, así que hay que explorarlo.`
          : `El barrio ${nodo.nombre} (${fmt(nodo)}) no se cruza con la zona (${zona}): ningún lugar suyo puede estar dentro, así que se descarta completo sin revisarlo. ¡Esa es la ventaja del quadtree!`,
      };
    }
    const n = clone(s);
    n.pasos++;
    if (!t) {
      n.descartados.push(n.actual!);
      n.actual = null;
      normalize(n);
      return { ok: true, state: n, message: `Bien: el barrio ${nodo.nombre} no toca la zona y se descarta completo.` };
    }
    explorar(n);
    normalize(n);
    const queda = nodo.hijos ? `se divide en ${nodo.hijos.length} sub-barrio${nodo.hijos.length === 1 ? '' : 's'} con lugares` : 'tiene un lugar';
    return { ok: true, state: n, message: `Bien: el barrio ${nodo.nombre} toca la zona y ${queda}.` };
  },

  line(s) {
    if (s.done || s.actual === null) return 0;
    return s.fase === 'punto' ? 3 : 1;
  },

  focus: (s) => (s.actual === null ? {} : { indices: [s.actual] }),

  intro(s) {
    if (s.done || s.actual === null) return 'La búsqueda terminó.';
    const n = s.nodos[s.actual];
    if (s.fase === 'punto') {
      const p = s.puntos[n.punto!];
      return `En el barrio ${n.nombre} está ${p.id}, en (${p.x}, ${p.y}). ¿Lo incluyes o lo descartas?`;
    }
    return `Barrio ${n.nombre} (${fmt(n)}). La zona de búsqueda es x ${s.rango[0]}–${s.rango[2]}, y ${s.rango[1]}–${s.rango[3]}. ¿Lo exploras o lo descartas completo?`;
  },

  describe(s) {
    const enc = s.encontrados.map((k) => s.puntos[k].id);
    return `Mapa con ${s.puntos.length} lugares. Zona: x ${s.rango[0]}–${s.rango[2]}, y ${s.rango[1]}–${s.rango[3]}. Encontrados: [${enc.join(', ')}]. Barrios descartados sin revisar: ${s.descartados.length}.`;
  },

  hints(s) {
    if (s.actual === null) return ['', '', ''];
    const n = s.nodos[s.actual];
    if (s.fase === 'punto') {
      const p = s.puntos[n.punto!];
      return [
        'Un lugar está dentro si su x y su y caen las dos dentro de los límites de la zona.',
        `¿${s.rango[0]} ≤ ${p.x} ≤ ${s.rango[2]}? ¿Y ${s.rango[1]} ≤ ${p.y} ≤ ${s.rango[3]}?`,
        `Ejemplo: con la zona x 20–60, y 10–50, el punto (30, 70) queda fuera por su y. Aquí: "${dentro(p, s.rango) ? 'incluir' : 'descartar'}".`,
      ];
    }
    return [
      'Compara los bordes del barrio con los de la zona: si uno termina antes de que empiece el otro (en x o en y), no se tocan.',
      `El barrio va de x ${Math.round(n.x0)} a ${Math.round(n.x1)} y de y ${Math.round(n.y0)} a ${Math.round(n.y1)}. ¿Se superpone con la zona en x y también en y?`,
      `Ejemplo: el barrio x 0–50 y la zona x 60–90 no se tocan, se descarta. Aquí: "${toca(n, s.rango) ? 'explorar' : 'descartar'}".`,
    ];
  },

  final(s) {
    const enc = s.encontrados.map((k) => s.puntos[k].id);
    const ahorro = s.puntos.length - s.revisados.filter((k) => s.nodos[k].punto !== null).length;
    return `¡Búsqueda terminada! En la zona están: ${enc.length ? enc.join(', ') : 'ningún lugar'}. Descartaste ${s.descartados.length} barrio(s) y te ahorraste revisar ${ahorro} lugar(es).`;
  },
};
