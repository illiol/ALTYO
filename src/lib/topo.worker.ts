import { topoSvg, type TopoParams } from './topo';
// Le calcul (≈ 1 300 cases × 40 niveaux) tourne hors du fil principal pour ne jamais figer l'interface.
self.onmessage = (e: MessageEvent<{ key: string; params: TopoParams }>) => {
  (self as unknown as Worker).postMessage({ key: e.data.key, svg: topoSvg(e.data.params) });
};
