// Histórico de sessões de terminal (GET /api/terminals/history) para a tela de retomada. PURO (sem React): só organiza e rotula os dados que o servidor já devolve.
// A decisão de poder retomar é SEMPRE do servidor (`resumable`/`blockedReason`); aqui nada é inferido nem recalculado, e a retomada refaz todas as checagens lá.
export const STATE_LABEL = Object.freeze({ running: 'ativa', interrupted: 'interrompida', exited: 'encerrada' });
export const REASON_LABEL = Object.freeze({
  user: 'fechada por você', exit: 'terminou sozinha', shutdown: 'estava aberta quando o servidor foi encerrado', crash: 'estava aberta quando o servidor caiu',
});
const BLOCKED_SHORT = Object.freeze({
  session_active: 'já está aberta', transcript_missing: 'sem transcrição', workspace_missing: 'workspace removido', workspace_invalid: 'workspace inválido',
  worktree_missing: 'worktree removido', worktree_invalid: 'worktree indisponível', worktree_busy: 'worktree em uso', cwd_mismatch: 'pasta diferente', role_unknown: 'papel inexistente', invalid_record: 'registro inválido',
  flow_copy_resume: 'etapa de missão: retome pela missão', // cópia de etapa só reabre pelo Retomar da missão, que confere a cópia antes
  planner_session: 'planejador: abra pela missão', // o Planejador só nasce pelo "Nova por briefing" em Missões (nunca restaurado pelo histórico)
});
const arr = (x) => (Array.isArray(x) ? x : []);

/**
 * Linhas do histórico de UM workspace. `restore` = sessões que estavam abertas quando o servidor parou (interrompidas) e ainda podem voltar; vêm primeiro.
 * Dentro de cada grupo vale a ordem do servidor (mais recente primeiro). `topicId` (opcional) restringe ao tópico ativo; Geral (null) = sessões sem tópico.
 */
export function historyRows({ history, workspaceId, topics = [], topicId, onlyTopic = false }) {
  const title = new Map(arr(topics).map((t) => [t.id, t.title]));
  const rows = arr(history).filter((h) => h && h.workspaceId === workspaceId && (!onlyTopic || (h.topicId ?? null) === (topicId ?? null))).map((h) => ({
    id: h.id, title: String(h.title ?? ''), roleLabel: h.roleLabel ?? h.role, color: h.color ?? null, state: h.state, stateLabel: STATE_LABEL[h.state] ?? String(h.state),
    reasonLabel: REASON_LABEL[h.closedReason] ?? null, topicId: h.topicId ?? null, topicTitle: h.topicId ? (title.get(h.topicId) ?? 'tópico arquivado') : 'Geral',
    resumable: h.resumable === true, active: h.active === true, blockedCode: h.blockedReason ?? null, blockedShort: BLOCKED_SHORT[h.blockedReason] ?? null, blockedMessage: h.blockedMessage ?? null,
    resumes: Number.isInteger(h.resumes) ? h.resumes : 0, usesWorktree: !!h.worktreeId, startedAt: h.startedAt ?? null, endedAt: h.endedAt ?? h.interruptedAt ?? null, forked: !!h.forkedFrom,
    reopen: h.state === 'interrupted' && h.resumable !== true && h.reopenable === true, // estava aberto mas não tem como retomar a conversa (nunca conversou, ou o Codex): volta como terminal NOVO, com o mesmo papel e worktree
    restore: h.state === 'interrupted' && (h.resumable === true || h.reopenable === true),
  }));
  return { restore: rows.filter((r) => r.restore), others: rows.filter((r) => !r.restore) };
}

/** Corpo do POST /api/terminals/resume: só o id do registro (UUID, caminhos e papel vêm do banco, nunca do cliente). */
export const resumeBody = ({ recordId, fork = false, reopen = false, ack = false, cols = 120, rows = 32 }) => ({ recordId, fork: fork === true && reopen !== true, ...(reopen === true ? { reopen: true } : {}), cols, rows, ...(ack ? { acknowledgeProjectConfig: true } : {}) });

/** O servidor recusou por configuração executável não revisada: a tela pergunta e só repete com a confirmação explícita. */
export const needsConfigAck = (e) => e?.code === 'project_config_unreviewed';

/** Resumo de uma frase para a barra: quantas sessões estavam abertas e podem voltar. */
export const restoreSummary = (rows) => (rows.restore.length ? `${rows.restore.length} ${rows.restore.length === 1 ? 'sessão estava aberta' : 'sessões estavam abertas'} e pode${rows.restore.length === 1 ? '' : 'm'} ser retomada${rows.restore.length === 1 ? '' : 's'}` : null);

