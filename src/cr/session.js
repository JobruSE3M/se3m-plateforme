/* Un seul magasin CR par session (partagé entre l'import et le suivi). */
import { createCrStore } from './store-cr.js';
let cur = null;
export function crFor(graph, store) {
  if (!cur || cur.graph !== graph || cur.store !== store) cur = { graph, store, c: createCrStore(graph, store) };
  return cur.c;
}
