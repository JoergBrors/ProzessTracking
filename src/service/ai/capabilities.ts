// Machine-readable capabilities of this version, taken from the central contracts and registrations, not from a second list.
import { KINDS, OPS, STATUS } from '../../domain/model.js';
import { FIELD_TYPES, FORMAT_VERSION, LINK_TYPES } from '../../domain/v2/contract.js';
import { LIMITS } from '../../domain/v2/definitions.js';
import { DESIGN_LIMITS, PROJECT_TYPES } from '../../domain/v2/design.js';
import { ANSWER_TYPES, WORK_MODES } from '../../domain/v2/requirements.js';
import { PROMPT_VERSION } from './prompt.js';

export function capabilities(tools: string[]) {
  return {
    dataModelVersion: 1, excelContractVersion: FORMAT_VERSION, promptVersion: PROMPT_VERSION,
    projectTypes: PROJECT_TYPES, workModes: WORK_MODES, questionTypes: ANSWER_TYPES,
    fieldTypes: FIELD_TYPES, stepKinds: KINDS, statusValues: STATUS, gateOperators: OPS,
    dateRules: 'dateOrder (Datumsfeld spätestens Vergleichsfeld); whenDate + days: Regel gilt ab days Tagen vor dem Datum, in Kalender- oder Arbeitstagen',
    objectLinks: LINK_TYPES, limits: { ...DESIGN_LIMITS, definitions: LIMITS },
    confirmation: 'Anlage und Änderung nur nach Bestätigung durch den Benutzer', tools,
    notSupported: [
      'Alternative Prozesszweige mit eigener Verzweigungslogik: bedingte Schritte sind optionale Schritte mit Wertregeln',
      'Regeln mit ODER-Verknüpfung oder Rechenausdrücken',
      'Automatische Eskalationen und Benachrichtigungen',
      'Eigene Aufgaben mit anderem Feldsatz neben den Objekten eines Projekts: übergreifende Punkte sind Meilensteine',
      'Dateianhänge an Objekten: Nachweise sind Referenzfelder',
      'Prüfung, ob eine zugeordnete Ressource qualifiziert ist',
      'Löschen von Feldern, Spalten, Objekten oder gespeicherten Werten durch den Assistenten',
    ],
  };
}
