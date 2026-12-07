// The little Markdown an assistant answers with: headings, lists, tables, code, bold. Only text nodes are created,
// so nothing in an answer can become HTML or a link.
import { h, table } from './dom.js';

const inline = (text: string): (Node | string)[] => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean)
  .map((p) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? h('strong', {}, p.slice(2, -2)) : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? h('code', {}, p.slice(1, -1)) : p));
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => h('span', {}, ...inline(c.trim())));
const LIST = /^\s*([-*]|\d+\.)\s+/;

export function markdown(text: string): HTMLElement {
  const lines = text.split(/\r?\n/), out: Node[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i]!;
    if (!line.trim()) i++;
    else if (line.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.startsWith('```'); i++) code.push(lines[i]!);
      i++;
      out.push(h('pre', {}, code.join('\n')));
    } else if (line.trim().startsWith('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] ?? '')) {
      const head = cells(line), rows: Node[][] = [];
      for (i += 2; i < lines.length && lines[i]!.trim().startsWith('|'); i++) rows.push(cells(lines[i]!));
      out.push(table(head, rows, 'Tabelle in der Antwort'));
    } else if (/^#{1,6}\s/.test(line)) {
      out.push(h('h3', {}, ...inline(line.replace(/^#+\s*/, ''))));
      i++;
    } else if (LIST.test(line)) {
      const items: Node[] = [], ordered = /^\s*\d/.test(line);
      for (; i < lines.length && LIST.test(lines[i]!); i++) items.push(h('li', {}, ...inline(lines[i]!.replace(LIST, ''))));
      out.push(h(ordered ? 'ol' : 'ul', {}, ...items));
    } else {
      out.push(h('p', {}, ...inline(line)));
      i++;
    }
  }
  return h('div', {}, ...out);
}
