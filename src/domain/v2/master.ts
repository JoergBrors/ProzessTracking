// V2 phase C: builds the sheets of the master workbook (contract in docs/v2/02-excel-vertrag.md) from one project.
// Pure domain code; writing the .xlsx is the service's job. `checkMaster` accepts the result when the project is consistent.
import type { ProjectData } from '../model.js';
import { FORMAT_VERSION, type Sheets } from './contract.js';
import { exprToNames } from './definitions.js';

export interface MasterMeta { id: string; name: string; revision: number }
const yes = (b: boolean | undefined) => (b ? 'Ja' : 'Nein');
export const fieldId = (col: number) => 'F' + String(col + 1).padStart(2, '0');

export function masterSheets(data: ProjectData, meta: MasterMeta): Sheets {
  const defs = data.defs;
  const defOf = (col: number) => defs?.fields.find((f) => f.col === col);
  const listName = (id: string | undefined) => defs?.lists.find((l) => l.id === id)?.name ?? '';
  const type = (col: number) => (col === data.id ? 'Auto-ID' : defOf(col)?.type ?? 'Text');

  const fields = data.headers.map((name, col) => {
    const d = defOf(col);
    return [fieldId(col), name, type(col), yes(d?.mandatory), listName(d?.list), d?.default ?? '', d?.regex ?? '', d?.counter ?? '', d?.parent !== undefined ? fieldId(d.parent) : ''];
  });
  const counters = (defs?.counters ?? []).flatMap((c) => {
    const base = [c.id, c.schema, '', String(c.start), String(c.last), String(c.step), 'Projekt', c.reset];
    return c.reservations.length ? c.reservations.map((r) => [...base, String(r.from), String(r.to), r.delegation]) : [[...base, '', '', '']];
  });
  const rules = data.steps.flatMap((s) => s.deps.map((dep, i) => [`R${s.col + 1}-${i + 1}`, 'Voraussetzung', fieldId(dep), fieldId(s.col), 'Erledigt']));
  const group = new Map((data.layout ?? []).map((l) => [l.col, l]));
  const layout = data.headers.map((_, col) => [fieldId(col), group.get(col)?.group ?? '', String(col + 1), group.get(col)?.width ?? 'half']);

  return {
    'Projekt': [['Projekt-ID', 'Name', 'Methode', 'Revision', 'Formatversion'], [meta.id, meta.name, 'Klassisch', String(meta.revision), String(FORMAT_VERSION)]],
    'Arbeitspakete': [data.headers, ...data.rows],
    'Felddefinitionen': [['Feld-ID', 'Name', 'Typ', 'Pflicht', 'Liste', 'Standardwert', 'Regex-ID', 'Nummernkreis', 'Abhängiges Feld'], ...fields],
    'Wertelisten': [['Liste', 'ID', 'Anzeigewert', 'Übergeordnete ID', 'Aktiv'], ...(defs?.entries ?? []).map((e) => [listName(e.list), e.id, e.display, e.parent ?? '', yes(e.active)])],
    'Nummernkreise': [['ID', 'Schema', 'Regex-ID', 'Start', 'Letzter Wert', 'Schritt', 'Scope', 'Reset', 'Reserviert von', 'Reserviert bis', 'Delegation'], ...counters],
    'Regex-Regeln': [['ID', 'Muster', 'Fehler', 'Excel-Formel als Text'], ...(defs?.regexes ?? []).map((r) => [r.id, r.pattern, r.error, `=REGEXTEST(A1;"${r.pattern}")`])],
    'Formeln': [['ID', 'Zielart', 'Ziel', 'Ausdruck', 'Excel-Beispiel'], ...(defs?.formulas ?? []).map((f) => [f.id, 'Feld', fieldId(f.col), exprToNames(f.expr, data.headers), ''])],
    'Regeln': [['ID', 'Typ', 'Quelle', 'Ziel', 'Bedingung'], ...rules],
    'Abhängigkeiten': [['Vorgänger', 'Nachfolger', 'Typ', 'Versatz AT']],
    'Meilensteine': [['Objekt-ID', 'Bezeichnung', 'Soll', 'Prognose', 'Ist']],
    'Delegationen': [['ID', 'Empfänger', 'Block', 'Ausgangsrevision', 'Status', 'Rückgabe', 'Bearbeitbar', 'Nur lesen', 'Weglassen']],
    'Historie': [['Revision', 'Ereignis', 'Objekt']],
    'Eingabelayout': [['Feld-ID', 'Gruppe', 'Reihenfolge', 'Breite'], ...layout],
  };
}
