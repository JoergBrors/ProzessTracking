// How objects are entered: as a form or as a table, and which fields are table columns in which order.
import type { ProjectData } from './model.js';

/** The fields that can be table columns. The object ID and the name always come first. */
export const extraColumns = (data: ProjectData): number[] => data.headers.map((_, i) => i).filter((i) => i !== data.id && i !== data.label);

/** All table columns in display order: those chosen in the input layout first, then the rest in field order. */
export function tableColumns(data: ProjectData): number[] {
  const extras = extraColumns(data), chosen = (data.entry?.columns ?? []).filter((c) => extras.includes(c));
  return [...chosen, ...extras.filter((c) => !chosen.includes(c))];
}

/** Fields on an object card: the project's choice in table order, otherwise the first three. */
export function cardFields(data: ProjectData): number[] {
  const order = tableColumns(data);
  return data.entry?.card ? order.filter((c) => data.entry!.card!.includes(c)) : order.slice(0, 3);
}

/** Columns shown when the user has made no choice of their own. */
export function defaultColumns(data: ProjectData, mode: 'form' | 'table' | 'cards'): number[] {
  if (data.entry) return data.entry.columns.filter((c) => extraColumns(data).includes(c));
  return mode === 'table' ? extraColumns(data) : [];
}

/** Parses pasted spreadsheet text (tab and line separated) into rows of cells. */
export function parseClipboard(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  while (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines.map((line) => line.split('\t'));
}
