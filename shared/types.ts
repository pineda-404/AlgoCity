/** Tipos compartidos entre la PWA, el servidor y las pruebas. */

export type AlgorithmId =
  | 'bubble' | 'insertion' | 'merge' | 'quick' | 'heap'
  | 'binary' | 'hash'
  | 'bst' | 'traversal' | 'avl' | 'quadtree'
  | 'hanoi' | 'floyd' | 'shunting'
  | 'bfs' | 'dfs' | 'dijkstra';
export const ALGORITHMS: AlgorithmId[] = [
  'bubble', 'insertion', 'merge', 'quick', 'heap',
  'binary', 'hash',
  'bst', 'traversal', 'avl', 'quadtree',
  'hanoi', 'floyd', 'shunting',
  'bfs', 'dfs', 'dijkstra',
];

/** Familias del sílabo de Algoritmos 1 / Fundamentos, para agrupar el catálogo. */
export const FAMILIAS: { titulo: string; algoritmos: AlgorithmId[] }[] = [
  { titulo: 'Ordenamiento', algoritmos: ['bubble', 'insertion', 'merge', 'quick', 'heap'] },
  { titulo: 'Búsqueda y dispersión', algoritmos: ['binary', 'hash'] },
  { titulo: 'Árboles', algoritmos: ['bst', 'traversal', 'avl', 'quadtree'] },
  { titulo: 'Recursión, listas y pilas', algoritmos: ['hanoi', 'floyd', 'shunting'] },
  { titulo: 'Grafos', algoritmos: ['bfs', 'dfs', 'dijkstra'] },
];

/** Tipos de error que alimentan el perfil adaptativo (RF-13). */
export type ErrorType =
  | 'decidir-intercambio'
  | 'pareja-equivocada'
  | 'elegir-pivote'
  | 'fusionar'
  | 'insertar-bst'
  | 'visitar-nodo'
  | 'insertar-clave'
  | 'buscar-mitad'
  | 'visitar-profundidad'
  | 'hundir-heap'
  | 'mover-disco'
  | 'detectar-ciclo'
  | 'precedencia'
  | 'orden-recorrido'
  | 'rotacion-avl'
  | 'sondeo-lineal'
  | 'rango-quadtree'
  | 'comando-no-valido';

export type Mood = 'ganas' | 'normal' | 'cansado' | 'frustrado';
export type Level = 'basico' | 'intermedio' | 'avanzado';

export type GraphEdge = [string, string] | [string, string, number];

export interface GraphData {
  nodos: string[];
  aristas: GraphEdge[];
  /** Posiciones opcionales (0..100) para dibujar el mapa. */
  coords?: Record<string, [number, number]>;
}

export interface Exercise {
  id: string;
  algoritmo: AlgorithmId;
  titulo: string;
  metafora: string;
  nivel: Level;
  datos?: number[];
  etiquetas?: string[];
  inserciones?: number[];
  grafo?: GraphData;
  inicio?: string;
  destino?: string;
  /** Búsqueda binaria: valor que se busca en la avenida ordenada. */
  objetivo?: number;
  /** Torres de Hanói: cantidad de pisos (discos) de la torre. */
  discos?: number;
  /** Floyd: posición a la que regresa el último nodo de la lista (null = sin ciclo). */
  cicloEn?: number | null;
  /** Shunting-Yard: expresión infija con los símbolos separados por espacios. */
  expresion?: string;
  /** Recorridos de árboles: orden que se practica. */
  recorrido?: 'preorden' | 'inorden' | 'postorden';
  /** Dispersión hash: cantidad de casillas de la tabla. */
  tamano?: number;
  /** Quadtree: lugares del mapa (coordenadas 0..100) y rango de búsqueda [x0, y0, x1, y1]. */
  puntos?: { id: string; x: number; y: number }[];
  rango?: [number, number, number, number];
  /** Origen del ejercicio: catálogo, variante del LLM, generador local o datos del estudiante. */
  origen?: 'catalogo' | 'llm' | 'generador' | 'propio';
}

/** Acciones que el estudiante puede proponer al motor. */
export type Action =
  | { kind: 'swap'; values?: [number, number] }
  | { kind: 'skip' }
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'visit'; node: string }
  | { kind: 'found' }
  /** Elegir una de las opciones que ofrece el motor (Hanói, Floyd, Shunting-Yard, AVL, hash, quadtree). */
  | { kind: 'pick'; option: string };

export type ActionKind = Action['kind'];
