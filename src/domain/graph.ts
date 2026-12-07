// Process dependencies as a graph: which step needs which, in layers from left to right.
import type { ProjectData } from './model.js';
import { gateActive, gateDescription, gatePass, missingReasons, satisfied, unmet } from './rules.js';
import { kindOf, stepStatus, todayKey } from './values.js';

export interface FlowNode { col: number; name: string; layer: number; row: number; required: boolean; kind: string }
export interface FlowEdge { from: number; to: number; type: 'needs' | 'rule'; label: string }
export interface Flow { nodes: FlowNode[]; edges: FlowEdge[]; layers: number; rowsMax: number }

/** Steps with `needs` (predecessors, solid) and `rule` edges (a value or deadline rule from another step, dashed). */
export function flow(data: ProjectData): Flow {
  const steps = new Map(data.steps.map((t) => [t.col, t]));
  const edges: FlowEdge[] = [];
  for (const t of data.steps) {
    for (const d of t.deps) edges.push({ from: d, to: t.col, type: 'needs', label: data.headers[d] + ' muss erledigt sein' });
    for (const g of t.gates ?? []) if (steps.has(g.source)) edges.push({ from: g.source, to: t.col, type: 'rule', label: gateDescription(data, g) });
  }
  // The layer follows the predecessors only; rules may point anywhere and must not create cycles in the layout.
  const layerOf = new Map<number, number>();
  const depth = (col: number, trail: Set<number>): number => {
    if (layerOf.has(col)) return layerOf.get(col)!;
    if (trail.has(col)) return 0;
    trail.add(col);
    const t = steps.get(col)!;
    const layer = t.deps.length ? 1 + Math.max(...t.deps.filter((d) => steps.has(d)).map((d) => depth(d, trail))) : 0;
    trail.delete(col);
    layerOf.set(col, layer);
    return layer;
  };
  const counts: number[] = [];
  const nodes = data.steps.map((t) => {
    const layer = depth(t.col, new Set());
    const row = (counts[layer] = (counts[layer] ?? 0) + 1) - 1;
    return { col: t.col, name: data.headers[t.col]!, layer, row, required: t.required, kind: kindOf(t) };
  });
  return { nodes, edges, layers: counts.length, rowsMax: Math.max(0, ...counts) };
}

/** Per step: what it needs, what follows it, and its rules, as text for the overview table. */
export function dependencyRows(data: ProjectData): { name: string; needs: string[]; follows: string[]; rules: string[] }[] {
  return data.steps.map((t) => ({
    name: data.headers[t.col]!,
    needs: t.deps.map((d) => data.headers[d]!),
    follows: data.steps.filter((o) => o.deps.includes(t.col)).map((o) => data.headers[o.col]!),
    rules: (t.gates ?? []).map((g) => gateDescription(data, g)),
  }));
}

export interface Blockers { deps: number[]; gates: { text: string; source: number }[] }

/** What still has to happen before this step of this object may be started. */
export function blockers(data: ProjectData, row: string[], col: number, today = todayKey()): Blockers {
  const step = data.steps.find((t) => t.col === col);
  if (!step) return { deps: [], gates: [] };
  return {
    deps: unmet(data, row, step),
    gates: (step.gates ?? []).filter((g) => gateActive(g, row, today, data) && !gatePass(data, row, g)).map((g) => ({ text: gateDescription(data, g), source: g.source })),
  };
}

/** The first required step of this object that is not done, in process order, and what blocks it. */
export function nextStep(data: ProjectData, row: string[], today = todayKey()): { col: number; name: string; state: 'active' | 'blocked' | 'open'; blockers: Blockers } | null {
  const order = [...flow(data).nodes].sort((a, b) => a.layer - b.layer || a.row - b.row);
  for (const n of order) {
    if (!data.steps.find((t) => t.col === n.col)!.required) continue;
    const state = stepState(data, row, n.col);
    if (state !== 'done') return { col: n.col, name: n.name, state, blockers: blockers(data, row, n.col, today) };
  }
  return null;
}

/** State of a step for one object: done, active, blocked or open. */
export function stepState(data: ProjectData, row: string[], col: number): 'done' | 'active' | 'blocked' | 'open' {
  const step = data.steps.find((t) => t.col === col)!;
  const status = stepStatus(step, row[col]);
  if (satisfied(data, row, col)) return 'done';
  if (status === 'Ungültiger Wert' || missingReasons(data, row, step).length) return 'blocked';
  return status === 'In Bearbeitung' || (kindOf(step) !== 'status' && status !== 'Offen') ? 'active' : 'open';
}