/**
 * Restauração em lote (só as que "estavam abertas" e que o servidor diz serem retomáveis; nunca fork). Respeita as vagas livres: o que não cabe fica de fora e é informado.
 * `room` = terminais ainda permitidos (limite do servidor menos os vivos).
 */
export function restorePlan(restoreRows, room) {
  const rows = arr(restoreRows).filter((r) => r && r.restore && (r.resumable || r.reopen));
  const n = Math.max(0, Number.isFinite(room) ? Math.floor(room) : 0);
  return { open: rows.slice(0, n), skipped: rows.slice(n) };
}

/** Resume o resultado do lote: results = [{ row, ok, error?, code? }]; `skippedNoRoom` = quantas ficaram de fora por falta de vaga. */
export function batchSummary(results, skippedNoRoom = 0) {
  const ok = arr(results).filter((r) => r.ok), bad = arr(results).filter((r) => !r.ok);
  const parts = [];
  if (ok.length) parts.push(`${ok.length} ${ok.length === 1 ? 'sessão retomada' : 'sessões retomadas'}`);
  if (bad.length) parts.push(`${bad.length} ${bad.length === 1 ? 'falhou' : 'falharam'}: ${bad.map((b) => `${b.row.title} (${b.error || 'erro'})`).join('; ')}`);
  if (skippedNoRoom > 0) parts.push(`${skippedNoRoom} ${skippedNoRoom === 1 ? 'ficou' : 'ficaram'} de fora por falta de vaga (limite de terminais)`);
  return { text: parts.join(' · ') || 'Nada a restaurar.', kind: bad.length || skippedNoRoom ? 'error' : 'info', ok: ok.length, failed: bad.length };
}

// ---- restauração automática ao entrar no workspace ----
export const AUTO_RESTORE_WINDOW_MS = 120_000; // um encerramento do servidor carimba todas as sessões em poucos segundos; 2 min cobre a lentidão sem alcançar outro encerramento
const ts = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? t : null; };

/**
 * Das sessões "estavam abertas" (restore), só as do ÚLTIMO encerramento: as que pararam até `windowMs` antes da mais recente. Sessões interrompidas num encerramento antigo
 * continuam disponíveis no Histórico (restauração manual), mas não voltam sozinhas. Sem data válida a sessão não entra.
 */
// Encerramento forçado (ex.: taskkill no Windows) deixa `endedAt` nulo e só `interruptedAt`: serve como instante de término.
const endOf = (r) => ts(r.endedAt ?? r.interruptedAt);
export function lastShutdownRestore(restoreRows, windowMs = AUTO_RESTORE_WINDOW_MS) {
  const rows = arr(restoreRows).filter((r) => r && r.restore && endOf(r) !== null);
  if (!rows.length) return [];
  const latest = Math.max(...rows.map(endOf));
  return rows.filter((r) => latest - endOf(r) <= windowMs);
}

/** Chave de "já tentei": o registro + o instante em que parou. Um novo encerramento do mesmo registro gera uma chave nova e pode voltar a restaurar. */
export const attemptKey = (r) => `${r.id}:${r.endedAt}`;

/** Preferência local (só deste navegador; o padrão é LIGADO). */
export const AUTO_RESTORE_KEY = 'forge.autoRestore';
export function readAutoRestore(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) { try { return storage?.getItem(AUTO_RESTORE_KEY) !== '0'; } catch { return true; } }
export function writeAutoRestore(on, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) { try { storage?.setItem(AUTO_RESTORE_KEY, on ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta sessão */ } }

/**
 * Sessões que ESTAVAM abertas no último encerramento mas o servidor bloqueou (processo antigo ainda vivo, worktree indisponível, conta removida...): saem da lista de restauração
 * sem aviso. Devolve { id, title, why } para a barra mostrar o motivo. Não inclui as que nunca voltam sozinhas (planejador, etapa de missão, já reaberta).
 */
const NEVER_AUTO = new Set(['planner_session', 'flow_copy_resume', 'superseded']);
export function lostFromShutdown(rows, windowMs = AUTO_RESTORE_WINDOW_MS) {
  const all = [...arr(rows?.restore), ...arr(rows?.others)].filter((r) => r && r.state === 'interrupted' && endOf(r) !== null);
  if (!all.length) return [];
  const latest = Math.max(...all.map(endOf));
  return arr(rows?.others).filter((r) => r && r.state === 'interrupted' && endOf(r) !== null && latest - endOf(r) <= windowMs && !NEVER_AUTO.has(r.blockedCode))
    .map((r) => ({ id: r.id, title: r.title, why: r.blockedShort || r.blockedMessage || 'bloqueada pelo servidor' }));
}
