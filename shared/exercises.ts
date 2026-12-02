import catalogo from '../data/mock/ejercicios.json';
import type { AlgorithmId, ErrorType, Exercise, GraphData, GraphEdge, Level } from './types';
import { expresionValida, tokenizar } from './engines/shunting';

export const CATALOGO: Exercise[] = (catalogo as Exercise[]).map((e) => ({ ...e, origen: 'catalogo' }));

export const NOMBRES: Record<AlgorithmId, string> = {
  bubble: 'Bubble Sort',
  insertion: 'Insertion Sort',
  merge: 'Merge Sort',
  quick: 'Quick Sort',
  binary: 'Búsqueda binaria',
  bst: 'Árbol binario de búsqueda',
  bfs: 'BFS',
  dfs: 'DFS',
  dijkstra: 'Dijkstra',
  heap: 'Heap Sort',
  hash: 'Hash con sondeo lineal',
  traversal: 'Recorridos de árboles',
  avl: 'Rotaciones AVL',
  quadtree: 'Quadtree (rango)',
  hanoi: 'Torres de Hanói',
  floyd: 'Floyd (liebre y tortuga)',
  shunting: 'Shunting-Yard',
};

export const ERROR_LABEL: Record<ErrorType, string> = {
  'decidir-intercambio': 'Decidir si intercambiar',
  'pareja-equivocada': 'Comparar la pareja equivocada',
  'elegir-pivote': 'Ubicar respecto al pivote',
  fusionar: 'Elegir quién entra al fusionar',
  'insertar-bst': 'Elegir el lado en el árbol',
  'visitar-nodo': 'Elegir la siguiente estación',
  'insertar-clave': 'Decidir hasta dónde baja la clave',
  'buscar-mitad': 'Elegir la mitad en la búsqueda',
  'visitar-profundidad': 'Profundizar en el recorrido',
  'hundir-heap': 'Hundir en el montículo',
  'mover-disco': 'Elegir el movimiento de la torre',
  'detectar-ciclo': 'Detectar el ciclo',
  precedencia: 'Respetar la precedencia',
  'orden-recorrido': 'Seguir el orden del recorrido',
  'rotacion-avl': 'Elegir la rotación AVL',
  'sondeo-lineal': 'Resolver colisiones',
  'rango-quadtree': 'Descartar barrios del quadtree',
  'comando-no-valido': 'Comando no válido',
};

export const ERROR_ALGO: Record<ErrorType, AlgorithmId | null> = {
  'decidir-intercambio': 'bubble',
  'pareja-equivocada': 'bubble',
  'elegir-pivote': 'quick',
  fusionar: 'merge',
  'insertar-bst': 'bst',
  'visitar-nodo': 'dijkstra',
  'insertar-clave': 'insertion',
  'buscar-mitad': 'binary',
  'visitar-profundidad': 'dfs',
  'hundir-heap': 'heap',
  'mover-disco': 'hanoi',
  'detectar-ciclo': 'floyd',
  precedencia: 'shunting',
  'orden-recorrido': 'traversal',
  'rotacion-avl': 'avl',
  'sondeo-lineal': 'hash',
  'rango-quadtree': 'quadtree',
  'comando-no-valido': null,
};

export function exercisesFor(alg: AlgorithmId): Exercise[] {
  return CATALOGO.filter((e) => e.algoritmo === alg);
}

export function findExercise(id: string): Exercise | undefined {
  return CATALOGO.find((e) => e.id === id);
}

// ------------------------------------------------------------ generador local de variantes (RF-12)

/** Generador pseudoaleatorio reproducible (para pruebas y para salas). */
export function rng(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 100000) / 100000;
  };
}

const TAM: Record<Level, number> = { basico: 5, intermedio: 7, avanzado: 9 };

/**
 * Crea una variante ajustada al nivel y a los errores del estudiante. Lo usa el servidor
 * cuando el LLM no responde y la PWA cuando no hay conexión.
 */
