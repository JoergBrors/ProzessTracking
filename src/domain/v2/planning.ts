// V2 phase F: dates of a project from its columns, dependencies and calendar. Read-only; nothing is written back to the cells.
import type { ProjectData } from '../model.js';
import { parseDecimal } from './fieldtypes.js';
import { schedule, validDate, type Plan, type Task } from './schedule.js';

export interface ProjectPlan extends Plan { labels: Record<string, string> }

/** Null when the project has no planning configuration. Bad cells do not stop the calculation; they are reported in `problems`. */
export function planOf(data: ProjectData): ProjectPlan | null {
  const cfg = data.rel?.plan;
  if (!cfg) return null;
  const problems: string[] = [];
  const labels: Record<string, string> = {};
  const tasks: Task[] = data.rows.map((row) => {
    const id = row[data.id]!.trim();
    labels[id] = row[data.label]?.trim() ?? '';
    let days = cfg.defaultDays;
    const raw = cfg.durationCol === null ? '' : (row[cfg.durationCol] ?? '').trim();
    if (raw) {
      const v = parseDecimal(raw);
      if (v === null || !Number.isInteger(v) || v < 0 || v > 3650) problems.push(`${id}: Dauer „${raw}“ ist keine ganze Zahl von 0 bis 3650; Standarddauer ${cfg.defaultDays} gilt.`);
      else days = v;
    }
    const date = cfg.dateCol === null ? '' : (row[cfg.dateCol] ?? '').trim();
    if (date && !validDate(date)) problems.push(`${id}: Termin „${date}“ ist kein Datum (JJJJ-MM-TT); er wird ignoriert.`);
    return { id, days, ...(date && validDate(date) ? { notBefore: date } : {}) };
  });
  const plan = schedule(tasks, data.rel!.links, cfg.start, { workdays: cfg.workdays, holidays: cfg.holidays });
  return { ...plan, problems: [...problems, ...plan.problems], labels };
}
