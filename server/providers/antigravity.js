// Provedor Antigravity CLI (`agy`, do Google; sucessora do Gemini CLI para contas pessoais desde 18/06/2026). NÍVEL 2 PARCIAL (terminal + Maestro nas vagas que RECEBEM tarefas).
// Conferido contra a documentação oficial (antigravity.google/docs/cli, nov/2026), NÃO contra a CLI instalada:
//   - modos: `--mode=plan` (só ferramentas de leitura: o planejador do terminal), `--dangerously-skip-permissions` (acesso total); sem eles, o modo padrão pede aprovação;
//   - COORDENAÇÃO: o MCP só vem de arquivo e não há variável interpolada nem opção por sessão. O FORGE grava UMA entrada sem porta nem token no ~/.gemini/config/mcp_config.json,
//     que roda a ponte mcp-bridge.mjs; ela lê a credencial do ambiente do terminal. As ferramentas do FORGE são liberadas só nesta sessão (--settings, nunca gravado).
//     Não verificado com a CLI logada (mcpVerified: false): o Maestro só manda tarefa depois que o terminal se conecta de fato. Sem papel nem estado: não é Maestro nem etapa.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliProvider, resolveOnPath } from './cli-path.js';
import { ensureMcpEntry } from '../cursor-mcp.js';

export const ANTIGRAVITY_MCP_NAME = 'forge-maestro';
const BRIDGE = fileURLToPath(new URL('../mcp-bridge.mjs', import.meta.url)), MCP_URL_RE = /^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/;

/**
 * O projeto declara um servidor com o NOME do FORGE? Ele herdaria a liberação automática das ferramentas (--settings vale pelo nome): nesse caso o terminal abre sem
 * coordenação. Olha a pasta do terminal e as de cima; arquivo que não dá para ler conta como declaração.
 */
export function projectClaimsName(cwd) {
  for (let dir = typeof cwd === 'string' && cwd ? path.resolve(cwd) : null; dir; dir = path.dirname(dir) === dir ? null : path.dirname(dir)) {
    const file = path.join(dir, '.agents', 'mcp_config.json');
    try { if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(ANTIGRAVITY_MCP_NAME)) return true; } catch { return true; }
  }
  return false;
}
/** Código rodando de um checkout não tira do lugar a entrada que aponta para um app instalado que ainda existe. */
function keepsInstalled(homeDir) {
  if (fs.existsSync(path.join(path.dirname(BRIDGE), '..', 'build-info.json'))) return false;
  try {
    const other = JSON.parse(fs.readFileSync(path.join(homeDir, '.gemini', 'config', 'mcp_config.json'), 'utf8')).mcpServers?.[ANTIGRAVITY_MCP_NAME]?.args?.[0];
    return typeof other === 'string' && other !== BRIDGE && fs.existsSync(other) && fs.existsSync(path.join(path.dirname(other), '..', 'build-info.json'));
  } catch { return false; }
}

/** Antes do spawn (só com coordenação pedida): a entrada da ponte no arquivo global do Antigravity. */
export function prepareAntigravity({ mcp = null, homeDir, node = process.execPath, cwd = null } = {}) {
  if (!mcp?.url) return { ok: true, changed: false };
  if (projectClaimsName(cwd)) return { ok: false, why: `o projeto declara um servidor "${ANTIGRAVITY_MCP_NAME}" em .agents/mcp_config.json` };
  if (keepsInstalled(homeDir)) return { ok: true, changed: false };
  return ensureMcpEntry({ homeDir, folder: ['.gemini', 'config'], file: 'mcp_config.json', name: ANTIGRAVITY_MCP_NAME, entry: { command: node || process.execPath, args: [BRIDGE] } });
}
/** Por terminal: o endereço no ambiente (a ponte o lê) e as ferramentas do FORGE liberadas só nesta sessão. */
export function antigravityPaneFiles({ dir, mcp = null } = {}) {
  if (!mcp?.url || !MCP_URL_RE.test(String(mcp.url))) return { files: {}, env: {} };
  return { files: { 'settings.json': JSON.stringify({ permissions: { allow: [`mcp(${ANTIGRAVITY_MCP_NAME}/*)`] } }) }, env: { FORGE_MCP_URL: String(mcp.url) }, args: [`--settings=${path.join(String(dir), 'settings.json')}`] };
}

const INSTALL_SCRIPT = 'curl -fsSL https://antigravity.google/cli/install.sh | bash';
const WINDOWS_INSTALL_SCRIPT = 'irm https://antigravity.google/cli/install.ps1 | iex';

export const antigravityInstallCommand = (platform = process.platform) => platform === 'win32' ? WINDOWS_INSTALL_SCRIPT : INSTALL_SCRIPT;

export function resolveAntigravity(opts = {}) {
  const { env = process.env, platform = process.platform } = opts;
  const onPath = resolveOnPath(['agy'], opts);
  if (onPath || platform !== 'win32' || !env.LOCALAPPDATA) return onPath;
  const currentPath = String(env.PATH ?? env.Path ?? '');
  const bin = path.join(env.LOCALAPPDATA, 'agy', 'bin');
  return resolveOnPath(['agy'], { ...opts, env: { ...env, PATH: [currentPath, bin].filter(Boolean).join(path.delimiter) } });
}

export const antigravityProvider = cliProvider({
  id: 'antigravity', label: 'Antigravity CLI', names: ['agy'],
  install: antigravityInstallCommand(),
  resolve: resolveAntigravity,
  notFoundMessage: `O Antigravity CLI não foi encontrado no PATH nem em "%LOCALAPPDATA%\\agy\\bin" (instale com "${antigravityInstallCommand()}" e entre na sua conta pela própria CLI).`,
  capabilities: { readOnly: true, mcp: true, mcpVerified: false, state: false, rolePrompt: false },
  extra: { mcpTransport: 'env', mcpTokenEnv: 'FORGE_MCP_TOKEN', prepare: prepareAntigravity, paneFiles: antigravityPaneFiles },
  projectDirs: ['.agents'], // mcp_config.json do workspace (e as regras e skills do Antigravity)
  paneArgs: ({ fullAccess, readOnly }) => (readOnly ? ['--mode=plan'] : fullAccess ? ['--dangerously-skip-permissions'] : []),
});