export function generateVariant(alg: AlgorithmId, nivel: Level, weakSpots: ErrorType[], seed = Date.now()): Exercise {
  const r = rng(seed);
  const n = TAM[nivel];
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const base: Omit<Exercise, 'algoritmo' | 'titulo' | 'metafora'> = { id: `v-${alg}-${seed}`, nivel, origen: 'generador' };

  if (alg === 'binary') {
    const valores = new Set<number>();
    while (valores.size < n + 2) valores.add(int(1, 99));
    const datos = [...valores].sort((a, b) => a - b);
    // Si falla eligiendo la mitad, a veces busca un valor que no está (obliga a llegar al tramo vacío).
    const ausente = weakSpots.includes('buscar-mitad') && r() < 0.4;
    let objetivo = datos[int(0, datos.length - 1)];
    if (ausente) for (let v = 2; v < 99; v++) if (!valores.has(v)) { objetivo = v; break; }
    return { ...base, algoritmo: 'binary', titulo: 'Edificio por encontrar', metafora: ausente ? '¿Está o no está? Revisa con cuidado cada mitad.' : 'Una avenida ordenada generada para ti.', datos, objetivo };
  }

  const distintos = (k: number, a: number, b: number) => {
    const v = new Set<number>();
    while (v.size < k) v.add(int(a, b));
    return [...v];
  };

  if (alg === 'heap') {
    const cerca = weakSpots.includes('hundir-heap');
    const datos = cerca ? Array.from({ length: n }, () => int(3, 9)) : distintos(n, 1, 60);
    return { ...base, algoritmo: 'heap', titulo: 'Montículo nuevo', metafora: cerca ? 'Torres de alturas parecidas: mira bien cuál es el hijo mayor.' : 'Un montículo de torres generado para ti.', datos };
  }

  if (alg === 'hash') {
    const tamano = nivel === 'basico' ? 7 : nivel === 'intermedio' ? 11 : 13;
    const k = nivel === 'basico' ? 5 : nivel === 'intermedio' ? 8 : 10;
    // Para practicar colisiones se eligen claves que caen en pocos lotes.
    const choques = weakSpots.includes('sondeo-lineal');
    const casas = choques ? [int(0, tamano - 1), int(0, tamano - 1)] : null;
    const usados = new Set<number>();
    const datos: number[] = [];
    while (datos.length < k) {
      const x = casas ? casas[datos.length % 2] + tamano * int(1, 8) : int(1, 99);
      if (!usados.has(x)) {
        usados.add(x);
        datos.push(x);
      }
    }
    return { ...base, algoritmo: 'hash', titulo: 'Calle por llenar', metafora: choques ? 'Muchas claves comparten lote: prepárate para colisiones.' : 'Una calle de lotes generada para ti.', datos, tamano };
  }

  if (alg === 'traversal' || alg === 'avl') {
    const inserciones = distintos(n + (alg === 'avl' ? 1 : 0), 5, 95);
    if (alg === 'avl' && weakSpots.includes('rotacion-avl')) inserciones.sort((a, b) => a - b); // fuerza rotaciones
    const recorridos = ['preorden', 'inorden', 'postorden'] as const;
    return alg === 'traversal'
      ? { ...base, algoritmo: 'traversal', titulo: 'Inspección nueva', metafora: 'Un sistema de avenidas generado para ti.', inserciones, recorrido: recorridos[int(0, 2)] }
      : { ...base, algoritmo: 'avl', titulo: 'Avenidas por balancear', metafora: 'Valores generados para ti: mantén el árbol parejo.', inserciones };
  }

  if (alg === 'quadtree') {
    const nombres = ['Mercado', 'Parque', 'Museo', 'Hospital', 'Colegio', 'Teatro', 'Estación', 'Plaza', 'Banco', 'Iglesia'];
    const puntos = nombres.slice(0, Math.min(10, n + 1)).map((id) => ({ id, x: int(4, 96), y: int(4, 96) }));
    const x0 = int(10, 45), y0 = int(10, 45);
    return { ...base, algoritmo: 'quadtree', titulo: 'Zona por revisar', metafora: 'Lugares y zona de búsqueda generados para ti.', puntos, rango: [x0, y0, x0 + int(25, 45), y0 + int(25, 45)] };
  }

  if (alg === 'hanoi') {
    const discos = nivel === 'basico' ? 3 : nivel === 'intermedio' ? 4 : 5;
    return { ...base, algoritmo: 'hanoi', titulo: `Mudanza de ${discos} pisos`, metafora: `Una torre de ${discos} pisos: ${2 ** discos - 1} movimientos como mínimo.`, discos };
  }

  if (alg === 'floyd') {
    const largo = n + 1;
    const etiquetas = 'ABCDEFGHIJKL'.slice(0, largo).split('');
    const sin = !weakSpots.includes('detectar-ciclo') && r() < 0.25;
    return { ...base, algoritmo: 'floyd', titulo: sin ? 'Avenida por revisar' : 'Circuito escondido', metafora: '¿Tiene circuito esta avenida? Usa la liebre y la tortuga.', etiquetas, cicloEn: sin ? null : int(0, largo - 2) };
  }

  if (alg === 'shunting') {
    const ops = weakSpots.includes('precedencia') ? ['+', '*', '-', '/', '^'] : ['+', '-', '*', '/'];
    const partes: string[] = [String(int(1, 9))];
    const k = nivel === 'basico' ? 2 : nivel === 'intermedio' ? 3 : 4;
    for (let j = 0; j < k; j++) partes.push(ops[int(0, ops.length - 1)], String(int(1, 9)));
    if (nivel !== 'basico') {
      // Paréntesis alrededor de una suma o resta.
      const i = 2 * int(0, k - 1);
      partes.splice(i + 3, 0, ')');
      partes.splice(i, 0, '(');
    }
    return { ...base, algoritmo: 'shunting', titulo: 'Tren por ordenar', metafora: 'Una expresión generada para ti.', expresion: partes.join(' ') };
  }

  if (alg === 'bubble' || alg === 'insertion' || alg === 'quick' || alg === 'merge') {
    let datos: number[];
    const cerca = (alg === 'bubble' && weakSpots.includes('decidir-intercambio')) || (alg === 'insertion' && weakSpots.includes('insertar-clave')) || (alg === 'quick' && weakSpots.includes('elegir-pivote')) || (alg === 'merge' && weakSpots.includes('fusionar'));
    if (cerca) {
      // Valores parecidos y repetidos: obligan a mirar la condición con cuidado.
      const centro = int(4, 8);
      datos = Array.from({ length: n }, () => centro + int(-2, 2));
    } else {
      datos = Array.from({ length: n }, () => int(1, alg === 'bubble' ? 9 : 99));
    }
    const titulo = alg === 'insertion' ? 'Edificios por acomodar' : alg === 'bubble' ? 'Avenida nueva' : alg === 'quick' ? 'Barrio por partir' : 'Barrios por fusionar';
    return { ...base, algoritmo: alg, titulo, metafora: cerca ? 'Edificios de alturas muy parecidas: fíjate bien en cada comparación.' : 'Una avenida generada para ti.', datos };
  }

  if (alg === 'bst') {
    const valores = new Set<number>();
    const raiz = int(40, 60);
    valores.add(raiz);
    const zigzag = weakSpots.includes('insertar-bst');
    while (valores.size < n + 1) {
      valores.add(zigzag ? raiz + (valores.size % 2 ? -1 : 1) * int(1, 25) : int(5, 95));
    }
    return { ...base, algoritmo: 'bst', titulo: 'Avenidas por trazar', metafora: zigzag ? 'Valores que alternan a ambos lados del primer cruce.' : 'Un sistema de avenidas generado para ti.', inserciones: [...valores] };
  }

  // Grafos: una red conexa con algunos empates para practicar la decisión.
  const letras = 'ABCDEFGHIJ'.slice(0, Math.min(n, 8)).split('');
  const aristas: GraphEdge[] = [];
  for (let k = 1; k < letras.length; k++) {
    const u = letras[int(0, k - 1)];
    aristas.push(alg === 'dijkstra' ? [u, letras[k], int(1, 9)] : [u, letras[k]]);
  }
  const extra = Math.floor(letras.length / 2);
  for (let k = 0; k < extra; k++) {
    const u = letras[int(0, letras.length - 1)], v = letras[int(0, letras.length - 1)];
    if (u !== v && !aristas.some(([p, q]) => (p === u && q === v) || (p === v && q === u))) {
      aristas.push(alg === 'dijkstra' ? [u, v, int(1, 9)] : [u, v]);
    }
  }
  const grafo: GraphData = { nodos: letras, aristas, coords: circleLayout(letras) };
  return {
    ...base, algoritmo: alg, grafo, inicio: 'A', destino: letras[letras.length - 1],
    titulo: alg === 'bfs' ? 'Red de metro nueva' : alg === 'dfs' ? 'Red por explorar' : 'Ruta por calcular',
    metafora: alg === 'bfs' ? 'Una red de metro generada para ti.' : alg === 'dfs' ? 'Un laberinto de estaciones generado para ti.' : 'Tramos con tiempos generados para ti.',
  };
}

