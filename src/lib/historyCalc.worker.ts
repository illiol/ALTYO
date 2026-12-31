import { calcFor, unpack, type Packed } from './historyCalc';
import type { HistoryFilter } from './historyMap';
import type { ActivityRecord } from '../types/altyo';
const acts: ActivityRecord[] = [], calc = calcFor(acts); // les traces arrivent toutes avant la première question
self.onmessage = ({ data }: MessageEvent<{ add?: Packed[]; n: number; filter: HistoryFilter; fn: string; args: unknown[] }>) => {
  if (data.add) { for (const a of data.add) acts.push(unpack(a)); return; }
  (self as unknown as Worker).postMessage({ n: data.n, out: (calc(data.filter) as any)[data.fn](...data.args) });
};
