// Provedor OpenCode (`opencode`): o que é específico dele num terminal interativo (pane). Mesma interface do claude.js/codex.js/copilot.js.
//
// NÍVEL 2 (com o Maestro) a partir da CLI 2.x. CONFERIDO contra a CLI 2.5.1 instalada (dez/2026), de ponta a ponta com um servidor MCP de teste local e o modelo gratuito
// opencode/big-pickle (docs/opencode-coordenacao.md):
//   - `--standalone` (2.x): servidor PRIVADO do pane. Sem ele o TUI usa o serviço compartilhado em segundo plano, que ignora o ambiente e a configuração do pane. A 1.x recusa a
//     opção (o terminal fechava na hora): a escolha é pela versão (`opencode --version`, lida uma vez por executável). Sem versão 2 conhecida, o pane abre como terminal livre.
//   - Configuração por pane sem tocar na do usuário: OPENCODE_CONFIG=<arquivo> na pasta do pane (0700/0600, apagada no fim). O arquivo leva o servidor MCP do FORGE
//     (type remote), o papel (`instructions`, arquivo .md da mesma pasta) e a pré-aprovação SÓ das ferramentas desse servidor (`permission: { "<servidor>_*": "allow" }`;
//     com `"*": "ask"` o resto seguiu pedindo). O TOKEN não vai no arquivo: a CLI troca `{env:FORGE_MCP_TOKEN}` pelo ambiente do pane (verificado: o servidor recebeu o Bearer certo).
//   - `--auto` (aprova o que não está negado) só com o acesso total do usuário. Sem somente leitura garantido: não abre o planejador (readOnly: false).
//   - Estado: o TUI emite OSC 7501 (state=idle|working|blocked|clear, com app=opencode e às vezes id=/kind=/title=/msg= em qualquer ordem). Visto ao vivo: idle -> working ->
//     (blocked:kind=permission) -> clear -> idle.
//   - Modelo: o FORGE não escolhe (vale o do próprio OpenCode; lista vazia = "padrão da CLI").
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { resolveOnPath, withoutClaudeEnv, frozenList } from './cli-path.js';

export const resolveOpencode = (opts = {}) => resolveOnPath(['opencode'], opts);

export const OPENCODE_OPTIONS = Object.freeze({ models: frozenList([]), efforts: frozenList([]) });
export const OPENCODE_PERMISSIONS_NOTE = 'Sem acesso total, as permissões seguem a configuração do próprio OpenCode (por padrão ele não pede confirmação); com acesso total o FORGE abre com --auto (CLI 2.x). Só as ferramentas do FORGE são pré-aprovadas. O FORGE não abre o OpenCode como planejador.';
export const OPENCODE_MIN_MAJOR = 2; // --standalone e a coordenação com o Maestro
export const MCP_TOKEN_ENV = 'FORGE_MCP_TOKEN';

const SERVER_KEY_RE = /^[A-Za-z0-9_-]{1,64}$/, MCP_URL_RE = /^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/, TOKEN_RE = /^[0-9a-f]{48}$/;

// ---------- versão da CLI ----------
/** Versão "X.Y.Z" do texto de `opencode --version` (ex.: "opencode v2.5.1"), ou null. */
export function parseOpencodeVersion(text) {
  const m = /(?:^|[\sv])(\d{1,4})\.(\d{1,4})\.(\d{1,6})(?![\d.])/.exec(String(text ?? ''));
  return m ? { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), text: `${m[1]}.${m[2]}.${m[3]}` } : null;
}

const RETRY_MS = 60_000; // falha ao ler a versão: tenta de novo depois disso (nunca a cada pane)
const FRESH_MS = 600_000; // versão lida com sucesso vale por 10 min: quem trocar a CLI no mesmo caminho não fica com o valor antigo até reiniciar o servidor
/**
 * Leitor da versão com cache por executável. `command` = { file, args, viaShell } (o mesmo que o terminals.js vai abrir). `run` = spawnSync (injetável nos testes).
 * No Windows o wrapper .cmd do npm vai pelo cmd.exe com a linha montada aqui; caminho com aspas ou % não é lido (versão desconhecida).
 */
