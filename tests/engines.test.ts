import { describe, expect, it } from 'vitest';
import { ENGINES, solve, pathTo, type GraphState, type BstState } from '../shared/engines';
import { CATALOGO, generateVariant, parseCustom } from '../shared/exercises';
import { ALGORITHMS, type Exercise } from '../shared/types';

const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe('motores: cada ejercicio del catálogo se resuelve siguiendo las acciones esperadas', () => {
  for (const ex of CATALOGO) {
    it(`${ex.id} (${ex.algoritmo})`, () => {
      const eng = ENGINES[ex.algoritmo];
      const s0 = eng.init(ex);
      const acciones = solve(eng, s0);
      let s = s0;
      for (const a of acciones) s = eng.step(s, a).state;
      expect(eng.done(s)).toBe(true);
      if (['bubble', 'merge', 'quick'].includes(ex.algoritmo)) expect((s as { a: number[] }).a).toEqual(sorted(ex.datos!));
    });
  }
});

describe('variantes generadas y datos aleatorios', () => {
  for (const alg of ALGORITHMS) {
    it(`${alg}: 30 variantes se resuelven`, () => {
      for (let seed = 1; seed <= 30; seed++) {
        const ex = generateVariant(alg, seed % 3 === 0 ? 'avanzado' : 'basico', seed % 2 ? ['decidir-intercambio', 'elegir-pivote', 'fusionar', 'insertar-bst'] : [], seed);
        const eng = ENGINES[alg];
        let s = eng.init(ex);
        for (const a of solve(eng, s)) s = eng.step(s, a).state;
        expect(eng.done(s)).toBe(true);
        // Los algoritmos de ordenamiento (y la búsqueda binaria, que ordena al iniciar) dejan la avenida ordenada.
        if (ex.datos && alg !== 'hash') expect((s as { a: number[] }).a).toEqual(sorted(ex.datos));
      }
    });
  }
});

describe('validación de pasos (RF-08)', () => {
  const ex = CATALOGO.find((e) => e.id === 'e01')!;
  it('bubble: avanzar cuando 5 < 8 es correcto, intercambiar es error', () => {
    const s = ENGINES.bubble.init(ex);
    const mal = ENGINES.bubble.step(s, { kind: 'swap' });
    expect(mal.ok).toBe(false);
    expect(mal.error).toBe('decidir-intercambio');
    expect(mal.why).toContain('5 ≤ 8');
    expect(mal.state).toBe(s);
    expect(ENGINES.bubble.step(s, { kind: 'skip' }).ok).toBe(true);
  });
  it('bubble: nombrar una pareja que no se compara es "pareja-equivocada"', () => {
    const s = ENGINES.bubble.init(ex);
    const r = ENGINES.bubble.step(s, { kind: 'swap', values: [3, 6] });
    expect(r.error).toBe('pareja-equivocada');
  });
  it('bubble: la parada temprana termina si una pasada no tiene intercambios', () => {
    const e: Exercise = { id: 't', algoritmo: 'bubble', titulo: '', metafora: '', nivel: 'basico', datos: [1, 2, 3, 4] };
    const s = ENGINES.bubble.init(e);
    expect(solve(ENGINES.bubble, s)).toHaveLength(3);
  });
  it('quick: 80 frente al pivote 70 va a la derecha', () => {
    const e = CATALOGO.find((x) => x.id === 'e04')!;
    let s = ENGINES.quick.init(e);
    s = ENGINES.quick.step(s, { kind: 'left' }).state; // 10 ≤ 70
    const r = ENGINES.quick.step(s, { kind: 'left' });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('elegir-pivote');
  });
  it('merge: con empate se aceptan ambos lados', () => {
    const e: Exercise = { id: 't', algoritmo: 'merge', titulo: '', metafora: '', nivel: 'basico', datos: [5, 5] };
    const s = ENGINES.merge.init(e);
    expect(ENGINES.merge.expected(s)).toHaveLength(2);
  });
  it('bst: 30 < 50 gira a la izquierda y se construye', () => {
    const e = CATALOGO.find((x) => x.id === 'e05')!;
    const s = ENGINES.bst.init(e) as BstState;
    expect(ENGINES.bst.step(s, { kind: 'right' }).error).toBe('insertar-bst');
    const r = ENGINES.bst.step(s, { kind: 'left' });
    expect((r.state as BstState).nodes).toHaveLength(2);
  });
  it('bfs: no se puede saltar al siguiente nivel', () => {
    const e = CATALOGO.find((x) => x.id === 'e12')!;
    let s = ENGINES.bfs.init(e) as GraphState;
    s = ENGINES.bfs.step(s, { kind: 'visit', node: 'A' }).state;
    expect(ENGINES.bfs.step(s, { kind: 'visit', node: 'D' }).error).toBe('visitar-nodo');
    expect(ENGINES.bfs.step(s, { kind: 'visit', node: 'C' }).ok).toBe(true);
  });
  it('dijkstra: ruta del campus Puerta 3 → CTIC es la más corta', () => {
    const e = CATALOGO.find((x) => x.id === 'e07')!;
    let s = ENGINES.dijkstra.init(e) as GraphState;
    for (const a of solve(ENGINES.dijkstra, s)) s = ENGINES.dijkstra.step(s, a).state;
    expect(s.dist['CTIC']).toBe(10);
    expect(pathTo(s, 'CTIC')).toEqual(['Puerta 3', 'Pab. Central', 'Pab. R (FC)', 'CTIC']);
  });
  it('dijkstra: fijar una estación que no es la más cercana es error', () => {
    const e = CATALOGO.find((x) => x.id === 'e13')!;
    let s = ENGINES.dijkstra.init(e) as GraphState;
    s = ENGINES.dijkstra.step(s, { kind: 'visit', node: 'A' }).state;
    const r = ENGINES.dijkstra.step(s, { kind: 'visit', node: 'B' });
    expect(r.ok).toBe(false);
    expect(r.why).toContain('C');
  });
});

