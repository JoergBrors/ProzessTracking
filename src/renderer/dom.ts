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
export const table = (headers: (string | Node)[], rows: Child[][], label: string) => h('div', { className: 'scroll', tabIndex: 0, role: 'region', 'aria-label': label },
  h('table', {}, h('thead', {}, h('tr', {}, ...headers.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c)))))));
export const pill = (text: string) => h('span', { className: 'pill ' + (['Abgeschlossen', 'Erledigt'].includes(text) ? 'good' : ['Blockiert', 'Ungültiger Wert'].includes(text) ? 'bad' : text === 'In Bearbeitung' ? 'warn' : '') }, text);

let errorCount = 0;
/** Runs an action and shows its error next to the given control, announced to screen readers. */
export async function atField(control: HTMLElement, action: () => Promise<unknown>): Promise<boolean> {
  const id = control.getAttribute('data-error') ?? 'err-' + ++errorCount;
  control.setAttribute('data-error', id);
  document.getElementById(id)?.remove();
  control.removeAttribute('aria-invalid');
  control.removeAttribute('aria-describedby');
  try {
    await action();
    return true;
  } catch (e) {
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', id);
    (control.closest('label') ?? control).after(h('div', { id, className: 'error', role: 'alert' }, (e as Error).message));
    control.focus();
    return false;
  }
}
