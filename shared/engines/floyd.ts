import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, numerar, op } from './opciones';

/**
 * Algoritmo de Floyd (liebre y tortuga) sobre una lista enlazada: una avenida de un solo
 * sentido que quizá regresa sobre sí misma. La tortuga avanza 1 cuadra y la liebre 2;
 * si se encuentran hay ciclo, y luego ambas a 1 cuadra encuentran dónde empieza.
 */
export interface FloydState {
  labels: string[];
  /** Siguiente de cada nodo (null = fin de la avenida). */
  next: (number | null)[];
  t: number;
  h: number;
  fase: 1 | 2;
  /** En la fase 1, si ya se movieron (al inicio están juntas sin haberse "encontrado"). */
  movidas: boolean;
  done: boolean;
  resultado: 'ciclo' | 'sin-ciclo' | null;
  pasos: number;
}

type Decision = 'avanza' | 'encuentro' | 'fin';

function correcta(s: FloydState): Decision {
  if (s.fase === 1) {
    if (s.movidas && s.t === s.h) return 'encuentro';
    const h1 = s.next[s.h];
    if (h1 === null || s.next[h1] === null) return 'fin';
    return 'avanza';
  }
  return s.t === s.h ? 'encuentro' : 'avanza';
}

export const floyd: Engine<FloydState> = {
  id: 'floyd',
  nombre: 'Floyd: liebre y tortuga',
  escena: 'Una avenida de un solo sentido que quizá da la vuelta: la tortuga avanza una cuadra y la liebre dos. Si la liebre alcanza a la tortuga, la avenida tiene un circuito.',
  pseudocodigo: [
    'tortuga ← inicio; liebre ← inicio',
    'repetir',
    '  si liebre o liebre.sig es nulo: no hay ciclo',
    '  tortuga ← tortuga.sig; liebre ← liebre.sig.sig',
    'hasta que tortuga = liebre                  // hay ciclo',
    'tortuga ← inicio',
    'mientras tortuga ≠ liebre: ambas avanzan 1',
    'devolver tortuga                            // inicio del ciclo',
  ],
  acciones: ['pick'],

  init(ex) {
    const n = Math.max(2, ex.etiquetas?.length ?? ex.datos?.length ?? 6);
    const labels = ex.etiquetas && ex.etiquetas.length === n ? [...ex.etiquetas] : Array.from({ length: n }, (_, k) => String.fromCharCode(65 + k));
    const next: (number | null)[] = labels.map((_, k) => (k + 1 < n ? k + 1 : null));
    if (ex.cicloEn !== undefined && ex.cicloEn !== null && ex.cicloEn >= 0 && ex.cicloEn < n) next[n - 1] = ex.cicloEn;
    return { labels, next, t: 0, h: 0, fase: 1, movidas: false, done: false, resultado: null, pasos: 0 };
  },

  done: (s) => s.done,

  expected: (s) => (s.done ? [] : [{ kind: 'pick', option: correcta(s) }]),

  opciones(s): Opcion[] {
    if (s.fase === 1) {
      return numerar([
        op('avanza', 'Avanzar: tortuga +1, liebre +2', ['avanza', 'avanzar', 'avancen', 'sigue', 'siguen', 'muevelas', 'mueve', 'siguiente']),
        op('encuentro', '¡Se encontraron!', ['se encontraron', 'encontraron', 'encuentro', 'se cruzan', 'mismo nodo', 'misma cuadra', 'estan juntas', 'hay ciclo', 'encontrado']),
        op('fin', 'La liebre llegó al final: sin ciclo', ['sin ciclo', 'no hay ciclo', 'llego al final', 'final', 'fin', 'no hay circuito', 'nulo']),
      ]);
    }
    return numerar([
      op('avanza', 'Avanzar ambas +1', ['avanza', 'avanzar', 'avancen', 'sigue', 'siguen', 'muevelas', 'mueve', 'siguiente']),
      op('encuentro', 'Aquí empieza el ciclo', ['aqui empieza', 'empieza el ciclo', 'inicio del ciclo', 'se encontraron', 'encontraron', 'encuentro', 'encontrado', 'es aqui']),
    ]);
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'La carrera ya terminó.' };
    const d = elegida(act) as Decision | null;
    if (!d || !['avanza', 'encuentro', 'fin'].includes(d) || (s.fase === 2 && d === 'fin')) {
      return { ok: false, state: s, error: 'comando-no-valido', message: s.fase === 1 ? 'Di "avanza", "se encontraron" o "sin ciclo".' : 'Di "avanza" o "aquí empieza el ciclo".' };
    }
    const ok = correcta(s);
    const T = s.labels[s.t], H = s.labels[s.h];
    if (d !== ok) {
      let why: string;
      if (d === 'encuentro') why = s.t === s.h ? 'Al inicio tortuga y liebre salen juntas: eso no cuenta como encuentro. Primero tienen que moverse.' : `La tortuga está en ${T} y la liebre en ${H}: todavía no están en la misma cuadra.`;
      else if (d === 'fin') why = `La liebre está en ${H} y aún tiene dos cuadras por delante: la avenida no se ha terminado.`;
      else if (ok === 'encuentro') why = s.fase === 1 ? `La tortuga y la liebre están las dos en ${T}: la liebre dio la vuelta y alcanzó a la tortuga, así que hay un ciclo.` : `Las dos están en ${T}: ese es el primer nodo del ciclo.`;
      else why = `Desde ${H} la liebre no puede dar dos saltos: la avenida termina, así que no hay ciclo.`;
      return { ok: false, state: s, error: 'detectar-ciclo', message: 'Embotellamiento en el circuito.', why };
    }
    const n = clone(s);
    n.pasos++;
    if (d === 'fin') {
      n.done = true;
      n.resultado = 'sin-ciclo';
      return { ok: true, state: n, message: `Bien: desde ${H} la liebre llega al final de la avenida. No hay ciclo.` };
    }
    if (d === 'encuentro' && s.fase === 1) {
      n.fase = 2;
      n.t = 0;
      return {
        ok: true, state: n,
        message: `Bien: se encontraron en ${T}, así que hay un ciclo. La tortuga vuelve al inicio (${n.labels[0]}); la liebre se queda en ${H}.`,
        milestone: 'Fase 2: ahora las dos avanzan de a una cuadra. Donde se vuelvan a encontrar empieza el ciclo.',
      };
    }
    if (d === 'encuentro') {
      n.done = true;
      n.resultado = 'ciclo';
      return { ok: true, state: n, message: `Bien: las dos llegan a ${T}. Ahí empieza el circuito.` };
    }
    if (s.fase === 1) {
      n.t = n.next[n.t]!;
      n.h = n.next[n.next[n.h]!]!;
      n.movidas = true;
      return { ok: true, state: n, message: `Bien: la tortuga pasa a ${n.labels[n.t]} y la liebre salta a ${n.labels[n.h]}.` };
    }
    n.t = n.next[n.t]!;
    n.h = n.next[n.h]!;
    return { ok: true, state: n, message: `Bien: la tortuga pasa a ${n.labels[n.t]} y la liebre a ${n.labels[n.h]}.` };
  },

  line(s) {
    if (s.done) return s.resultado === 'ciclo' ? 7 : 2;
    return s.fase === 1 ? 1 : 6;
  },

  focus: (s) => ({ indices: [s.t, s.h] }),

  intro(s) {
    if (s.done) return s.resultado === 'ciclo' ? 'Ya encontraste dónde empieza el ciclo.' : 'La avenida no tiene ciclo.';
    const T = s.labels[s.t], H = s.labels[s.h];
    if (s.fase === 1) return `Tortuga en ${T}, liebre en ${H}. ¿Avanzan, se encontraron o la liebre llegó al final?`;
    return `Fase 2: tortuga en ${T}, liebre en ${H}. ¿Avanzan las dos o aquí empieza el ciclo?`;
  },

  describe(s) {
    const enlaces = s.labels.map((l, k) => `${l}→${s.next[k] === null ? 'fin' : s.labels[s.next[k]!]}`).join(', ');
    return `Lista: ${enlaces}. Tortuga en ${s.labels[s.t]}, liebre en ${s.labels[s.h]}. Fase ${s.fase}${s.fase === 1 ? ' (detectar el ciclo)' : ' (hallar dónde empieza)'}.`;
  },

  hints(s) {
    const ok = correcta(s);
    const T = s.labels[s.t], H = s.labels[s.h];
    if (s.fase === 1) {
      return [
        'Antes de mover, revisa dos cosas: ¿están en la misma cuadra (después de haberse movido)? ¿La liebre tiene dos cuadras por delante?',
        `La tortuga está en ${T} y la liebre en ${H}. ¿Son la misma? ¿Hacia dónde salta la liebre desde ${H}?`,
        `Ejemplo: en A→B→C→B, tras 1 paso T=B, L=C; tras 2, T=C, L=C: ¡se encontraron! Aquí toca "${ok === 'avanza' ? 'avanza' : ok === 'encuentro' ? 'se encontraron' : 'sin ciclo'}".`,
      ];
    }
    return [
      'En la fase 2 las dos avanzan a la misma velocidad; el punto donde coinciden es el inicio del ciclo.',
      `¿La tortuga (${T}) y la liebre (${H}) están en la misma cuadra?`,
      `Ejemplo: la distancia del inicio al ciclo es igual a la que le falta a la liebre para volver a él. Aquí toca "${ok === 'avanza' ? 'avanza' : 'aquí empieza el ciclo'}".`,
    ];
  },

  final(s) {
    if (s.resultado === 'sin-ciclo') return `¡Listo! La avenida termina: no tiene ciclo. Lo comprobaste en ${s.pasos} decisiones sin memoria extra.`;
    let largo = 1;
    for (let k = s.next[s.t]!; k !== s.t; k = s.next[k]!) largo++;
    return `¡Circuito encontrado! Empieza en ${s.labels[s.t]} y tiene ${largo} cuadras. Floyd lo halló con solo dos punteros, sin memoria extra.`;
  },
};
