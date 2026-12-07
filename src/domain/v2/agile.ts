// V2 phase G: Kanban board and Scrum sprints/backlog over the objects of a project. Pure domain code; the board reads one status column.
import type { ProjectData } from '../model.js';

export interface Lane { name: string; wip?: number; done: boolean; ids: string[]; over: boolean }
export interface Board { lanes: Lane[]; /** Objects whose status value is no column of the board. */ other: string[] }
export interface SprintInfo { id: string; goal: string; start: string; end: string; state: 'geplant' | 'läuft' | 'beendet'; total: number; done: number; open: number; percent: number }

const idOf = (data: ProjectData, row: string[]) => row[data.id]!.trim();

/** Null when no board is configured. Cards keep the order of the rows. */
export function boardOf(data: ProjectData): Board | null {
  const b = data.rel?.agile?.board;
  if (!b) return null;
  const lanes: Lane[] = b.columns.map((c) => ({ name: c.name, ...(c.wip !== undefined ? { wip: c.wip } : {}), done: !!c.done, ids: [], over: false }));
  const other: string[] = [];
  for (const row of data.rows) {
    const lane = lanes.find((l) => l.name === (row[b.statusCol] ?? '').trim());
    (lane ? lane.ids : other).push(idOf(data, row));
  }
  for (const l of lanes) l.over = l.wip !== undefined && l.ids.length > l.wip;
  return { lanes, other };
}

/** Why a card cannot move into `column` (WIP limit reached, unknown column), or null. A card already in the column may always stay. */
export function moveProblem(data: ProjectData, objectId: string, column: string): string | null {
  const board = boardOf(data);
  if (!board) return 'Es ist kein Kanban-Board eingerichtet.';
  const lane = board.lanes.find((l) => l.name === column);
  if (!lane) return `Spalte „${column}“ gibt es nicht.`;
  if (lane.ids.includes(objectId)) return null;
  if (lane.wip !== undefined && lane.ids.length >= lane.wip) return `WIP-Limit von „${lane.name}“ erreicht (${lane.wip}). Erst eine Karte abschließen oder weiterschieben.`;
  return null;
}

/** Sprints with progress. `today` is YYYY-MM-DD. Without a board, done is 0 (nothing says what "done" is). */
export function sprintsOf(data: ProjectData, today: string): SprintInfo[] {
  const a = data.rel?.agile;
  if (!a) return [];
  const board = a.board, doneNames = new Set((board?.columns ?? []).filter((c) => c.done).map((c) => c.name));
  const status = new Map(data.rows.map((r) => [idOf(data, r), board ? (r[board.statusCol] ?? '').trim() : '']));
  return a.sprints.map((s) => {
    const members = Object.entries(a.sprintOf).filter(([, sid]) => sid === s.id).map(([o]) => o);
    const done = members.filter((o) => doneNames.has(status.get(o) ?? '')).length;
    const state: SprintInfo['state'] = today < s.start ? 'geplant' : today > s.end ? 'beendet' : 'läuft';
    return { ...s, state, total: members.length, done, open: members.length - done, percent: members.length ? Math.round((done / members.length) * 100) : 0 };
  }).sort((x, y) => x.start.localeCompare(y.start));
}

/** Objects that belong to no sprint, in row order. */
export function backlogOf(data: ProjectData): string[] {
  const of = data.rel?.agile?.sprintOf ?? {};
  return data.rows.map((r) => idOf(data, r)).filter((id) => !(id in of));
}

/** Average number of finished objects per finished sprint; null if none finished. */
export function velocity(sprints: SprintInfo[]): number | null {
  const finished = sprints.filter((s) => s.state === 'beendet');
  return finished.length ? Math.round((finished.reduce((n, s) => n + s.done, 0) / finished.length) * 10) / 10 : null;
}

export interface BurnDay { date: string; scope: number; done: number; open: number; /** objects whose state on that day is not recorded */ unknown: number }
/**
 * Daily course of a sprint from the recorded status changes. The scope is today's membership (membership changes are not recorded).
 * An object without any recorded change has an unknown past; nothing is assumed for it.
 */
export function burnOf(data: ProjectData, events: { object: string; before: string; after: string; at: string }[], sprintId: string, today: string): BurnDay[] {
  const a = data.rel?.agile, sprint = a?.sprints.find((s) => s.id === sprintId);
  if (!a?.board || !sprint) return [];
  const done = new Set(a.board.columns.filter((c) => c.done).map((c) => c.name));
  const members = Object.entries(a.sprintOf).filter(([, s]) => s === sprintId).map(([o]) => o);
  const of = new Map(members.map((o) => [o, events.filter((e) => e.object === o).sort((x, y) => x.at.localeCompare(y.at))]));
  const out: BurnDay[] = [];
  const end = sprint.end < today ? sprint.end : today;
  for (let day = new Date(sprint.start + 'T00:00:00Z'); out.length < 400 && day.toISOString().slice(0, 10) <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    let finished = 0, unknown = 0;
    for (const list of of.values()) {
      const last = list.filter((e) => e.at.slice(0, 10) <= date).at(-1);
      const state = last ? last.after : list[0]?.before;
      if (state === undefined) unknown++; else if (done.has(state)) finished++;
    }
    out.push({ date, scope: members.length, done: finished, open: members.length - finished - unknown, unknown });
  }
  return out;
}
