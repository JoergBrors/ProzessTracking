// Who would receive data, and whether the user has agreed to that (Microsoft Store Policies 10.5.2 and 10.5.3).
// Pure: the main process stores the records and asks here before every transfer.

/** Raise it when considerably more is sent than the notice says: every recipient is then asked again. */
export const NOTICE_VERSION = 1;

export interface Recipient { id: string; name: string; address: string; /** key of a privacy statement the application may open */ policy: string }
export interface ConsentRecord { id: string; name: string; at: string; version: number }

export const POLICY_LINKS: Record<string, string> = {
  foundry: 'https://privacy.microsoft.com/privacystatement',
  openai: 'https://openai.com/policies/privacy-policy/',
  gemini: 'https://policies.google.com/privacy',
  vertex: 'https://cloud.google.com/terms/cloud-privacy-notice',
};
const NAMES: Record<string, string> = { foundry: 'Microsoft Foundry', openai: 'OpenAI', gemini: 'Google Gemini', vertex: 'Google Vertex AI' };

export function providerRecipient(kind: string, address: string): Recipient {
  return { id: `ai:${kind}:${address}`, name: NAMES[kind] ?? kind, address, policy: kind };
}
/** Internet search sends the question beyond the provider's own service. */
export function searchRecipient(provider: Recipient): Recipient {
  return { id: 'web:' + provider.address, name: provider.name + ': Internetsuche / web search', address: provider.address, policy: provider.policy };
}
/** `projects`: the server was joined with "@", so content from projects may reach it. */
export function serverRecipient(name: string, url: string, projects: boolean): Recipient {
  return { id: (projects ? 'mcp+projects:' : 'mcp:') + url, name: `${name} (MCP)${projects ? ' mit Projektinhalten / with project content' : ''}`, address: url, policy: '' };
}
export function missing(needed: Recipient[], records: ConsentRecord[]): Recipient[] {
  const agreed = new Set(records.filter((r) => r.version === NOTICE_VERSION).map((r) => r.id));
  // agreeing to the wider transfer covers the narrower one
  return needed.filter((n) => !agreed.has(n.id) && !(n.id.startsWith('mcp:') && agreed.has('mcp+projects:' + n.id.slice(4))));
}
export function grant(needed: Recipient[], records: ConsentRecord[], at: string): ConsentRecord[] {
  const ids = new Set(needed.map((n) => n.id));
  return [...records.filter((r) => !ids.has(r.id)), ...needed.map((n) => ({ id: n.id, name: n.name, at, version: NOTICE_VERSION }))];
}
