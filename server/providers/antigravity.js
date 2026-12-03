// Provedor Antigravity CLI (`agy`, do Google; sucessora do Gemini CLI para contas pessoais desde 18/06/2026). NÍVEL 1 (só terminal).
// Conferido contra a documentação oficial (antigravity.google/docs/cli, nov/2026), NÃO contra a CLI instalada:
//   - modos: `--mode=plan` (só ferramentas de leitura: o planejador do terminal), `--dangerously-skip-permissions` (acesso total); sem eles, o modo padrão pede aprovação;
//   - MCP só por arquivo (~/.gemini/config/mcp_config.json ou .agents/mcp_config.json do projeto) e nenhuma forma documentada de passar instruções extras: sem coordenação.
import path from 'node:path';
import { cliProvider, resolveOnPath } from './cli-path.js';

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
  capabilities: { readOnly: true },
  projectDirs: ['.agents'], // mcp_config.json do workspace (e as regras e skills do Antigravity)
  paneArgs: ({ fullAccess, readOnly }) => (readOnly ? ['--mode=plan'] : fullAccess ? ['--dangerously-skip-permissions'] : []),
});
