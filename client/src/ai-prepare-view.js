// Estado de cada IA na tela de preparação (components/AiPrepare.jsx), em função pura: instalada e logada = "ready"; instalada sem login conhecido = "installed";
// não instalada = "missing". `recipes` vem de GET /api/ai-setup, `providers` e `accounts` de GET /api/accounts. Nada aqui executa coisa alguma.
import { accountSummary } from './accounts-view.js';

const ORDER = { ready: 0, installed: 1, missing: 2 };

export function providerStates({ accounts = [], providers = [], recipes = [], install = null } = {}) {
  const rows = (Array.isArray(recipes) ? recipes : []).filter((r) => r && typeof r.id === 'string').map((r) => {
    const p = (providers ?? []).find((x) => x?.id === r.id) ?? null;
    const mine = (accounts ?? []).filter((a) => a?.provider === r.id), ok = mine.find((a) => a.status?.loggedIn === true) ?? null;
    const installed = p?.available === true;
    const state = ok ? 'ready' : installed ? 'installed' : 'missing';
    const installing = install?.state === 'running' && install.provider === r.id;
    const detail = ok ? (accountSummary(ok) || 'Conectada')
      : installed ? (r.login === 'command' ? 'Instalada. Falta entrar na conta.' : 'Instalada. O login é feito na tela da própria IA.')
      : install?.state === 'done' && install.provider === r.id ? 'A instalação terminou, mas a IA ainda não foi encontrada. Reabra o FORGE e use "Verificar de novo".'
      : r.automatic ? 'Não instalada.' : r.manual ? `Não instalada. Instale com: ${r.manual}` : 'Não instalada.';
    return { id: r.id, label: p?.label ?? r.id, state, detail, automatic: r.automatic === true, needsNode: r.needsNode === true, login: r.login === 'command' ? 'command' : 'terminal', loginHint: typeof r.loginHint === 'string' ? r.loginHint : '', manual: typeof r.manual === 'string' ? r.manual : null, installing, failed: state === 'missing' && install?.state === 'failed' && install.provider === r.id ? (install.error || 'A instalação falhou.') : null };
  });
  return rows.sort((a, b) => ORDER[a.state] - ORDER[b.state]);
}

/** Texto do botão principal da linha. */
export function installLabel(row) {
  if (row.state === 'ready') return null;
  if (row.state === 'installed') return row.login === 'command' ? 'Entrar' : 'Abrir e entrar';
  return row.automatic ? 'Instalar e entrar' : null;
}
