// Provedor OpenCode (`opencode`): o que é específico dele num terminal interativo (pane). Mesma interface do claude.js/codex.js.
//
// NÍVEL 2 (terminal + tarefas de time). Conferido contra a documentação oficial (opencode.ai/docs, V2, jun/2026), e CONFERIDO contra a CLI 1.19.6 instalada (dez/2026):
//   - sem argumentos: a CLI 1.19.6 NÃO aceita mais `--standalone` (recusa a opção e mostra a ajuda, e o terminal fechava na hora); o TUI abre o próprio servidor local sozinho.
//   - modelo: `--model` só está documentado no `opencode run` (não no TUI), então o FORGE não escolhe modelo: vale o do próprio OpenCode (lista vazia = "padrão da CLI").
//   - PERMISSÕES: seguem a configuração do usuário no próprio OpenCode, e a política base documentada é PERMITIR tudo. Não há flag de somente leitura nem de acesso total, então
//     o FORGE não abre o planejador (readOnly: false; terminals.js recusa) e o "acesso total" não muda nada aqui. A interface avisa isso (permissionsNote).
//   - coordenação via OPENCODE_CONFIG: arquivo próprio do pane com o MCP remoto e o papel; o token fica só no ambiente do processo.
import path from 'node:path';
import { resolveOnPath, withoutClaudeEnv, frozenList } from './cli-path.js';

export const resolveOpencode = (opts = {}) => resolveOnPath(['opencode'], opts);

export const OPENCODE_OPTIONS = Object.freeze({ models: frozenList([]), efforts: frozenList([]) });
export const OPENCODE_PERMISSIONS_NOTE = 'As permissões seguem a configuração do próprio OpenCode (por padrão ele não pede confirmação). O FORGE não abre o OpenCode como planejador.';
export const MCP_TOKEN_ENV = 'FORGE_MCP_TOKEN';
const SERVER_KEY_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Configuração exclusiva do pane: credencial referenciada pelo ambiente, nunca gravada no arquivo. */
export function opencodePaneFiles({ dir, prompt = '', mcp = null } = {}) {
  if (typeof dir !== 'string' || !dir || typeof mcp?.serverName !== 'string' || !SERVER_KEY_RE.test(mcp.serverName) || typeof mcp.url !== 'string' || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/.test(mcp.url)) return { files: {}, env: {} };
  const agentId = `forge_${mcp.serverName}`;
  const config = {
    $schema: 'https://opencode.ai/config.json',
    default_agent: agentId,
    agents: {
      [agentId]: {
        description: 'Agente coordenado pelo FORGE',
        mode: 'primary',
        system: typeof prompt === 'string' ? prompt.trim() : '',
      },
    },
    mcp: {
      servers: {
        [mcp.serverName]: {
          type: 'remote',
          url: mcp.url,
          oauth: false,
          headers: { Authorization: `Bearer {env:${MCP_TOKEN_ENV}}` },
          codemode: false,
        },
      },
    },
  };
  const file = path.join(dir, 'opencode.json');
  return { files: { 'opencode.json': JSON.stringify(config, null, 2) }, env: { OPENCODE_CONFIG: file } };
}

export const opencodeProvider = Object.freeze({
  id: 'opencode',
  label: 'OpenCode',
  resolve: resolveOpencode,
  options: OPENCODE_OPTIONS,
  notFoundMessage: 'O OpenCode não foi encontrado no PATH (instale com "npm i -g opencode-ai" ou pelo site opencode.ai e conecte um provedor com "opencode auth login").',
  install: 'npm i -g opencode-ai',
  permissionsNote: OPENCODE_PERMISSIONS_NOTE,
  capabilities: Object.freeze({ resume: false, fork: false, hooks: false, plugins: false, accounts: false, transcript: false, mcp: true, mcpVerified: false, state: false, readOnly: false }),
  mcpTransport: 'env',
  mcpTokenEnv: MCP_TOKEN_ENV,
  paneFiles: opencodePaneFiles,
  // HIPÓTESE (não verificada sem a CLI): o TUI aceita colagem entre colchetes; o Enter segue separado.
  submit: Object.freeze({ bracketed: true, delayMs: 300 }),
  // opencode.json(c) na raiz e a pasta .opencode (config, agentes, PLUGINS em JS/TS que rodam no processo). Qualquer chave conta (`keys: '*'`): o detector de chaves é o do Claude Code.
  projectConfig: Object.freeze({ files: Object.freeze(['opencode.json', 'opencode.jsonc']), dirs: Object.freeze(['.opencode']), keys: '*' }),
  envFor: withoutClaudeEnv,
  /** Argumentos do pane (sempre sessão nova). Somente leitura não é garantido por esta CLI: recusa (o terminals.js já barra antes, pela capacidade `readOnly`). */
  paneArgs({ mode = 'new', readOnly = false } = {}) {
    if (mode !== 'new') throw new Error('O OpenCode não oferece retomada nem bifurcação neste adaptador.');
    if (readOnly === true) throw new Error('O OpenCode não garante somente leitura.');
    return [];
  },
});
