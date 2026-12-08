// The privacy notice before an external transfer, and the privacy policy.
import { pt, status } from './context.js';
import { button, h } from './dom.js';
import { DECLARATION, NOTICE, POLICY } from './privacy-text.js';

function modal(label: string, ...content: (Node | string)[]) {
  const box = h('dialog', { className: 'privacy' }, ...content);
  box.setAttribute('aria-label', label);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  return box;
}

export function showPolicy() {
  const box: HTMLDialogElement = modal('Datenschutzerklärung', button('Schließen / Close', () => box.close()),
    ...(['de', 'en'] as const).flatMap((l) => {
      const part = h('section', { lang: l }, h('h2', {}, POLICY[l].title), ...POLICY[l].sections.flatMap(([title, text]) => [h('h3', {}, title), h('p', {}, text)]));
      return [part];
    }));
}

/** True when every recipient of this request has been agreed to; otherwise asks. The main process checks again. */
export async function ensureConsent(request: { mode?: string; named?: string[]; server?: string }): Promise<boolean> {
  const open: { name: string; address: string; policy: string }[] = await pt['aiConsentOpen']!(request);
  if (!open.length) return true;
  return new Promise((done) => {
    let agreed = false;
    const declared = h('input', { type: 'checkbox' });
    const accept = button('Zustimmen und KI verwenden / Accept and use AI', async () => {
      await pt['aiConsentGive']!(request, declared.checked);
      // the setup panel shows what has been agreed to
      document.dispatchEvent(new Event('pt-consent'));
      agreed = true;
      box.close();
    }, { className: 'primary', disabled: true });
    declared.onchange = () => { accept.disabled = !declared.checked; };
    const box: HTMLDialogElement = modal(NOTICE.de.title,
      ...(['de', 'en'] as const).map((l) => h('section', { lang: l }, h('h2', {}, NOTICE[l].title), ...NOTICE[l].text.map((t) => h('p', {}, t)))),
      h('h3', {}, 'Empfänger / Recipients'),
      h('ul', {}, ...open.map((r) => h('li', {}, h('strong', {}, r.name), ' ' + r.address + ' ',
        r.policy ? button('Datenschutzerklärung des Anbieters / Provider privacy policy', () => pt['aiProviderPolicy']!(r.policy)) : 'Datenschutzbestimmungen beim Betreiber dieses Servers erfragen. / Ask the operator of this server for its privacy policy.'))),
      button('Datenschutzerklärung von ProzessTracking / ProzessTracking privacy policy', showPolicy),
      h('label', { className: 'check' }, declared, ' ' + DECLARATION),
      h('div', { className: 'toolbar' }, accept, button('Ablehnen / Decline', () => box.close())));
    box.addEventListener('close', () => {
      if (!agreed) status('Abgelehnt: Es wurde nichts übertragen.');
      done(agreed);
    });
  });
}
