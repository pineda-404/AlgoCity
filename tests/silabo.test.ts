import { describe, expect, it } from 'vitest';
import { ENGINES, solve, avlDiagnostico, avlFactor, type AvlState, type HeapState, type ShuntingState, type TraversalState, type HashState, type FloydState, type QuadState, type HanoiState } from '../shared/engines';
import { CATALOGO, exercisesFor, generateVariant, parseCustom, validateExercise } from '../shared/exercises';
import { parseCommand } from '../shared/commands';
import { ALGORITHMS, type AlgorithmId, type Exercise } from '../shared/types';

const NUEVOS: AlgorithmId[] = ['heap', 'hanoi', 'floyd', 'shunting', 'traversal', 'avl', 'hash', 'quadtree'];
const ex = (id: string) => CATALOGO.find((e) => e.id === id)!;

function resolver<S>(e: Exercise): { s: S; pasos: number } {
  const eng = ENGINES[e.algoritmo];
  let s = eng.init(e);
  const acciones = solve(eng, s);
  for (const a of acciones) s = eng.step(s, a).state;
  expect(eng.done(s)).toBe(true);
  return { s: s as S, pasos: acciones.length };
}

describe('algoritmos del sílabo: catálogo', () => {
  it('hay 17 algoritmos y cada uno tiene al menos 2 ejercicios', () => {
    expect(ALGORITHMS).toHaveLength(17);
    for (const a of ALGORITHMS) expect(exercisesFor(a).length, a).toBeGreaterThanOrEqual(2);
  });

  it('todos los ejercicios del catálogo se resuelven y son válidos', () => {
    for (const e of CATALOGO) {
      expect(validateExercise(e, e.algoritmo), e.id).toBe(true);
      resolver(e);
    }
  });

  it('las variantes generadas son válidas y se resuelven (varias semillas y niveles)', () => {
    for (const a of NUEVOS) {
      for (const nivel of ['basico', 'intermedio', 'avanzado'] as const) {
        for (let seed = 1; seed <= 15; seed++) {
          const v = generateVariant(a, nivel, seed % 2 ? [] : (['hundir-heap', 'rotacion-avl', 'sondeo-lineal', 'precedencia', 'detectar-ciclo'] as const).slice(), seed * 7919);
          expect(validateExercise(v, a), `${a} ${nivel} ${seed}: ${JSON.stringify(v)}`).toBe(true);
          resolver(v);
        }
      }
    }
  });

  it('cada motor marca como error una acción incorrecta con su tipo', () => {
    const tipo: Record<string, string> = { heap: 'hundir-heap', hanoi: 'mover-disco', floyd: 'detectar-ciclo', shunting: 'precedencia', traversal: 'orden-recorrido', avl: 'insertar-bst', hash: 'sondeo-lineal', quadtree: 'rango-quadtree' };
    for (const a of NUEVOS) {
      const e = exercisesFor(a)[0];
      const eng = ENGINES[a];
      const s = eng.init(e);
      const bien = eng.expected(s)[0];
      const opciones = eng.opciones?.(s)?.map((o) => o.action) ?? eng.acciones.filter((k) => k !== 'visit' && k !== 'pick').map((k) => ({ kind: k }));
      const mal = a === 'traversal' ? { kind: 'visit' as const, node: String((s as TraversalState).nodes.find((_, i) => i !== (s as TraversalState).orden[0])!.v) } : opciones.find((o) => JSON.stringify(o) !== JSON.stringify(bien))!;
      const r = eng.step(s, mal as never);
      expect(r.ok, a).toBe(false);
      expect(r.error, a).toBe(tipo[a]);
      expect(r.why, a).toBeTruthy();
    }
  });
});

