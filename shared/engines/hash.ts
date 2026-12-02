import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, numerar, op } from './opciones';

/**
 * Dispersión hash con sondeo lineal: cada clave llega a una calle de lotes numerados
 * 0..m−1. Su lote "de casa" es h(x) = x mod m; si está ocupado (colisión) prueba el lote
 * siguiente, dando la vuelta al final de la calle.
 */
export interface HashState {
  tabla: (number | null)[];
  m: number;
  claves: number[];
  k: number;
  /** Lote que se está probando para la clave actual. */
  sonda: number;
  intentos: number;
  colisiones: number;
  done: boolean;
}

export const h = (x: number, m: number) => ((x % m) + m) % m;

export const hash: Engine<HashState> = {
  id: 'hash',
  nombre: 'Hash con sondeo lineal',
  escena: 'Una calle de lotes numerados: cada edificio va al lote x mod m. Si el lote está ocupado, prueba el siguiente (y al final de la calle vuelve al lote 0).',
  pseudocodigo: [
    'insertar(x):',
    '  i ← x mod m',
    '  mientras tabla[i] está ocupada        // colisión',
    '    i ← (i + 1) mod m',
    '  tabla[i] ← x',
  ],
  acciones: ['pick'],

  init(ex) {
    const claves = [...(ex.datos ?? [])];
    const m = Math.max(claves.length + 1, ex.tamano ?? 7);
    return { tabla: Array(m).fill(null), m, claves, k: 0, sonda: claves.length ? h(claves[0], m) : 0, intentos: 0, colisiones: 0, done: claves.length === 0 };
  },

  done: (s) => s.done,

  expected: (s) => (s.done ? [] : [{ kind: 'pick', option: s.tabla[s.sonda] === null ? 'insertar' : 'siguiente' }]),

  opciones(): Opcion[] {
    return numerar([
      op('insertar', 'Insertar en este lote', ['inserta', 'insertar', 'insertalo', 'aqui', 'coloca', 'colocalo', 'guarda', 'guardalo', 'esta libre', 'libre', 'vacio']),
      op('siguiente', 'Lote ocupado: probar el siguiente', ['siguiente', 'siguiente lote', 'siguiente casilla', 'sondea', 'prueba el siguiente', 'ocupado', 'esta ocupado', 'colision', 'avanza', 'sigue']),
    ]);
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'Todas las claves ya tienen lote.' };
    const d = elegida(act);
    if (d !== 'insertar' && d !== 'siguiente') {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En la tabla hash di "inserta aquí" o "siguiente lote".' };
    }
    const x = s.claves[s.k];
    const ocupado = s.tabla[s.sonda];
    if (d === 'insertar' && ocupado !== null) {
      return {
        ok: false, state: s, error: 'sondeo-lineal',
        message: `Embotellamiento: el lote ${s.sonda} ya tiene al ${ocupado}.`,
        why: `Es una colisión: dos claves no pueden compartir lote. Con sondeo lineal se prueba el lote (${s.sonda} + 1) mod ${s.m} = ${(s.sonda + 1) % s.m}.`,
      };
    }
    if (d === 'siguiente' && ocupado === null) {
      return {
        ok: false, state: s, error: 'sondeo-lineal',
        message: `Embotellamiento: el lote ${s.sonda} está libre.`,
        why: `El ${x} se guarda en el primer lote libre desde h(${x}) = ${h(x, s.m)}. Si lo saltaras, al buscarlo después la sonda se detendría en este hueco y no lo encontraría.`,
      };
    }
    const n = clone(s);
    n.intentos++;
    if (d === 'siguiente') {
      n.colisiones++;
      n.sonda = (n.sonda + 1) % n.m;
      const vuelta = n.sonda === 0 ? ' (dio la vuelta al inicio de la calle)' : '';
      return { ok: true, state: n, message: `Bien: colisión con el ${ocupado}; la sonda pasa al lote ${n.sonda}${vuelta}.` };
    }
    n.tabla[n.sonda] = x;
    const lote = n.sonda;
    n.k++;
    if (n.k >= n.claves.length) n.done = true;
    else n.sonda = h(n.claves[n.k], n.m);
    const lejos = lote !== h(x, n.m) ? ` a ${(lote - h(x, n.m) + n.m) % n.m} lote(s) de su casa` : ' en su propio lote';
    return {
      ok: true, state: n,
      message: `Bien: el ${x} se guarda en el lote ${lote}${lejos}.`,
      milestone: n.done ? undefined : `Llega el ${n.claves[n.k]}: h(${n.claves[n.k]}) = ${n.claves[n.k]} mod ${n.m} = ${n.sonda}.`,
    };
  },

  line: (s) => (s.done ? 4 : 2),

  focus: (s) => (s.done ? {} : { indices: [s.sonda] }),

  intro(s) {
    if (s.done) return 'Todas las claves están en la tabla.';
    const x = s.claves[s.k];
    const casa = h(x, s.m);
    const ocup = s.tabla[s.sonda];
    return `Clave ${x}: h(${x}) = ${x} mod ${s.m} = ${casa}. La sonda mira el lote ${s.sonda}${ocup === null ? '' : ` (ahí hay un edificio)`}. ¿Insertas aquí o pruebas el siguiente?`;
  },

  describe(s) {
    const t = s.tabla.map((v, i) => `${i}:${v ?? '—'}`).join(' ');
    return `Tabla de ${s.m} lotes: ${t}. Pendientes: [${s.claves.slice(s.k).join(', ')}]. Colisiones: ${s.colisiones}.`;
  },

  hints(s) {
    const x = s.claves[s.k] ?? 0;
    const ocup = s.tabla[s.sonda];
    return [
      'Solo importa si el lote que mira la sonda está libre u ocupado.',
      `¿El lote ${s.sonda} tiene algún edificio?`,
      `Ejemplo: con m = 7, el 10 va a 10 mod 7 = 3; si el 3 está ocupado prueba el 4. Aquí el lote ${s.sonda} está ${ocup === null ? `libre: "inserta" el ${x}` : `ocupado por el ${ocup}: "siguiente"`}.`,
    ];
  },

  final(s) {
    const carga = s.claves.length / s.m;
    return `¡Tabla llena de vecinos! ${s.claves.length} claves en ${s.m} lotes (factor de carga ${carga.toFixed(2)}) con ${s.colisiones} colisiones.`;
  },
};
