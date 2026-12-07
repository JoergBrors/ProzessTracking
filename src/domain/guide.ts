// What a field means: the project's own explanation plus what follows from type and rules.
// The same texts appear in the application and on the cover sheet of a delegation workbook.
import { STATUS, type ProjectData } from './model.js';
import { gateDescription } from './rules.js';
import { columnKind, fieldDef } from './v2/kinds.js';

const KIND_TEXT = { status: 'Status', text: 'Text', number: 'Zahl', date: 'Datum', yesno: 'Ja / Nein', approval: 'Freigabe' } as const;

export interface FieldGuide {
  name: string; own: string; meanings: string; type: string;
  /** Fixed choices, empty if free input. */
  choices: string[];
  input: string; requirements: string[]; required: boolean | null; example: string;
}

export function fieldGuide(data: ProjectData, col: number): FieldGuide {
  const step = data.steps.find((t) => t.col === col);
  const kind = columnKind(data, col), def = fieldDef(data, col);
  const listed = def?.list && def.type !== 'Mehrfachauswahl' && def.parent === undefined
    ? data.defs!.entries.filter((e) => e.list === def.list && e.active).map((e) => e.display) : [];
  const entry = data.help?.fields.find((f) => f.col === col);
  const choices = kind === 'status' ? STATUS.slice() : kind === 'yesno' || kind === 'approval' ? ['Ja', 'Nein'] : listed;
  const input = choices.length ? 'Einen dieser Werte: ' + choices.join(', ')
    : kind === 'date' ? 'Datum, zum Beispiel 08.12.2026' : kind === 'number' ? 'Eine Zahl' : 'Freier Text';
  const requirements = step ? [...step.deps.map((d) => data.headers[d] + ' muss erledigt sein'), ...(step.gates ?? []).map((g) => gateDescription(data, g))] : [];
  const example = choices.length ? choices[kind === 'status' ? 2 : 0]! : kind === 'date' ? '08.12.2026' : kind === 'number' ? '4'
    : col === data.id ? 'NE4-001' : 'Beispieltext';
  return {
    name: data.headers[col]!, own: entry?.text ?? '', meanings: entry?.values ?? '', type: def ? def.type : step ? KIND_TEXT[kind] : 'Stammdatum',
    choices, input, requirements, required: step ? step.required : def?.mandatory ? true : null, example,
  };
}
