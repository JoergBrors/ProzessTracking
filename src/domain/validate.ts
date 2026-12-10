import { KINDS, OPS, type ProjectData } from './model.js';
import { TRASH_LIMIT } from './trash.js';
import { validateDefinitions } from './v2/definitions.js';
import { validateRelations } from './v2/relations.js';
import { kindOf } from './values.js';

/** Port of the PoC validate(), with additional type checks because input files are untrusted. */
export function validate(input: unknown): ProjectData {
  const s = input as ProjectData;
  if (!s || s.version !== 1 || !Array.isArray(s.headers) || !Array.isArray(s.steps) || !Array.isArray(s.rows)) throw Error('Ungültiges Projektformat');
  if (!s.headers.length || s.headers.length > 250 || s.headers.some((h) => typeof h !== 'string' || !h.trim()) || new Set(s.headers).size !== s.headers.length) {
    throw Error('Spaltennamen müssen eindeutig und nicht leer sein.');
  }
  const n = s.headers.length;
  const valid = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
  if (s.excelColumns !== undefined && (!Array.isArray(s.excelColumns) || s.excelColumns.length !== n
    || s.excelColumns.some((c) => !c || !Number.isInteger(c.index) || c.index < 0 || c.index >= 250 || typeof c.header !== 'string')
    || new Set(s.excelColumns.map((c) => c.index)).size !== n)) throw Error('Ungültige Excel-Spaltenzuordnung.');
  if (s.layout !== undefined && (!Array.isArray(s.layout)
    || s.layout.some((x) => !x || !valid(x.col) || typeof x.group !== 'string' || x.group.length > 80 || !['half', 'wide'].includes(x.width))
    || new Set(s.layout.map((x) => x.col)).size !== s.layout.length)) throw Error('Ungültiges Eingabelayout.');
  if (s.entry !== undefined && (!s.entry || !['form', 'table', 'cards'].includes(s.entry.mode) || !Array.isArray(s.entry.columns) || s.entry.columns.length > 250
    || s.entry.columns.some((c) => !valid(c)) || new Set(s.entry.columns).size !== s.entry.columns.length
    || (s.entry.card !== undefined && (!Array.isArray(s.entry.card) || s.entry.card.length > 20 || s.entry.card.some((c) => !valid(c)) || new Set(s.entry.card).size !== s.entry.card.length))
    || (s.entry.narrowCards !== undefined && typeof s.entry.narrowCards !== 'boolean')
    || (s.entry.detail !== undefined && !['groups', 'list'].includes(s.entry.detail)))) throw Error('Ungültige Tabelleneinstellung.');
  if (s.help !== undefined && (!s.help || typeof s.help.intro !== 'string' || s.help.intro.length > 8000 || !Array.isArray(s.help.fields)
    || s.help.fields.some((f) => !f || !valid(f.col) || typeof f.text !== 'string' || f.text.length > 4000 || typeof f.values !== 'string' || f.values.length > 4000)
    || new Set(s.help.fields.map((f) => f.col)).size !== s.help.fields.length)) throw Error('Ungültige Erklärungen (höchstens 4000 Zeichen je Feld).');
  if (s.issued !== undefined && (!Array.isArray(s.issued) || s.issued.length > 500 || s.issued.some((i) => !i || typeof i.id !== 'string' || i.id.length > 64 || typeof i.at !== 'string' || (i.project !== undefined && typeof i.project !== 'string') || !Number.isInteger(i.revision)
    || !Array.isArray(i.objects) || !Array.isArray(i.columns) || !Array.isArray(i.values) || i.values.length !== i.objects.length || i.objects.some((o) => typeof o !== 'string')
    || i.columns.some((c) => typeof c !== 'string') || i.values.some((v) => !Array.isArray(v) || v.length !== i.columns.length || v.some((x) => typeof x !== 'string'))
    || (i.state !== undefined && !['prepared', 'issued', 'failed'].includes(i.state))
    || (i.status !== undefined && !['open', 'closed', 'revoked'].includes(i.status))
    || [i.recipient, i.description, i.due, i.profile].some((x) => x !== undefined && (typeof x !== 'string' || x.length > 500))
    || (i.due !== undefined && i.due !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(i.due))
    || (i.interims !== undefined && (!Array.isArray(i.interims) || i.interims.length > 100 || i.interims.some((z) => !z || typeof z.at !== 'string' || [z.applied, z.open].some((l) => !Array.isArray(l) || l.length > 200 || l.some((x) => typeof x !== 'string' || x.length > 500)))))
    || (i.base !== undefined && (!Array.isArray(i.base) || i.base.length !== i.objects.length || i.base.some((v) => !Array.isArray(v) || v.length !== i.columns.length || v.some((x) => typeof x !== 'string'))))
    || (i.returns !== undefined && (!Array.isArray(i.returns) || i.returns.some((z) => !z || !Number.isInteger(z.no) || typeof z.at !== 'string' || typeof z.hash !== 'string' || !Array.isArray(z.lines)
      || z.lines.some((l) => !l || [l.object, l.field, l.before, l.after, l.result, l.reason].some((x) => typeof x !== 'string')))))
    || (i.returned !== undefined && (!Array.isArray(i.returned) || i.returned.length > 100000 || i.returned.some((o) => typeof o !== 'string'))) || (i.reservation !== undefined && (typeof i.reservation?.delegation !== 'string' || typeof i.reservation.counter !== 'string'))
    || [i.uuids, i.fresh].some((l) => l !== undefined && (!Array.isArray(l) || l.length > 20000 || l.some((x) => typeof x !== 'string' || x.length > 64)))
    || (i.open !== undefined && typeof i.open !== 'boolean')
    || (i.created !== undefined && (!Array.isArray(i.created) || i.created.length > 20000 || i.created.some((c) => !c || typeof c.id !== 'string' || (c.key !== undefined && typeof c.key !== 'string'))))))) throw Error('Ungültige Delegationsstände.');
  if (s.trash !== undefined && (!Array.isArray(s.trash) || s.trash.length > TRASH_LIMIT || s.trash.some((t) => !t || typeof t.uuid !== 'string' || t.uuid.length > 64 || typeof t.id !== 'string' || !t.id || typeof t.at !== 'string' || !Number.isInteger(t.position)
    || (t.label !== undefined && typeof t.label !== 'string') || (t.refs !== undefined && (!t.refs || typeof t.refs !== 'object'))
    || (t.values !== undefined && (!Array.isArray(t.values) || t.values.length > 250 || t.values.some((v) => !Array.isArray(v) || v.length !== 3 || v.some((x) => typeof x !== 'string'))))))) throw Error('Ungültiger Papierkorb.');
  if (s.defs !== undefined) validateDefinitions(s.defs, s.headers);
  if (s.rel !== undefined) validateRelations(s.rel, s.rows.map((r) => String(r?.[s.id] ?? '').trim()), s.headers.length);
  if (!valid(s.id) || !valid(s.label) || !s.steps.length || new Set(s.steps.map((t) => t?.col)).size !== s.steps.length
    || s.steps.some((t) => !t || !valid(t.col) || t.col === s.id || t.col === s.label || typeof t.required !== 'boolean' || !Array.isArray(t.deps))) {
    throw Error('Ungültige Spaltenzuordnung.');
  }
  const map = new Map(s.steps.map((t) => [t.col, t]));
  const stepNames = new Set(s.steps.map((t) => s.headers[t.col]));
  for (const m of s.rel?.tracking?.milestones ?? []) for (const name of m.steps) if (!stepNames.has(name)) throw Error(`Meilenstein ${m.id}: „${name}“ ist kein Prozessschritt.`);
  for (const t of s.steps) {
    if (!KINDS.includes(kindOf(t))) throw Error('Ungültiger Eingabetyp');
    if (t.gates !== undefined && !Array.isArray(t.gates)) throw Error('Ungültige Wertregeln');
    for (const g of t.gates || []) {
      if (!g || !valid(g.source) || g.source === t.col || !OPS.includes(g.op)) throw Error('Ungültige Voraussetzung für ' + s.headers[t.col]);
      if (g.expected !== undefined && typeof g.expected !== 'string') throw Error('Vergleichswert fehlt.');
      if (g.op === 'done' && !map.has(g.source)) throw Error('Prozess-erledigt-Regel benötigt einen Prozessschritt als Quelle.');
      if (g.op === 'equals' && !g.expected?.trim()) throw Error('Vergleichswert fehlt.');
      if (g.op === 'dateOrder' && (!valid(g.compare) || g.compare === g.source)) throw Error('Vergleichsdatum fehlt oder ist identisch.');
      if (g.whenDate != null && (!valid(g.whenDate) || !Number.isInteger(g.days) || g.days! < 0 || g.days! > 3650)) {
        throw Error('Frist muss zwischen 0 und 3650 Kalendertagen liegen.');
      }
    }
  }
  const visiting = new Set<number>(), done = new Set<number>();
  const visit = (c: number) => {
    if (visiting.has(c)) throw Error('Zyklische Prozessabhängigkeit: ' + s.headers[c]);
    if (done.has(c)) return;
    const t = map.get(c);
    if (!t) throw Error('Unbekannter Vorgänger');
    visiting.add(c);
    for (const d of [...t.deps, ...(t.gates || []).filter((g) => g.op === 'done' && g.whenDate == null).map((g) => g.source)]) visit(d);
    visiting.delete(c);
    done.add(c);
  };
  for (const c of map.keys()) visit(c);
  const ids = new Set<string>();
  for (const r of s.rows) {
    if (!Array.isArray(r) || r.length !== n || r.some((v) => typeof v !== 'string')) throw Error('Ungültige Objektzeile');
    const id = r[s.id]!.trim();
    if (!id || ids.has(id)) throw Error('Objekt-ID fehlt oder ist doppelt: ' + id);
    ids.add(id);
  }
  return s;
}
