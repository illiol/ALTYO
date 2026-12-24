import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyLeg, lineOf, newNode, snapLeg, type PlanNode } from '../lib/pathSnap';
import type { LonLat } from '../lib/routePlanner';

/** Parcours en cours de tracé, commun à « Guider » et à « Maquette 3D ». Les chemins sont demandés un par un, dans l'ordre des points. */
export function useRoutePlan() {
  const [nodes, setNodes] = useState<PlanNode[]>([]);
  const [snap, setSnap] = useState(true);
  const snapRef = useRef(snap); // lu par le clic de la carte, posé une seule fois
  snapRef.current = snap;
  const nextId = useRef(0);

  const add = useCallback((pt: LonLat) => { const id = nextId.current++, s = snapRef.current; setNodes((n) => [...n, newNode(id, pt, n.length === 0, s)]); }, []);
  const undo = useCallback(() => setNodes((n) => n.slice(0, -1)), []);
  const clear = useCallback(() => setNodes([]), []);

  const i = nodes.findIndex((n) => n.state === 'attente');
  const waitingId = i < 0 ? null : nodes[i].id;
  useEffect(() => {
    if (waitingId === null) return;
    const ctl = new AbortController();
    snapLeg(nodes[i - 1].pt, nodes[i].pt, ctl.signal).then((r) => { if (!ctl.signal.aborted) setNodes((n) => applyLeg(n, waitingId, r)); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingId]);

  const line = useMemo(() => lineOf(nodes), [nodes]);
  return { nodes, line, snap, setSnap, pending: waitingId !== null, add, undo, clear, loop: () => { if (nodes.length >= 3) add(nodes[0].pt); } };
}
export type RoutePlan = ReturnType<typeof useRoutePlan>;
