import type { AlgorithmId } from '../types';
import type { Engine } from './engine';
import { bubble } from './bubble';
import { insertion } from './insertion';
import { quick } from './quick';
import { merge } from './merge';
import { binary } from './binary';
import { bst } from './bst';
import { bfs, dfs, dijkstra } from './graph';

export * from './engine';
export type { BubbleState } from './bubble';
export type { InsertionState } from './insertion';
export type { QuickState } from './quick';
export type { MergeState } from './merge';
export type { BinaryState } from './binary';
export type { BstState, BstNode } from './bst';
export type { GraphState } from './graph';
export { matchNode, pathTo } from './graph';
export { bstHeight } from './bst';
export { mid as binaryMid } from './binary';

/**
 * Registro de motores. Agregar un algoritmo nuevo = crear un archivo que implemente
 * Engine y registrarlo aquí (RNF-10, HU-23).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ENGINES: Record<AlgorithmId, Engine<any>> = { bubble, insertion, merge, quick, binary, bst, bfs, dfs, dijkstra };

/** Algoritmos que se dibujan como red de metro. */
export const ES_GRAFO = (alg: AlgorithmId) => alg === 'bfs' || alg === 'dfs' || alg === 'dijkstra';

export function getEngine(id: AlgorithmId): Engine<unknown> {
  return ENGINES[id] as Engine<unknown>;
}