describe('algoritmos del sílabo: resultados', () => {
  it('Heap Sort deja la avenida ordenada', () => {
    const { s } = resolver<HeapState>(ex('e21'));
    expect(s.a).toEqual([1, 3, 8, 12, 17, 25, 34]);
  });

  it('Hanói usa exactamente 2^n − 1 movimientos y deja la torre en C', () => {
    expect(resolver<HanoiState>(ex('e22')).pasos).toBe(7);
    const { s, pasos } = resolver<HanoiState>(ex('e23'));
    expect(pasos).toBe(15);
    expect(s.torres.C).toEqual([4, 3, 2, 1]);
  });

  it('Hanói rechaza poner un piso ancho sobre uno angosto', () => {
    const eng = ENGINES.hanoi;
    let s = eng.init(ex('e22'));
    s = eng.step(s, { kind: 'pick', option: 'AC' }).state;
    const r = eng.step(s, { kind: 'pick', option: 'AC' });
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/ancho/);
  });

  it('Floyd encuentra el inicio del ciclo o detecta que no hay', () => {
    const c = resolver<FloydState>(ex('e24')).s;
    expect(c.resultado).toBe('ciclo');
    expect(c.labels[c.t]).toBe('C');
    expect(resolver<FloydState>(ex('e26')).s.labels[resolver<FloydState>(ex('e26')).s.t]).toBe('Teatro');
    expect(resolver<FloydState>(ex('e25')).s.resultado).toBe('sin-ciclo');
  });

  it('Shunting-Yard produce la postfija correcta (precedencia, paréntesis y ^ a la derecha)', () => {
    expect(resolver<ShuntingState>(ex('e33')).s.salida.join(' ')).toBe('3 4 2 * +');
    expect(resolver<ShuntingState>(ex('e34')).s.salida.join(' ')).toBe('1 2 + 3 * 4 2 / -');
    expect(resolver<ShuntingState>(ex('e39')).s.salida.join(' ')).toBe('2 3 2 ^ ^ 5 1 - 2 * -');
    expect(ENGINES.shunting.final(resolver<ShuntingState>(ex('e33')).s)).toContain('vale 11');
  });

  it('los recorridos visitan en el orden de cada regla', () => {
    const orden = (id: string) => { const { s } = resolver<TraversalState>(ex(id)); return s.orden.map((i) => s.nodes[i].v); };
    expect(orden('e27')).toEqual([50, 30, 20, 40, 70]);
    expect(orden('e28')).toEqual([10, 20, 30, 40, 50, 60, 70]);
    expect(orden('e29')).toEqual([15, 30, 35, 25, 55, 75, 65, 45]);
  });

  it('AVL: el catálogo cubre las cuatro rotaciones y el árbol queda balanceado', () => {
    const casos = new Set<string>();
    for (const e of exercisesFor('avl')) {
      const eng = ENGINES.avl;
      let s = eng.init(e) as AvlState;
      while (!eng.done(s)) {
        if (s.fase === 'balance') casos.add(avlDiagnostico(s).caso);
        s = eng.step(s, eng.expected(s)[0]).state;
      }
      s.nodes.forEach((_, i) => expect(Math.abs(avlFactor(s, i))).toBeLessThanOrEqual(1));
      const inorden: number[] = [];
      const go = (i: number | null) => { if (i === null) return; go(s.nodes[i].l); inorden.push(s.nodes[i].v); go(s.nodes[i].r); };
      go(s.root);
      expect(inorden).toEqual([...e.inserciones!].sort((a, b) => a - b));
    }
    expect([...casos].sort()).toEqual(['LL', 'LR', 'RL', 'RR', 'ok']);
  });

  it('hash con sondeo lineal: colisiones y vuelta al inicio de la calle', () => {
    expect(resolver<HashState>(ex('e35')).s.tabla).toEqual([null, 22, 15, 10, 31, 4, null]);
    const { s } = resolver<HashState>(ex('e36'));
    expect(s.tabla[0]).toBe(42);
    expect(s.colisiones).toBeGreaterThan(5);
  });

  it('quadtree: encuentra solo los lugares de la zona y descarta barrios', () => {
    const a = resolver<QuadState>(ex('e37')).s;
    expect(a.encontrados.map((k) => a.puntos[k].id).sort()).toEqual(['Biblioteca', 'Comedor', 'Pab. Central']);
    const b = resolver<QuadState>(ex('e38')).s;
    expect(b.encontrados.map((k) => b.puntos[k].id).sort()).toEqual(['Colegio', 'Museo']);
    expect(b.descartados.length).toBeGreaterThan(0);
  });
});

