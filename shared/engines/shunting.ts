import type { Engine, Opcion } from './engine';
import { clone } from './engine';
import { elegida, numerar, op } from './opciones';

/**
 * Shunting-Yard (Dijkstra): patio de maniobras que convierte una expresión infija en
 * postfija. Los vagones-número van directo a la vía de salida; los vagones-operador
 * esperan en la vía muerta (la pila) hasta que les toque según su precedencia.
 */
export interface ShuntingState {
  tokens: string[];
  k: number;
  pila: string[];
  salida: string[];
  done: boolean;
  pasos: number;
}

type Decision = 'salida' | 'apilar' | 'desapilar';

const PREC: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 };
const esOp = (t: string) => t in PREC;
const derecha = (t: string) => t === '^';

/** Separa la expresión en símbolos: números, variables, operadores y paréntesis. */
export function tokenizar(expr: string): string[] {
  return (expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d+(?:\.\d+)?|[A-Za-z]\w*|[-+*/^()]/g) ?? []);
}

/** Verifica que la expresión tenga paréntesis balanceados y alterne operandos y operadores. */
export function expresionValida(tokens: string[]): boolean {
  let prof = 0;
  let esperaOperando = true;
  for (const t of tokens) {
    if (t === '(') {
      if (!esperaOperando) return false;
      prof++;
    } else if (t === ')') {
      if (esperaOperando) return false;
      prof--;
      if (prof < 0) return false;
    } else if (esOp(t)) {
      if (esperaOperando) return false;
      esperaOperando = true;
    } else {
      if (!esperaOperando) return false;
      esperaOperando = false;
    }
  }
  return prof === 0 && !esperaOperando && tokens.length > 0;
}

function correcta(s: ShuntingState): Decision {
  if (s.k >= s.tokens.length) return 'desapilar';
  const t = s.tokens[s.k];
  const cima = s.pila[s.pila.length - 1];
  if (t === '(') return 'apilar';
  if (t === ')') return 'desapilar';
  if (!esOp(t)) return 'salida';
  if (cima && esOp(cima) && (PREC[cima] > PREC[t] || (PREC[cima] === PREC[t] && !derecha(t)))) return 'desapilar';
  return 'apilar';
}

