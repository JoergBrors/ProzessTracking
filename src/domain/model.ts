export type Kind = 'status' | 'text' | 'number' | 'date' | 'yesno' | 'approval';
export type Op = 'filled' | 'equals' | 'done' | 'positive' | 'dateOrder';
export interface Gate { source: number; op: Op; expected?: string; compare?: number | null; whenDate?: number | null; days?: number | null }
export interface Step { col: number; required: boolean; deps: number[]; kind?: Kind; gates?: Gate[] }
export interface ExcelColumn { index: number; header: string }
export interface LayoutItem { col: number; group: string; width: 'half' | 'wide' }
/** The project's own explanations. `values` describes what individual values mean, one per line. */
export interface ProjectHelp { intro: string; fields: { col: number; text: string; values: string }[] }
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
}
export const STATUS = ['Offen', 'In Bearbeitung', 'Erledigt', 'Nicht erforderlich'];
export const KINDS: Kind[] = ['status', 'text', 'number', 'date', 'yesno', 'approval'];
export const OPS: Op[] = ['filled', 'equals', 'done', 'positive', 'dateOrder'];
