// Ponte MCP (stdio -> HTTP) para as CLIs que só leem servidores MCP de um arquivo global e não aceitam o token por terminal (Antigravity). A CLI roda este programa como
// filho dela; o endereço e a credencial vêm do ambiente que SÓ os terminais do FORGE recebem (FORGE_MCP_URL, FORGE_MCP_TOKEN). Fora deles, responde sem ferramentas.
// O token só vai para o loopback (127.0.0.1) e nunca é gravado nem impresso.
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const MCP_URL_RE = /^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/, TOKEN_RE = /^[0-9a-f]{48}$/;

export function createBridge({ env = process.env, fetchImpl = fetch } = {}) {
  const url = env.FORGE_MCP_URL, token = env.FORGE_MCP_TOKEN, on = MCP_URL_RE.test(String(url)) && TOKEN_RE.test(String(token));
  /** Uma mensagem JSON-RPC -> a resposta (ou null para notificação). Nunca lança. */
  return async function handle(msg) {
    if (!msg || typeof msg !== 'object' || msg.id === undefined) return null;
    const reply = (result) => ({ jsonrpc: '2.0', id: msg.id, result }), fault = (message) => ({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message } });
    if (!on) {
      if (msg.method === 'initialize') return reply({ protocolVersion: msg.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'forge-maestro', version: '1.0.0' } });
      return msg.method === 'tools/list' ? reply({ tools: [] }) : msg.method === 'ping' ? reply({}) : fault('Disponível só nos terminais do FORGE.');
    }
    try {
      const r = await fetchImpl(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(msg), signal: AbortSignal.timeout(30_000) });
      if (!r.ok) return fault(`O FORGE recusou o pedido (HTTP ${r.status}).`);
      return await r.json();
    } catch { return fault('Não foi possível falar com o FORGE.'); }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const handle = createBridge();
  createInterface({ input: process.stdin }).on('line', async (line) => {
    let msg; try { msg = JSON.parse(line); } catch { return; }
    const out = await handle(msg);
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  });
}