export function createVersionReader({ run = spawnSync, now = Date.now } = {}) {
  const cache = new Map();
  return function versionOf(command) {
    if (!command || typeof command.file !== 'string' || !command.file) return null;
    const args = Array.isArray(command.args) ? command.args.map(String) : [];
    const key = [command.file, ...args].join('\u0000');
    const hit = cache.get(key);
    if (hit && now() - hit.at < (hit.version ? FRESH_MS : RETRY_MS)) return hit.version;
    let version = null;
    try {
      const opts = { encoding: 'utf8', timeout: 3000, windowsHide: true, env: withoutClaudeEnv() };
      let r;
      if (command.viaShell) {
        const target = args[args.length - 1] ?? '';
        if (!target || /["%\r\n]/.test(target)) throw new Error('caminho não suportado');
        r = run(command.file, ['/d', '/v:off', '/s', '/c', `""${target}" --version"`], { ...opts, windowsVerbatimArguments: true });
      } else r = run(command.file, [...args, '--version'], opts);
      version = r && r.status === 0 ? parseOpencodeVersion(`${r.stdout ?? ''}`) : null;
    } catch { version = null; }
    cache.set(key, { version, at: now() });
    return version;
  };
}

// ---------- arquivos do pane ----------
/**
 * Arquivos do pane com a CLI 2.x: `opencode.json` (servidor MCP do FORGE com o token pelo ambiente, papel e pré-aprovação só das ferramentas do FORGE) e `forge-role.md`.
 * Devolve { files, env, args }; sem MCP válido não há coordenação (nenhum arquivo nem ambiente).
 */
export function opencodePaneFiles({ dir, prompt = '', mcp = null }) {
  const files = {}, env = {};
  if (!dir || !mcp || !SERVER_KEY_RE.test(String(mcp.serverName)) || !MCP_URL_RE.test(String(mcp.url)) || !TOKEN_RE.test(String(mcp.token))) return { files, env, args: [] };
  const slash = (p) => p.split(path.sep).join('/');
  const config = {
    $schema: 'https://opencode.ai/config.json',
    mcp: { [mcp.serverName]: { type: 'remote', url: mcp.url, headers: { Authorization: `Bearer {env:${MCP_TOKEN_ENV}}` }, enabled: true } },
    permission: { [`${mcp.serverName}_*`]: 'allow' },
  };
  if (typeof prompt === 'string' && prompt.trim()) { files['forge-role.md'] = `${prompt.trim()}\n`; config.instructions = [slash(path.join(dir, 'forge-role.md'))]; }
  files['opencode.json'] = JSON.stringify(config);
  env.OPENCODE_CONFIG = path.join(dir, 'opencode.json');
  return { files, env, args: [] };
}

// ---------- estado do agente (OSC 7501) ----------
const OSC_STATE = Object.freeze({ idle: 'idle', working: 'running', running: 'running', blocked: 'waiting', waiting: 'waiting', done: 'completed', completed: 'completed', error: 'error' });
const OSC_RE = /\x1b\]7501;([^\x07\x1b]{1,600})(?:\x07|\x1b\\)/g;
/** Estado mais recente anunciado pelo OpenCode nos dados do terminal (ou null). `carry` = resto da leitura anterior (sequência cortada entre dois pedaços). */
export function opencodeOscState(data, carry = '') {
  const text = carry + String(data);
  let state = null;
  for (const m of text.matchAll(OSC_RE)) {
    const f = Object.fromEntries(m[1].split(':').map((kv) => { const i = kv.indexOf('='); return i > 0 ? [kv.slice(0, i), kv.slice(i + 1)] : [kv, '']; }));
    if (f.app === 'opencode' && Object.hasOwn(OSC_STATE, f.state)) state = OSC_STATE[f.state]; // "clear" (sem app) e estados novos são ignorados
  }
  const open = text.lastIndexOf('\x1b]7501;');
  return { state, carry: open >= 0 && text.length - open < 700 && !/(?:\x07|\x1b\\)/.test(text.slice(open)) ? text.slice(open) : '' };
}

/** Fábrica (os testes injetam a leitura da versão). `versionOf(command)` -> { major, ... } | null. */
export function createOpencodeProvider({ versionOf = createVersionReader() } = {}) {
  const modern = (command) => (versionOf(command)?.major ?? 0) >= OPENCODE_MIN_MAJOR;
  const capabilities = Object.freeze({ resume: false, fork: false, hooks: false, plugins: false, accounts: false, transcript: false, mcp: true, readOnly: false, planner: false });
  return Object.freeze({
    id: 'opencode',
    label: 'OpenCode',
    resolve: resolveOpencode,
    options: OPENCODE_OPTIONS,
    notFoundMessage: 'O OpenCode não foi encontrado no PATH (instale com "npm i -g opencode-ai" ou pelo site opencode.ai e conecte um provedor com "opencode auth login"). Para trabalhar com o Maestro, use a versão 2 ou mais nova.',
    install: 'npm i -g opencode-ai',
    permissionsNote: OPENCODE_PERMISSIONS_NOTE,
    capabilities,
    permissionModes: Object.freeze(['bypass']),
    // Verificado na 2.5.1: colagem entre colchetes e o Enter separado.
    submit: Object.freeze({ bracketed: true, delayMs: 300 }),
    // opencode.json(c) na raiz e a pasta .opencode (config, agentes, PLUGINS em JS/TS que rodam no processo). Qualquer chave conta (`keys: '*'`): o detector de chaves é o do Claude Code.
    projectConfig: Object.freeze({ files: Object.freeze(['opencode.json', 'opencode.jsonc']), dirs: Object.freeze(['.opencode']), keys: '*' }),
    envFor: withoutClaudeEnv,
    mcpTransport: 'env', // credencial sem arquivo do Maestro: o token vai só no ambiente do pane e o arquivo do pane o referencia por {env:...}
    mcpTokenEnv: MCP_TOKEN_ENV,
    /** Arquivos do pane: só com a CLI 2.x (sem --standalone a configuração do pane não vale); senão o pane abre como terminal livre. */
    paneFiles: (opts = {}) => (modern(opts.command) ? opencodePaneFiles(opts) : { files: {}, env: {}, args: [] }),
    oscState: opencodeOscState,
    /** Argumentos do pane (sempre sessão nova): --standalone pela versão; --auto só com acesso total (e só na 2.x, onde foi verificado). */
    paneArgs({ mode = 'new', readOnly = false, fullAccess = false, command = null } = {}) {
      if (mode !== 'new') throw new Error('O OpenCode não oferece retomada nem bifurcação neste adaptador.');
      if (readOnly === true) throw new Error('O OpenCode não garante somente leitura.');
      return modern(command) ? ['--standalone', ...(fullAccess === true ? ['--auto'] : [])] : [];
    },
  });
}

export const opencodeProvider = createOpencodeProvider();
