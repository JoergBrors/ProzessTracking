// One description of every finding of the master contract: what kind of problem it is and what helps (ADR 0023).
export type Kind = 'Technischer Fehler' | 'Schemaverletzung' | 'Ungültiger Wert' | 'Offene Anforderung' | 'Warnung' | 'Nicht unterstützt' | 'Veralteter Stand';
type Entry = [Kind, string];
const group = (kind: Kind, fix: string, codes: string): Record<string, Entry> => Object.fromEntries(codes.split(' ').map((c) => [c, [kind, fix] as Entry]));

export const CATALOG: Record<string, Entry> = {
  ...group('Technischer Fehler', 'Die Datei neu aus der App erzeugen oder die Hilfsblätter nicht bearbeiten.', 'text'),
  ...group('Schemaverletzung', 'Blatt und Kopfzeile wie in der leeren Vorlage herstellen.', 'sheet-missing header project-missing no-id-field field-no-column column-no-field duplicate-id layout-missing config-json baseline-json'),
  ...group('Veralteter Stand', 'Mit einer passenden App-Version öffnen.', 'format-version delegation-revision'),
  ...group('Ungültiger Wert', 'Den Wert in der genannten Zelle nach dem Feldtyp korrigieren.', 'type-value list-value dependent-value regex-value formula-value schedule plan-start plan-default plan-workdays holiday-date sprint-date risk-level link-offset schema regex'),
  ...group('Schemaverletzung', 'Den Verweis auf eine vorhandene Kennung setzen.', 'field-type list-missing list-unknown dependent-field regex-ref rule-ref rule-type formula-target formula-eval gate-field gate-op layout-ref layout-width help-field config-field link-ref link-type link-missing cycle block-object block-object-twice block-parent block-cycle board-field board-done milestone-ref plan-field sprint-ref sprint-object sprint-twice sprint-order audience-id audience-scope audience-block audience-field baseline-state baseline-status baseline-due delegation-ref delegation-field delegation-baseline delegation-overlap reservation reservation-overlap state-counter state-year state-closed state-reservation state-used'),
  ...group('Offene Anforderung', 'In der App ausfüllen; die Datei bleibt verwendbar.', 'required-empty'),
  ...group('Warnung', 'Prüfen; die Übernahme ist möglich.', 'counter-behind range-unused list-inactive sprint-overlap wip-limit holiday-no-plan delegation-unassigned'),
  ...group('Nicht unterstützt', 'Wird nicht ausgeführt oder nicht übernommen.', 'formula-unsupported sheet-unknown'),
};
export const MAX_FINDINGS = 500;
export const describe = (code: string): Entry => CATALOG[code] ?? ['Ungültiger Wert', 'Die genannte Angabe korrigieren.'];