export const shunting: Engine<ShuntingState> = {
  id: 'shunting',
  nombre: 'Shunting-Yard',
  escena: 'Un patio de maniobras de trenes: los vagones-número pasan directo a la vía de salida y los vagones-operador esperan en una vía muerta (la pila) hasta que les toque.',
  pseudocodigo: [
    'para cada símbolo t de la expresión',
    '  si t es número: enviarlo a la salida',
    '  si t es "(": apilarlo',
    '  si t es ")": desapilar a la salida hasta el "(" y descartarlo',
    '  si t es operador:',
    '    mientras la cima tenga mayor precedencia (o igual y t asocia a la izquierda)',
    '      desapilar la cima a la salida',
    '    apilar t',
    'al final: desapilar todo a la salida',
  ],
  acciones: ['pick'],

  init(ex) {
    const tokens = tokenizar(ex.expresion ?? '3 + 4 * 2');
    return { tokens, k: 0, pila: [], salida: [], done: tokens.length === 0, pasos: 0 };
  },

  done: (s) => s.done,

  expected: (s) => (s.done ? [] : [{ kind: 'pick', option: correcta(s) }]),

  opciones(): Opcion[] {
    return numerar([
      op('salida', 'Enviar a la salida', ['salida', 'a la salida', 'enviar', 'envia', 'manda', 'mandalo', 'escribe', 'escribir', 'output']),
      op('apilar', 'Apilar en la vía de espera', ['apila', 'apilar', 'apilalo', 'push', 'a la pila', 'espera', 'que espere', 'via de espera', 'via muerta']),
      op('desapilar', 'Desapilar la cima a la salida', ['desapila', 'desapilar', 'desapilalo', 'pop', 'saca la cima', 'saca de la pila', 'saca el operador', 'vacia la pila']),
    ]);
  },

  step(s, act) {
    if (s.done) return { ok: false, state: s, message: 'La expresión ya está convertida.' };
    const d = elegida(act) as Decision | null;
    if (!d || !['salida', 'apilar', 'desapilar'].includes(d)) {
      return { ok: false, state: s, error: 'comando-no-valido', message: 'En el patio di "a la salida", "apila" o "desapila".' };
    }
    const ok = correcta(s);
    const t = s.tokens[s.k];
    const cima = s.pila[s.pila.length - 1];
    if (d !== ok) {
      let why: string;
      if (s.k >= s.tokens.length) why = 'Ya no quedan símbolos por leer: todo lo que espera en la pila pasa a la salida.';
      else if (d === 'desapilar' && !cima) why = 'La vía de espera está vacía: no hay nada que desapilar.';
      else if (!esOp(t) && t !== '(' && t !== ')') why = `${t} es un número (operando): los operandos pasan directo a la salida, en el mismo orden en que llegan.`;
      else if (t === '(') why = 'Un paréntesis que abre siempre se apila: marca hasta dónde desapilar cuando llegue el ")".';
      else if (t === ')') why = `Al llegar ")" se desapila a la salida hasta encontrar el "(" (la cima ahora es "${cima}").`;
      else if (d === 'salida') why = `${t} es un operador: nunca va directo a la salida; primero espera en la pila.`;
      else if (ok === 'desapilar') why = PREC[cima] > PREC[t]
        ? `La cima "${cima}" tiene mayor precedencia que "${t}": debe salir antes, así que se desapila primero.`
        : `"${cima}" y "${t}" tienen la misma precedencia y "${t}" asocia a la izquierda: la operación que llegó antes ("${cima}") se resuelve primero.`;
      else why = !cima || cima === '('
        ? `La vía de espera ${cima ? 'tiene un "(" en la cima' : 'está vacía'}: el operador "${t}" se apila.`
        : PREC[cima] < PREC[t]
          ? `"${t}" tiene mayor precedencia que la cima "${cima}": se apila encima sin sacar nada.`
          : `"${t}" (potencia) asocia a la derecha: con igual precedencia se apila encima sin desapilar.`;
      return { ok: false, state: s, error: 'precedencia', message: 'Embotellamiento en el patio de maniobras.', why };
    }
    const n = clone(s);
    n.pasos++;
    let message: string;
    if (d === 'salida') {
      n.salida.push(t);
      n.k++;
      message = `Bien: el ${t} pasa directo a la salida.`;
    } else if (d === 'apilar') {
      n.pila.push(t);
      n.k++;
      message = `Bien: "${t}" espera en la vía muerta.`;
    } else {
      const c = n.pila.pop()!;
      if (c === '(') {
        n.k++; // se descarta el par de paréntesis
        message = 'Bien: se encontró el "(": el par de paréntesis se descarta.';
      } else {
        n.salida.push(c);
        message = `Bien: "${c}" sale de la pila hacia la salida.`;
      }
    }
    n.done = n.k >= n.tokens.length && n.pila.length === 0;
    return { ok: true, state: n, message, milestone: !s.done && n.k >= n.tokens.length && s.k < s.tokens.length && !n.done ? 'Se leyó toda la expresión: ahora se vacía la pila.' : undefined };
  },

  line(s) {
    if (s.done || s.k >= s.tokens.length) return 8;
    const t = s.tokens[s.k];
    if (t === '(') return 2;
    if (t === ')') return 3;
    if (!esOp(t)) return 1;
    return 4;
  },

  focus: (s) => ({ indices: s.k < s.tokens.length ? [s.k] : [] }),

  intro(s) {
    if (s.done) return 'La expresión ya está en notación postfija.';
    if (s.k >= s.tokens.length) return `No quedan símbolos. En la pila espera "${s.pila[s.pila.length - 1]}". ¿Qué haces?`;
    const t = s.tokens[s.k];
    const cima = s.pila[s.pila.length - 1];
    return `Llega "${t}". ${cima ? `En la cima de la pila está "${cima}".` : 'La pila está vacía.'} ¿A la salida, apilar o desapilar?`;
  },

  describe(s) {
    return `Expresión: ${s.tokens.join(' ')}. Por leer: ${s.tokens.slice(s.k).join(' ') || 'nada'}. Pila (de abajo a la cima): [${s.pila.join(' ')}]. Salida: ${s.salida.join(' ') || 'vacía'}.`;
  },

  hints(s) {
    const ok = correcta(s);
    const t = s.tokens[s.k] ?? '';
    const cima = s.pila[s.pila.length - 1];
    const accion = { salida: 'a la salida', apilar: 'apila', desapilar: 'desapila' }[ok];
    return [
      'Números directo a la salida; "(" a la pila; ")" vacía hasta el "("; un operador espera, pero antes saca a los de mayor o igual precedencia.',
      esOp(t) && cima && esOp(cima)
        ? `¿Quién se resuelve primero: "${cima}" (en la cima) o "${t}" (el que llega)? Recuerda: ^ antes que * y /, y estos antes que + y −.`
        : `¿"${t || cima}" es un número, un paréntesis o un operador?`,
      `Ejemplo: en 3 + 4 * 2, el * se apila sobre el + (mayor precedencia); en 6 - 2 + 1, el + saca primero al - (igual precedencia). Aquí: "${accion}".`,
    ];
  },

  final: (s) => `¡Tren armado! En postfija: ${s.salida.join(' ')}${valor(s.salida)}.`,
};

/** Evalúa la postfija si solo tiene números (para mostrar el resultado). */
function valor(post: string[]): string {
  const p: number[] = [];
  for (const t of post) {
    if (!esOp(t)) {
      const x = Number(t);
      if (!Number.isFinite(x)) return '';
      p.push(x);
      continue;
    }
    const b = p.pop(), a = p.pop();
    if (a === undefined || b === undefined) return '';
    p.push(t === '+' ? a + b : t === '-' ? a - b : t === '*' ? a * b : t === '/' ? a / b : a ** b);
  }
  return p.length === 1 ? ` (vale ${+p[0].toFixed(3)})` : '';
}