export function circleLayout(nodes: string[]): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  nodes.forEach((n, i) => {
    const ang = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    out[n] = [50 + 38 * Math.cos(ang), 50 + 38 * Math.sin(ang)];
  });
  return out;
}

// ------------------------------------------------------------ datos propios del estudiante

export interface ParseResult {
  ok: boolean;
  exercise?: Exercise;
  error?: string;
}

/** Convierte lo que escribe el estudiante (su práctica, su tarea) en un ejercicio. */
export function parseCustom(alg: AlgorithmId, texto: string, inicio?: string, destino?: string): ParseResult {
  const id = `propio-${alg}-${Date.now()}`;
  const base: Exercise = { id, algoritmo: alg, titulo: 'Tus datos', metafora: 'Ejercicio armado con tus propios datos.', nivel: 'intermedio', origen: 'propio' };
  const numeros = (t: string) => (t.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  if (alg === 'hanoi') {
    const d = numeros(texto)[0];
    if (!d || d < 1 || d > 6 || !Number.isInteger(d)) return { ok: false, error: 'Escribe cuántos pisos tiene la torre (de 1 a 6).' };
    return { ok: true, exercise: { ...base, discos: d, metafora: `Tu torre de ${d} pisos.` } };
  }
  if (alg === 'shunting') {
    const tokens = tokenizar(texto);
    if (!expresionValida(tokens)) return { ok: false, error: 'La expresión no es válida. Usa números, + - * / ^ y paréntesis, por ejemplo: (2 + 3) * 4' };
    if (tokens.length > 21) return { ok: false, error: 'Usa una expresión más corta (hasta 21 símbolos).' };
    return { ok: true, exercise: { ...base, expresion: tokens.join(' ') } };
  }
  if (alg === 'floyd') {
    const nums = numeros(texto);
    const largo = nums[0];
    if (!largo || largo < 2 || largo > 12 || !Number.isInteger(largo)) return { ok: false, error: 'Escribe cuántas cuadras tiene la avenida (de 2 a 12).' };
    const destinoTxt = (inicio ?? '').trim();
    let cicloEn: number | null = null;
    if (destinoTxt) {
      const c = Number(destinoTxt);
      if (!Number.isInteger(c) || c < 1 || c > largo) return { ok: false, error: `La cuadra de regreso debe ser un número de 1 a ${largo} (o déjala vacía si no hay ciclo).` };
      cicloEn = c - 1;
    }
    const etiquetas = 'ABCDEFGHIJKL'.slice(0, largo).split('');
    return { ok: true, exercise: { ...base, etiquetas, cicloEn, metafora: cicloEn === null ? 'Tu avenida, sin regreso.' : `Tu avenida: la última cuadra regresa a ${etiquetas[cicloEn]}.` } };
  }
  if (alg === 'quadtree') {
    const puntos: { id: string; x: number; y: number }[] = [];
    for (const l of texto.split(/\n|;/).map((x) => x.trim()).filter(Boolean)) {
      const m = l.match(/^(.*?)[\s,:]+(-?\d+(?:\.\d+)?)[\s,]+(-?\d+(?:\.\d+)?)$/);
      if (!m) return { ok: false, error: `No entiendo la línea "${l}". Usa: Nombre x y (por ejemplo: Biblioteca 40 80).` };
      const [x, y] = [Number(m[2]), Number(m[3])];
      if (x < 0 || x > 100 || y < 0 || y > 100) return { ok: false, error: 'Las coordenadas van de 0 a 100.' };
      if (puntos.some((p) => p.x === x && p.y === y)) return { ok: false, error: 'Dos lugares no pueden estar en el mismo punto.' };
      puntos.push({ id: m[1].trim() || `P${puntos.length + 1}`, x, y });
    }
    if (puntos.length < 2 || puntos.length > 12) return { ok: false, error: 'Escribe entre 2 y 12 lugares, uno por línea.' };
    const r = numeros(inicio ?? '');
    if (r.length !== 4 || r[0] >= r[2] || r[1] >= r[3]) return { ok: false, error: 'Escribe la zona como x0 y0 x1 y1 (por ejemplo: 20 20 60 70).' };
    return { ok: true, exercise: { ...base, puntos, rango: [r[0], r[1], r[2], r[3]] } };
  }
  if (alg === 'heap' || alg === 'hash' || alg === 'traversal' || alg === 'avl') {
    const nums = numeros(texto);
    if (nums.length < 2) return { ok: false, error: 'Escribe al menos 2 números separados por comas o espacios.' };
    if (nums.length > 12) return { ok: false, error: 'Usa como máximo 12 números para que la ciudad se vea bien.' };
    if (nums.some((x) => Math.abs(x) > 999 || !Number.isInteger(x))) return { ok: false, error: 'Usa números enteros entre -999 y 999.' };
    if (alg !== 'heap' && new Set(nums).size !== nums.length) return { ok: false, error: 'No repitas números: cada clave debe ser distinta.' };
    if (alg === 'heap') return { ok: true, exercise: { ...base, datos: nums } };
    if (alg === 'hash') {
      const m = Number(inicio || 0) || Math.max(7, nums.length + 2);
      if (!Number.isInteger(m) || m <= nums.length || m > 20) return { ok: false, error: `El tamaño de la tabla debe ser un entero mayor que la cantidad de claves (${nums.length}) y como máximo 20.` };
      return { ok: true, exercise: { ...base, datos: nums, tamano: m } };
    }
    if (alg === 'avl') return { ok: true, exercise: { ...base, inserciones: nums } };
    const rec = (['preorden', 'inorden', 'postorden'] as const).find((x) => (inicio ?? '').toLowerCase().startsWith(x.slice(0, 3))) ?? 'inorden';
    return { ok: true, exercise: { ...base, inserciones: nums, recorrido: rec } };
  }
  if (alg === 'bubble' || alg === 'insertion' || alg === 'merge' || alg === 'quick' || alg === 'bst' || alg === 'binary') {
    const nums = (texto.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    if (nums.length < 2) return { ok: false, error: 'Escribe al menos 2 números separados por comas o espacios.' };
    if (nums.length > 12) return { ok: false, error: 'Usa como máximo 12 números para que la ciudad se vea bien.' };
    if (nums.some((x) => Math.abs(x) > 999)) return { ok: false, error: 'Usa números entre -999 y 999.' };
    const ex: Exercise = { id, algoritmo: alg, titulo: 'Tus datos', metafora: 'Ejercicio armado con tus propios datos.', nivel: 'intermedio', origen: 'propio' };
    if (alg === 'bst') ex.inserciones = nums;
    else if (alg === 'binary') {
      // En la búsqueda binaria el campo "inicio" trae el valor a buscar.
      const obj = Number(String(inicio ?? '').replace(',', '.'));
      if (!inicio || !Number.isFinite(obj)) return { ok: false, error: 'Escribe el valor que quieres buscar.' };
      ex.datos = [...nums].sort((a, b) => a - b);
      ex.objetivo = obj;
      ex.metafora = 'Tus datos ordenados de menor a mayor (la búsqueda binaria lo necesita).';
    } else ex.datos = nums;
    return { ok: true, exercise: ex };
  }
  // Grafo: una arista por línea: "A B 4" o "A - B : 4"
  const aristas: GraphEdge[] = [];
  const nodos: string[] = [];
  const lineas = texto.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
  for (const l of lineas) {
    let u: string, v: string, w: string | undefined;
    if (/[-—]/.test(l)) {
      // Nombres con espacios: "Puerta 3 - Biblioteca : 4"
      const [a, ...resto] = l.split(/\s*[-—]\s*/);
      const m = resto.join(' ').match(/^(.+?)(?:\s*[:=,]\s*|\s+)(\d+(?:\.\d+)?)$/);
      u = a;
      v = m ? m[1] : resto.join(' ');
      w = m ? m[2] : undefined;
    } else {
      const tokens = l.split(/[\s,]+/);
      if (tokens.length < 2 || tokens.length > 3) return { ok: false, error: `No entiendo la línea "${l}". Usa el formato: A B 4 (o "Puerta 3 - Biblioteca : 4" si los nombres tienen espacios).` };
      [u, v, w] = tokens;
    }
    if (!u || !v) return { ok: false, error: `No entiendo la línea "${l}". Usa el formato: A B 4` };
    if (w !== undefined && !/^\d+(\.\d+)?$/.test(w)) return { ok: false, error: `El tiempo del tramo "${l}" debe ser un número.` };
    if (alg === 'dijkstra' && !w) return { ok: false, error: `Falta el tiempo del tramo en "${l}". Ejemplo: A B 4` };
    if (w && Number(w) < 0) return { ok: false, error: 'Dijkstra no admite tramos negativos.' };
    for (const x of [u.trim(), v.trim()]) if (!nodos.includes(x)) nodos.push(x);
    aristas.push(w ? [u.trim(), v.trim(), Number(w)] : [u.trim(), v.trim()]);
  }
  if (nodos.length < 2) return { ok: false, error: 'Escribe al menos un tramo, por ejemplo: A B 4' };
  if (nodos.length > 10) return { ok: false, error: 'Usa como máximo 10 estaciones.' };
  const ini = inicio && nodos.includes(inicio.trim()) ? inicio.trim() : nodos[0];
  const fin = destino && nodos.includes(destino.trim()) ? destino.trim() : undefined;
  return {
    ok: true,
    exercise: {
      id, algoritmo: alg, titulo: 'Tu red', metafora: 'Red armada con tus propios datos.', nivel: 'intermedio', origen: 'propio',
      grafo: { nodos, aristas, coords: circleLayout(nodos) }, inicio: ini, destino: fin,
    },
  };
}

/** Valida una variante que propone el LLM antes de usarla (nunca se confía a ciegas). */
export function validateExercise(ex: Partial<Exercise>, alg: AlgorithmId): ex is Exercise {
  if (!ex || ex.algoritmo !== alg) return false;
  const enteros = (a: unknown, min: number, max: number): a is number[] => Array.isArray(a) && a.length >= min && a.length <= max && a.every((x) => Number.isInteger(x) && Math.abs(x) <= 999);
  if (alg === 'hanoi') return Number.isInteger(ex.discos) && ex.discos! >= 1 && ex.discos! <= 6;
  if (alg === 'shunting') return typeof ex.expresion === 'string' && expresionValida(tokenizar(ex.expresion)) && tokenizar(ex.expresion).length <= 25;
  if (alg === 'floyd') {
    const n = ex.etiquetas?.length ?? 0;
    return n >= 2 && n <= 12 && new Set(ex.etiquetas).size === n && (ex.cicloEn === null || ex.cicloEn === undefined || (Number.isInteger(ex.cicloEn) && ex.cicloEn >= 0 && ex.cicloEn < n));
  }
  if (alg === 'heap') return enteros(ex.datos, 3, 12);
  if (alg === 'hash') return enteros(ex.datos, 2, 12) && new Set(ex.datos).size === ex.datos.length && Number.isInteger(ex.tamano) && ex.tamano! > ex.datos.length && ex.tamano! <= 20;
  if (alg === 'traversal' || alg === 'avl') return enteros(ex.inserciones, 3, 12) && new Set(ex.inserciones).size === ex.inserciones.length && (alg === 'avl' || ['preorden', 'inorden', 'postorden'].includes(ex.recorrido ?? ''));
  if (alg === 'quadtree') {
    const p = ex.puntos, r = ex.rango;
    return Array.isArray(p) && p.length >= 2 && p.length <= 12 && p.every((q) => typeof q.id === 'string' && q.x >= 0 && q.x <= 100 && q.y >= 0 && q.y <= 100)
      && new Set(p.map((q) => `${q.x},${q.y}`)).size === p.length
      && Array.isArray(r) && r.length === 4 && r[0] < r[2] && r[1] < r[3];
  }
  if (alg === 'bst') return Array.isArray(ex.inserciones) && ex.inserciones.length >= 3 && ex.inserciones.length <= 12 && ex.inserciones.every(Number.isFinite);
  if (alg === 'binary') {
    const d = ex.datos;
    return Array.isArray(d) && d.length >= 3 && d.length <= 12 && d.every(Number.isFinite) && d.every((x, i) => i === 0 || d[i - 1] <= x) && typeof ex.objetivo === 'number';
  }
  if (alg === 'bfs' || alg === 'dfs' || alg === 'dijkstra') {
    const g = ex.grafo;
    if (!g || !Array.isArray(g.nodos) || !Array.isArray(g.aristas) || g.nodos.length < 3 || g.nodos.length > 10) return false;
    return g.aristas.every((a) => Array.isArray(a) && g.nodos.includes(a[0]) && g.nodos.includes(a[1]) && (alg !== 'dijkstra' || (typeof a[2] === 'number' && a[2] >= 0)));
  }
  return Array.isArray(ex.datos) && ex.datos.length >= 3 && ex.datos.length <= 12 && ex.datos.every(Number.isFinite);
}
