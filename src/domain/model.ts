import type { TrashEntry } from './trash.js';
import type { Definitions } from './v2/definitions.js';
import type { Relations } from './v2/relations.js';

export type Kind = 'status' | 'text' | 'number' | 'date' | 'yesno' | 'approval';
export type Op = 'filled' | 'equals' | 'done' | 'positive' | 'dateOrder';
export interface Gate { source: number; op: Op; expected?: string; compare?: number | null; whenDate?: number | null; days?: number | null }
export interface Step { col: number; required: boolean; deps: number[]; kind?: Kind; gates?: Gate[] }
export interface ExcelColumn { index: number; header: string }
export interface LayoutItem { col: number; group: string; width: 'half' | 'wide' }
/** The project's own explanations. `values` describes what individual values mean, one per line. */
export interface ProjectHelp { intro: string; fields: { col: number; text: string; values: string }[] }
/** How objects are entered: as a form or a table, and which fields are table columns, in which order. */
export interface EntryLayout {
  mode: 'form' | 'table' | 'cards';
  columns: number[];
  /** Fields shown on a card; without it the first three. */
  card?: number[];
  /** On a narrow window use cards (default: yes). */
  narrowCards?: boolean;
  /** How the details of one object are shown: field groups (default) or one list of all fields. */
  detail?: 'groups' | 'list';
}
/** Project data format v1, identical to the browser PoC and its JSON backup. */
export interface ProjectData {
  version: 1;
  headers: string[];
  id: number;
  label: number;
  steps: Step[];
  rows: string[][];
  excelColumns?: ExcelColumn[];
  layout?: LayoutItem[];
  help?: ProjectHelp;
  entry?: EntryLayout;
  /** V2: field types, lists, formulas, number ranges (optional; projects without it behave as in v1). */
  defs?: Definitions;
  /** V2: hierarchy of topic blocks and dependencies between objects (optional). */
  rel?: Relations;
  /** V2: what each delegation workbook contained when it was handed out. The return is checked against this, never against the returned file. */
  /** deleted objects (ADR 0030); entries without values only block old files */
  trash?: TrashEntry[];
  issued?: Issued[];
}
/** An object this delegation created: `key` identifies its row in the file. */
export interface Created { key?: string; id: string }

export interface Issued {
  id: string; at: string; revision: number;
  /** Id of the project that handed it out. After a restore from the master workbook the project has a new id; the file still carries the old one. */
  project?: string;
  /** Object ids and the names of the editable columns, with the values as handed out. */
  objects: string[]; columns: string[]; values: string[][];
  reservation?: { delegation: string; counter: string };
  /** prepared: stored before the file was published (a crash may leave it so; the file might exist). issued: file published. failed: file was not published, numbers stay burnt. */
  state?: 'prepared' | 'issued' | 'failed';
  /** Phase L – management data of the delegation (all optional, older projects have none). */
  recipient?: string;
  /** object identities in the order of `objects`: tells a deleted and re-created object apart */
  uuids?: string[];
  /** row keys of the empty rows handed out for new objects */
  fresh?: string[];
  /** the file takes any number of further rows for new objects below the handed-out ones */
  open?: boolean;
  created?: Created[]; description?: string; due?: string; profile?: string;
  /** Manual life-cycle: closed by hand or revoked; "partial" is derived from returns. */
  status?: DelegationStatus;
  /** Objects already returned (applied) at least once. */
  returned?: string[];
  /** Comparison state after read-backs; without it the handed-out `values` apply. `values` never changes. */
  base?: string[][];
  /** Every read-back, oldest first, never shortened. */
  returns?: ReturnRound[];
  /** Log of an earlier test build; converted into `returns` with the next read-back. */
  interims?: Interim[];
}
export interface Interim { at: string; applied: string[]; open: string[] }
export interface ReturnLine { object: string; field: string; before: string; after: string; result: 'übernommen' | 'nicht übernommen'; reason: string }
/** `hash`: fingerprint of the returned values; `modified`: time stamp of the returned file. Both serve to recognise older returns. */
export interface ReturnRound { no: number; at: string; hash: string; modified?: string; lines: ReturnLine[] }
export type DelegationStatus = 'open' | 'closed' | 'revoked';
export const DELEGATION_STATUS: DelegationStatus[] = ['open', 'closed', 'revoked'];
export const STATUS = ['Offen', 'In Bearbeitung', 'Erledigt', 'Nicht erforderlich'];
export const KINDS: Kind[] = ['status', 'text', 'number', 'date', 'yesno', 'approval'];
export const OPS: Op[] = ['filled', 'equals', 'done', 'positive', 'dateOrder'];
