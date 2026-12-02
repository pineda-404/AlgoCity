import type { AlgorithmId } from '../types';
import type { Engine } from './engine';
import { bubble } from './bubble';
import { insertion } from './insertion';
import { quick } from './quick';
import { merge } from './merge';
import { binary } from './binary';
import { bst } from './bst';
import { bfs, dfs, dijkstra } from './graph';
import { heap } from './heap';
import { hanoi } from './hanoi';
import { floyd } from './floyd';
import { shunting } from './shunting';
import { traversal } from './traversal';
import { avl } from './avl';
import { hash } from './hash';
import { quadtree } from './quadtree';

export * from './engine';
export type { BubbleState } from './bubble';
export type { InsertionState } from './insertion';
export type { QuickState } from './quick';
export type { MergeState } from './merge';
export type { BinaryState } from './binary';
export type { BstState, BstNode } from './bst';
export type { GraphState } from './graph';
export type { HeapState } from './heap';
export type { HanoiState, Lote } from './hanoi';
export type { FloydState } from './floyd';
export type { ShuntingState } from './shunting';
export type { TraversalState, Recorrido } from './traversal';
export type { AvlState, AvlNode, CasoAvl } from './avl';
export type { HashState } from './hash';
export type { QuadState, QNodo, QPunto } from './quadtree';
export { hijoMayor } from './heap';
export { LOTES } from './hanoi';
export { tokenizar, expresionValida } from './shunting';
export { etiquetaNodo, construirBst } from './traversal';
export { factor as avlFactor, altura as avlAltura, diagnostico as avlDiagnostico } from './avl';
export { h as hashDe } from './hash';
export { toca as quadToca, dentro as quadDentro } from './quadtree';
export { matchNode, pathTo } from './graph';
export { bstHeight } from './bst';
export { mid as binaryMid } from './binary';

/**
 * Registro de motores. Agregar un algoritmo nuevo = crear un archivo que implemente
 * Engine y registrarlo aquí (RNF-10, HU-23).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ENGINES: Record<AlgorithmId, Engine<any>> = {
  bubble, insertion, merge, quick, heap, binary, hash, bst, traversal, avl, quadtree, hanoi, floyd, shunting, bfs, dfs, dijkstra,
};

/** Algoritmos que se dibujan como red de metro. */
export const ES_GRAFO = (alg: AlgorithmId) => alg === 'bfs' || alg === 'dfs' || alg === 'dijkstra';

export function getEngine(id: AlgorithmId): Engine<unknown> {
  return ENGINES[id] as Engine<unknown>;
}
