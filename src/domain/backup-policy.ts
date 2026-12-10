// Rules of the automatic backups: settings, their validation and which stored sets are kept. Pure functions, no file access.
import { todayKey } from './values.js';
import { HISTORY_LIMITS } from './v2/history.js';

export interface Retention { hourlyHours: number; dailyDays: number; weeklyWeeks: number; monthlyMonths: number }
export interface BackupPolicy {
  version: 1; onStart: boolean; intervalMinutes: number; onlyIfChanged: boolean; onExit: boolean; onProjectSwitch: boolean;
  retention: Retention; protectManual: boolean; historyLimit: number; storageWarningMB: number;
}

export const INTERVALS = [0, 15, 30, 60, 120, 240];
export const STORAGE_WARNINGS = [0, 1000, 2000, 5000, 10000];
/** Smallest and largest accepted value. At least five days: never shorter than the rule of earlier versions. */
export const RETENTION_LIMITS: Record<keyof Retention, [number, number]> = { hourlyHours: [0, 168], dailyDays: [5, 90], weeklyWeeks: [0, 104], monthlyMonths: [0, 120] };
export const DEFAULT_POLICY: BackupPolicy = {
  version: 1, onStart: true, intervalMinutes: 60, onlyIfChanged: true, onExit: true, onProjectSwitch: false,
  retention: { hourlyHours: 24, dailyDays: 7, weeklyWeeks: 4, monthlyMonths: 12 }, protectManual: true,
  historyLimit: 5000, storageWarningMB: 2000,
};

export type BackupReason = 'change' | 'startup' | 'periodic' | 'daily' | 'shutdown' | 'project-switch' | 'manual' | 'pre-delete' | 'pre-replace' | 'pre-import' | 'pre-rollback' | 'pre-trim';
export const REASON_TEXT: Record<BackupReason, string> = {
  change: 'nach Änderung', startup: 'Programmstart', periodic: 'Intervall', daily: 'Tagesstand', shutdown: 'Programmende', 'project-switch': 'Projektwechsel',
  manual: 'von Hand', 'pre-delete': 'vor dem Löschen', 'pre-replace': 'vor dem Ersetzen', 'pre-import': 'vor dem Übernehmen', 'pre-rollback': 'vor dem Zurücksetzen', 'pre-trim': 'vor dem Kürzen der Historie',
};
/** Safety copies before destructive steps are always protected; manual ones according to the setting. */
export const protectedByDefault = (reason: BackupReason, policy: BackupPolicy) => reason.startsWith('pre-') || (reason === 'manual' && policy.protectManual);

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Settings entered by the user: anything outside the allowed values is refused. */
export function validatePolicy(input: unknown): BackupPolicy {
  const fail = () => { throw Error('Ungültige Sicherungseinstellung.'); };
  if (!isRecord(input) || !isRecord(input['retention'])) return fail();
  const flag = (k: string) => (typeof input[k] === 'boolean' ? (input[k] as boolean) : fail());
  const retention = {} as Retention;
  for (const [k, [min, max]] of Object.entries(RETENTION_LIMITS) as [keyof Retention, [number, number]][]) {
    const n = (input['retention'] as Record<string, unknown>)[k];
    if (!Number.isInteger(n) || (n as number) < min || (n as number) > max) return fail();
    retention[k] = n as number;
  }
  if (!INTERVALS.includes(input['intervalMinutes'] as number)) return fail();
  if (!HISTORY_LIMITS.includes(input['historyLimit'] as number) || !STORAGE_WARNINGS.includes(input['storageWarningMB'] as number)) return fail();
  return { version: 1, historyLimit: input['historyLimit'] as number, storageWarningMB: input['storageWarningMB'] as number, onStart: flag('onStart'), intervalMinutes: input['intervalMinutes'] as number, onlyIfChanged: flag('onlyIfChanged'), onExit: flag('onExit'), onProjectSwitch: flag('onProjectSwitch'), retention, protectManual: flag('protectManual') };
}

/** Stored settings: missing or unreadable values fall back to the default, one by one. */
export function parsePolicy(stored: string | null | undefined): BackupPolicy {
  let raw: unknown;
  try { raw = JSON.parse(stored || '{}'); } catch { raw = {}; }
  const input = isRecord(raw) ? raw : {};
  let policy = DEFAULT_POLICY;
  const take = (candidate: BackupPolicy) => { try { policy = validatePolicy(candidate); } catch { /* keep the former value */ } };
  for (const k of ['onStart', 'intervalMinutes', 'onlyIfChanged', 'onExit', 'onProjectSwitch', 'protectManual', 'historyLimit', 'storageWarningMB'] as const) if (k in input) take({ ...policy, [k]: input[k] } as BackupPolicy);
  const r = isRecord(input['retention']) ? input['retention'] : {};
  for (const k of Object.keys(RETENTION_LIMITS)) if (k in r) take({ ...policy, retention: { ...policy.retention, [k]: r[k] } } as BackupPolicy);
  return policy;
}

export interface Generation { createdAt: string; day: string; reason?: string; protected?: boolean }

/**
 * Which of the valid sets (newest first) are kept. Always: the newest, protected ones and sets without a recorded reason
 * (written by earlier versions, possibly by hand). The others stay if they are the newest of their hour, day, week or month
 * within the configured window.
 */
export function keptSets(sets: Generation[], retention: Retention, now: Date): boolean[] {
  const seen = new Set<string>();
  const at = (days: number) => todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, 12));
  const month = (d: Date) => d.getFullYear() * 12 + d.getMonth();
  return sets.map((set, i) => {
    const made = new Date(set.createdAt), [y, m, d] = set.day.split('-').map(Number) as [number, number, number];
    const day = new Date(y, m - 1, d, 12);
    const monday = todayKey(new Date(y, m - 1, d - ((day.getDay() + 6) % 7), 12));
    const buckets: [string, boolean][] = [
      [`h${set.day}.${made.getHours()}`, now.getTime() - made.getTime() < retention.hourlyHours * 3_600_000],
      [`d${set.day}`, set.day >= at(retention.dailyDays - 1)],
      [`w${monday}`, set.day > at(retention.weeklyWeeks * 7)],
      [`m${month(day)}`, month(now) - month(day) < retention.monthlyMonths],
    ];
    let keep = i === 0 || !!set.protected || !set.reason;
    for (const [key, inside] of buckets) {
      if (inside && !seen.has(key)) keep = true;
      seen.add(key);
    }
    return keep;
  });
}
