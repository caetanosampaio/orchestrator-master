// "Receitas" das IAs: como instalar cada uma e como o usuário entra nela. Só entram como instalação automática (verified: true) as que conferi na fonte oficial; as demais
// aparecem com o passo a passo manual (o comando guardado em providers/*.js). NADA aqui vem do cliente ou da CLI: são constantes do código, rodadas sem interpolar entrada alguma.
//   install.win32 / install.posix: { script } = linha única para o PowerShell (Windows) ou para /bin/sh (Mac e Linux); npm = pacote global (precisa do Node).
//   login: 'command' = o FORGE conduz o login (Claude: claude auth login) · 'terminal' = o login é na tela da própria CLI (o FORGE abre um terminal com ela e a instrução).
import { getProvider } from './providers/index.js';

const npm = (pkg) => Object.freeze({ win32: Object.freeze({ script: `npm install -g ${pkg}` }), posix: Object.freeze({ script: `npm install -g ${pkg}` }) });

export const RECIPES = Object.freeze({
  claude: Object.freeze({ verified: true, hasStatus: true, needsNode: false, install: Object.freeze({ win32: Object.freeze({ script: 'irm https://claude.ai/install.ps1 | iex' }), posix: Object.freeze({ script: 'curl -fsSL https://claude.ai/install.sh | bash' }) }), login: 'command', loginHint: 'O navegador abre para você entrar na sua conta do Claude (é preciso um plano pago).', source: 'https://code.claude.com/docs/en/setup' }),
  codex: Object.freeze({ verified: true, hasStatus: true, needsNode: true, install: npm('@openai/codex'), login: 'terminal', loginHint: 'No terminal que abrir, escolha "Sign in with ChatGPT" e conclua no navegador.', source: 'https://developers.openai.com/codex/auth' }),
  gemini: Object.freeze({ verified: true, needsNode: true, install: npm('@google/gemini-cli'), login: 'terminal', loginHint: 'No terminal que abrir, escolha "Login with Google" e conclua no navegador.', source: 'https://geminicli.com/docs/get-started' }),
  copilot: Object.freeze({ verified: true, needsNode: true, install: npm('@github/copilot'), login: 'terminal', loginHint: 'No terminal que abrir, digite /login e siga os passos (é preciso uma assinatura do Copilot; pede Node 22 ou mais novo).', source: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli' }),
});

/** Visão para a interface de um provider: o que o botão pode fazer. `manual` = o comando para o usuário rodar quando a instalação não é automática. */
export function recipeView(id) {
  const r = Object.hasOwn(RECIPES, id) ? RECIPES[id] : null;
  let manual = null; try { manual = getProvider(id)?.install ?? null; } catch { manual = null; }
  return { id, automatic: r?.verified === true, hasStatus: r?.hasStatus === true, needsNode: r?.needsNode === true, login: r?.login ?? 'terminal', loginHint: r?.loginHint ?? 'Abra a IA num terminal do FORGE e entre na conta pela própria CLI.', manual: typeof manual === 'string' ? manual : null };
}

/** Processo da instalação para esta plataforma, ou null se a IA não tem receita verificada. Sem shell do sistema além do próprio interpretador da linha fixa. */
export function installCommand(id, platform = process.platform) {
  const r = Object.hasOwn(RECIPES, id) ? RECIPES[id] : null;
  if (!r || r.verified !== true) return null;
  if (platform === 'win32') return { file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', r.install.win32.script], display: r.install.win32.script };
  return { file: '/bin/bash', args: ['-c', `set -o pipefail; ${r.install.posix.script}`], display: r.install.posix.script }; // bash com pipefail: curl que falha não vira "instalado"
}
