// Client for external MCP servers (Streamable HTTP). Only tools that the server marks as read-only are offered to a model.
import type { Fetch } from './providers.js';

export interface RemoteServer { name: string; url: string; /** bearer token, if the server needs one */ token?: string }
export interface RemoteTool { name: string; description: string; inputSchema: object; readOnly: boolean }

export function serverUrl(value: unknown): string {
  let url: URL;
  try { url = new URL(String(value ?? '').trim()); } catch { throw Error('Bitte eine vollständige Adresse angeben, zum Beispiel https://learn.microsoft.com/api/mcp.'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Ein MCP-Server muss über https ohne Zugangsdaten in der Adresse erreichbar sein.');
  return url.href;
}

/** The JSON-RPC answer with this id, from a JSON body or an event stream. */
async function answer(response: Response, id: number): Promise<any> {
  const text = await response.text();
  if (text.length > 2_000_000) throw Error('Die Antwort des MCP-Servers ist zu groß.');
  const bodies = (response.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split(/\r?\n\r?\n/).map((event) => event.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('\n'))
    : [text];
  for (const body of bodies) {
    try { const message = JSON.parse(body); if (message?.id === id) return message; } catch { /* other events */ }
  }
  throw Error('Der MCP-Server hat nicht verständlich geantwortet.');
}

export async function connect(fetcher: Fetch, server: RemoteServer, signal?: AbortSignal) {
  const url = serverUrl(server.url);
  let session = '', id = 0;
  const post = async (body: object) => {
    const response = await fetcher(url, {
      method: 'POST', redirect: 'error', ...(signal ? { signal } : {}),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...(session ? { 'Mcp-Session-Id': session } : {}), ...(server.token ? { Authorization: 'Bearer ' + server.token } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', ...body }),
    });
    if (response.status === 401) throw Error(`${server.name}: Anmeldung erforderlich oder abgelaufen.`);
    if (!response.ok) throw Error(`${server.name}: Der MCP-Server antwortet mit Status ${response.status}.`);
    session = response.headers.get('mcp-session-id') ?? session;
    return response;
  };
  const rpc = async (method: string, params: object) => {
    const mine = ++id, message = await answer(await post({ id: mine, method, params }), mine);
    if (message.error) throw Error(`${server.name}: ${String(message.error.message).slice(0, 300)}`);
    return message.result;
  };
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-client', version: '1' } });
  await post({ method: 'notifications/initialized' });
  const listed = await rpc('tools/list', {});
  const tools: RemoteTool[] = (Array.isArray(listed?.tools) ? listed.tools : []).slice(0, 40).map((t: any) => ({
    name: String(t.name), description: String(t.description ?? '').slice(0, 1000), inputSchema: t.inputSchema ?? { type: 'object' }, readOnly: t.annotations?.readOnlyHint === true,
  }));
  return {
    tools,
    async call(name: string, args: unknown): Promise<{ text: string; failed: boolean }> {
      const result = await rpc('tools/call', { name, arguments: args });
      const text = (result?.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n');
      return { text: text || JSON.stringify(result?.structuredContent ?? {}), failed: !!result?.isError };
    },
  };
}

/** The read-only tools of all servers behind one JSON-RPC function, in the shape the assistant loop uses. */
export async function gateway(fetcher: Fetch, servers: RemoteServer[], signal?: AbortSignal) {
  const routes = new Map<string, { run: (args: unknown) => Promise<{ text: string; failed: boolean }> }>();
  const tools: { name: string; description: string; inputSchema: object }[] = [], problems: string[] = [];
  for (const [i, server] of servers.entries()) {
    try {
      const remote = await connect(fetcher, server, signal);
      for (const t of remote.tools.filter((x) => x.readOnly)) {
        const name = `s${i + 1}_${t.name.replace(/[^A-Za-z0-9_-]/g, '_')}`.slice(0, 64);
        routes.set(name, { run: (args) => remote.call(t.name, args) });
        tools.push({ name, description: `[${server.name}] ${t.description}`, inputSchema: t.inputSchema });
      }
    } catch (e) { problems.push((e as Error).message); }
  }
  if (!tools.length) throw Error(problems.join(' ') || 'Kein eingebundener MCP-Server bietet ein Werkzeug an, das als „nur lesen“ gekennzeichnet ist.');
  return {
    problems,
    async rpc(message: any): Promise<any> {
      if (message.method === 'tools/list') return { result: { tools } };
      const route = routes.get(message.params?.name);
      if (!route) return { error: { message: 'Unbekanntes Werkzeug.' } };
      try {
        const out = await route.run(message.params.arguments);
        return { result: { content: [{ type: 'text', text: out.text }], isError: out.failed } };
      } catch (e) { return { error: { message: (e as Error).message } }; }
    },
  };
}