describe('algoritmos del sílabo: comandos y datos propios', () => {
  const ctx = (alg: AlgorithmId, id: string) => {
    const eng = ENGINES[alg];
    const s = eng.init(ex(id));
    return { acciones: eng.acciones, opciones: eng.opciones?.(s) };
  };
  it('las opciones se eligen por voz, por número o por frase', () => {
    expect(parseCommand('mueve de A a C', ctx('hanoi', 'e22'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'AC' } });
    expect(parseCommand('de b a c', ctx('hanoi', 'e22'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'BC' } });
    expect(parseCommand('apila', ctx('shunting', 'e33'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'apilar' } });
    expect(parseCommand('saca de la pila', ctx('shunting', 'e33'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'desapilar' } });
    expect(parseCommand('se encontraron', ctx('floyd', 'e24'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'encuentro' } });
    expect(parseCommand('opción 2', ctx('hash', 'e35'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'siguiente' } });
    expect(parseCommand('está ocupado', ctx('hash', 'e35'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'siguiente' } });
    expect(parseCommand('descarta el barrio', ctx('quadtree', 'e37'))).toEqual({ type: 'action', action: { kind: 'pick', option: 'descartar' } });
    // Los comandos generales siguen funcionando con opciones.
    expect(parseCommand('dame una pista', ctx('hash', 'e35')).type).toBe('hint');
    expect(parseCommand('¿por qué apilo?', ctx('shunting', 'e33')).type).toBe('ask');
  });

  it('AVL: "rotación simple derecha" elige LL y "izquierda" baja por el árbol', () => {
    const eng = ENGINES.avl;
    let s = eng.init(ex('e32')) as AvlState;
    expect(parseCommand('izquierda', { acciones: eng.acciones, opciones: eng.opciones!(s) }).type).toBe('action');
    s = eng.step(s, { kind: 'left' }).state; // 20 < 30
    s = eng.step(s, eng.expected(s)[0]).state; // balanceado
    s = eng.step(s, { kind: 'left' }).state;
    s = eng.step(s, { kind: 'left' }).state; // 10 bajo 20
    expect(parseCommand('rotación simple a la derecha', { acciones: eng.acciones, opciones: eng.opciones!(s) })).toEqual({ type: 'action', action: { kind: 'pick', option: 'LL' } });
  });

  it('acepta datos propios para los nuevos algoritmos', () => {
    expect(parseCustom('hanoi', '4').exercise?.discos).toBe(4);
    expect(parseCustom('shunting', '(2+3)*4').exercise?.expresion).toBe('( 2 + 3 ) * 4');
    expect(parseCustom('shunting', '2 + * 3').ok).toBe(false);
    expect(parseCustom('floyd', '6', '3').exercise?.cicloEn).toBe(2);
    expect(parseCustom('hash', '5 12 19', '7').exercise?.tamano).toBe(7);
    expect(parseCustom('hash', '5 12 19', '2').ok).toBe(false);
    expect(parseCustom('traversal', '50 30 70', 'postorden').exercise?.recorrido).toBe('postorden');
    expect(parseCustom('quadtree', 'Biblioteca 40 80\nComedor 60 20', '30 10 70 50').exercise?.puntos).toHaveLength(2);
    for (const r of [parseCustom('heap', '5 1 9'), parseCustom('avl', '3 2 1'), parseCustom('quadtree', 'A 1 1\nB 90 90', '0 0 50 50')]) {
      expect(r.ok).toBe(true);
      resolver(r.exercise!);
    }
  });
});
