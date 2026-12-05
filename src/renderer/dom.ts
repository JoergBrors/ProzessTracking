type Child = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on') || k in node && !k.startsWith('aria')) (node as any)[k] = v;
    else node.setAttribute(k, String(v));
  }
  node.append(...children.filter((c): c is Node | string | number => c !== null && c !== undefined && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  return node;
}
export const button = (label: string, onclick: () => unknown, props: Record<string, unknown> = {}) => h('button', { type: 'button', onclick, ...props }, label);
export const field = (label: string, control: HTMLElement) => h('label', { className: 'field' }, h('span', {}, label), control);
export function select(options: [string | number, string][], value: unknown, props: Record<string, unknown> = {}) {
  const s = h('select', props, ...options.map(([v, l]) => h('option', { value: String(v) }, l)));
  s.value = String(value ?? '');
  return s;
}
export const table = (headers: string[], rows: Child[][], label: string) => h('div', { className: 'scroll', tabIndex: 0, role: 'region', 'aria-label': label },
  h('table', {}, h('thead', {}, h('tr', {}, ...headers.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c)))))));
export const pill = (text: string) => h('span', { className: 'pill ' + (['Abgeschlossen', 'Erledigt'].includes(text) ? 'good' : ['Blockiert', 'Ungültiger Wert'].includes(text) ? 'bad' : text === 'In Bearbeitung' ? 'warn' : '') }, text);
