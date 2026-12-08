// Turns a gate named by field names (as a draft or a tool gives it) into the gate of the data model. Evaluation stays in rules.ts.
import { OPS, type Gate } from '../model.js';

export const GATE_INPUT = ['field', 'op', 'expected', 'compare', 'whenDate', 'days'];

export function gateFrom(headers: string[], input: unknown, fail: (m: string) => never): Gate {
  const g = (input ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(g)) if (!GATE_INPUT.includes(k)) fail(`Wertregel: unbekannte Angabe ${k}`);
  const col = (v: unknown) => { const i = headers.indexOf(String(v)); return i < 0 ? fail(`Feld ${String(v)} gibt es nicht`) : i; };
  const op = g['op'] as Gate['op'];
  if (!OPS.includes(op)) fail('Wertregel: op ist ' + OPS.join(', '));
  const gate: Gate = { source: col(g['field']), op };
  if (op === 'equals') {
    if (typeof g['expected'] !== 'string' || !g['expected'].trim()) fail('Wertregel equals: expected fehlt');
    gate.expected = (g['expected'] as string).trim();
  }
  if (op === 'dateOrder') gate.compare = col(g['compare']);
  if (g['whenDate'] !== undefined || g['days'] !== undefined) {
    const days = g['days'];
    if (!Number.isInteger(days) || (days as number) < 0 || (days as number) > 3650) fail('Wertregel: days sind 0 bis 3650 Tage vor dem Datumsfeld whenDate');
    gate.whenDate = col(g['whenDate']);
    gate.days = days as number;
  }
  return gate;
}

export function gateText(headers: string[], g: Gate): string {
  const name = headers[g.source];
  const base = g.op === 'equals' ? `${name} = ${g.expected}` : g.op === 'done' ? `${name} erledigt` : g.op === 'positive' ? `${name} größer 0`
    : g.op === 'dateOrder' ? `${name} spätestens ${headers[g.compare!]}` : `${name} ausgefüllt`;
  return base + (g.whenDate == null ? '' : ` (ab ${g.days} Tage vor ${headers[g.whenDate]})`);
}