describe('datos propios del estudiante', () => {
  it('arreglo con comas o espacios', () => {
    expect(parseCustom('bubble', '9, 3 7;1').exercise?.datos).toEqual([9, 3, 7, 1]);
  });
  it('grafo con nombres con espacios', () => {
    const r = parseCustom('dijkstra', 'Puerta 3 - Biblioteca : 4\nBiblioteca - CTIC 8', 'Puerta 3', 'CTIC');
    expect(r.ok).toBe(true);
    expect(r.exercise?.grafo?.aristas).toEqual([['Puerta 3', 'Biblioteca', 4], ['Biblioteca', 'CTIC', 8]]);
  });
  it('dijkstra exige tiempos', () => {
    expect(parseCustom('dijkstra', 'A B').ok).toBe(false);
  });
});

describe('algoritmos nuevos (entrega final)', () => {
  it('insertion: la clave camina a la izquierda y se detiene a tiempo', () => {
    const e = CATALOGO.find((x) => x.id === 'e14')!; // [5, 2, 4, 6, 1]
    const s = ENGINES.insertion.init(e);
    expect(ENGINES.insertion.step(s, { kind: 'skip' }).error).toBe('insertar-clave'); // 5 > 2: debe intercambiar
    const r = ENGINES.insertion.step(s, { kind: 'swap' });
    expect(r.ok).toBe(true);
    expect((r.state as { a: number[] }).a).toEqual([2, 5, 4, 6, 1]);
  });
  it('insertion: intercambiar cuando el vecino ya es menor es error', () => {
    const e: Exercise = { id: 't', algoritmo: 'insertion', titulo: '', metafora: '', nivel: 'basico', datos: [1, 3, 2] };
    const s = ENGINES.insertion.init(e);
    expect(ENGINES.insertion.step(s, { kind: 'swap' }).error).toBe('insertar-clave');
  });
  it('binary: encuentra 23 y rechaza la mitad equivocada', () => {
    const e = CATALOGO.find((x) => x.id === 'e16')!; // medio = 17, objetivo 23
    const s = ENGINES.binary.init(e);
    expect(ENGINES.binary.step(s, { kind: 'left' }).error).toBe('buscar-mitad');
    expect(ENGINES.binary.step(s, { kind: 'found' }).error).toBe('buscar-mitad');
    let t = s;
    for (const a of solve(ENGINES.binary, s)) t = ENGINES.binary.step(t, a).state;
    expect((t as { found: number }).found).toBe(4);
  });
  it('binary: un valor ausente termina con el tramo vacío', () => {
    const e = CATALOGO.find((x) => x.id === 'e17')!; // 45 no está
    let s = ENGINES.binary.init(e);
    for (const a of solve(ENGINES.binary, s)) s = ENGINES.binary.step(s, a).state;
    expect(ENGINES.binary.done(s)).toBe(true);
    expect((s as { found: number | null }).found).toBeNull();
  });
  it('binary: los datos propios se ordenan y necesitan objetivo', () => {
    const r = parseCustom('binary', '9 3 7 1', '7');
    expect(r.exercise?.datos).toEqual([1, 3, 7, 9]);
    expect(r.exercise?.objetivo).toBe(7);
    expect(parseCustom('binary', '9 3 7 1').ok).toBe(false);
  });
  it('dfs: empieza en el inicio, profundiza y regresa', () => {
    const e = CATALOGO.find((x) => x.id === 'e19')!;
    let s = ENGINES.dfs.init(e) as GraphState;
    expect(ENGINES.dfs.step(s, { kind: 'visit', node: 'CTIC' }).error).toBe('visitar-profundidad');
    s = ENGINES.dfs.step(s, { kind: 'visit', node: 'Puerta 3' }).state as GraphState;
    expect(ENGINES.dfs.step(s, { kind: 'visit', node: 'CTIC' }).error).toBe('visitar-profundidad'); // no es vecina
    for (const a of solve(ENGINES.dfs, s)) s = ENGINES.dfs.step(s, a).state as GraphState;
    expect(s.order).toHaveLength(6);
    expect(s.queue).toHaveLength(0);
  });
});
