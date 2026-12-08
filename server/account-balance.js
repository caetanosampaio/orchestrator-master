// Divisão de tarefas entre as contas de uma IA (só quando o usuário liga em "Dividir entre contas" no workspace).
// Função pura: recebe o estado e devolve a conta a usar; nunca lê disco, nunca chama CLI, nunca lança.

const AT_LIMIT_PCT = 99.5;

/** Maior uso (0..100) das janelas ainda vigentes da conta; sem leitura = null. `atLimit` = alguma janela vigente em 99,5 % ou mais. */
export function accountUsage(entry, nowMs = Date.now()) {
  let max = null, atLimit = false;
  for (const w of [entry?.session, entry?.week]) {
    const pct = Number(w?.usedPct), reset = Date.parse(w?.resetsAt);
    if (!Number.isFinite(pct) || (Number.isFinite(reset) && reset <= nowMs)) continue; // janela que já reiniciou não vale
    max = max === null ? pct : Math.max(max, pct);
    if (pct >= AT_LIMIT_PCT) atLimit = true;
  }
  return { max, atLimit };
}

/**
 * Escolhe a conta com MENOS terminais em andamento (contando os que estão sendo abertos agora, `reserved`); empate: a de menor uso da janela mais crítica
 * (sem leitura vale 50 %); último empate: a ordem da lista. Contas no limite ficam de fora; se TODAS estiverem no limite, devolve null (quem chamou segue o caminho normal).
 * `candidates` = [{ id }] já filtradas por provider e utilizáveis; `running` = sessões [{ accountId, status }]; `limits` = a visão crua de /api/limits ({ providers: [{ provider, accounts: [...] }] }).
 */
export function pickBalanced({ provider, candidates, running = [], reserved = new Map(), limits = null, nowMs = Date.now() } = {}) {
  if (!Array.isArray(candidates) || candidates.length < 2) return null;
  const byId = new Map();
  for (const p of Array.isArray(limits?.providers) ? limits.providers : []) {
    if (p?.provider !== provider) continue;
    for (const a of Array.isArray(p.accounts) ? p.accounts : []) if (a && typeof a.id === 'string') byId.set(a.id, accountUsage(a, nowMs));
  }
  const load = (id) => running.filter((s) => s?.accountId === id && s.status === 'running').length + (reserved.get(id) ?? 0);
  const rows = candidates.map((c, i) => ({ id: c.id, i, load: load(c.id), usage: byId.get(c.id) ?? { max: null, atLimit: false } })).filter((r) => !r.usage.atLimit);
  if (rows.length === 0) return null;
  rows.sort((a, b) => a.load - b.load || (a.usage.max ?? 50) - (b.usage.max ?? 50) || a.i - b.i);
  return rows[0].id;
}
