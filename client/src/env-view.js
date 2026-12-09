// Visão derivada dos terminais para a sidebar e para a grade do Cockpit. PURA (sem React, sem rede): só reorganiza dados REAIS do servidor
// (workspaces, sessões de /api/terminals e tarefas do maestro). Nada é inventado: cada workspace cadastrado é um ambiente, sempre visível; trocar de ambiente só muda qual está ativo.

const base = (p) => String(p ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || String(p ?? '');
const parent = (p) => { const parts = String(p ?? '').replace(/[\\/]+$/, '').split(/[\\/]/); return parts.length > 1 ? parts.at(-2) : ''; };

/** Nome amigável: o rótulo que o usuário deu (displayName), senão o nome do workspace (ou a pasta); se dois ambientes ficam com o mesmo nome, a pasta-mãe os distingue ("app (clientes)"). */
export function friendlyNames(workspaces) {
  const label = (w) => (String(w.displayName ?? '').trim() || String(w.name ?? '').trim() || base(w.path) || 'sem nome');
  const count = new Map();
  for (const w of workspaces) count.set(label(w).toLowerCase(), (count.get(label(w).toLowerCase()) ?? 0) + 1);
  return new Map(workspaces.map((w) => [w.id, count.get(label(w).toLowerCase()) > 1 && parent(w.path) ? `${label(w)} (${parent(w.path)})` : label(w)]));
}

export const failedExit = (s) => s.status !== 'running' && Number.isInteger(s.exitCode) && s.exitCode !== 0;

/** Tarefa que espera a SUA decisão: pendente e não autorizada. Já autorizada (aprovada, ou do autônomo/open_agents) só espera o terminal ficar livre e vai sozinha: não é pedido ao usuário e não entra em contador nenhum. */
export const needsYou = (t) => !!t && t.status === 'pending' && t.authorized !== true;

/** Ids dos panes de destino de tarefas do maestro que esperam a sua decisão. */
export const pendingPanes = (tasks = []) => new Set((Array.isArray(tasks) ? tasks : []).filter((t) => needsYou(t) && typeof t.to === 'string').map((t) => t.to));

/**
 * Ambientes da sidebar: TODOS os workspaces cadastrados, na ordem de cadastro dos workspaces (estável: a lista não "pula" enquanto os agentes trabalham).
 * @returns {{id:string, name:string, path:string, active:boolean, total:number, running:number, working:number, exited:number, failed:number, pendingTasks:number, attention:boolean}[]}
 */
export function environments({ workspaces = [], sessions = [], activeId = null, workingIds = new Set(), maestroTasks = [], finished = new Set() } = {}) {
  const names = friendlyNames(workspaces);
  const byPane = new Map(sessions.map((s) => [s.id, s]));
  return workspaces
    .map((w) => {
      const mine = sessions.filter((s) => s.workspaceId === w.id);
      const running = mine.filter((s) => s.status === 'running');
      const pendingTasks = maestroTasks.filter((t) => needsYou(t) && byPane.get(t.to)?.workspaceId === w.id).length;
      const pendingIds = pendingPanes(maestroTasks), st = running.map((s) => paneState(s, workingIds, pendingIds));
      const n = (k) => st.filter((x) => x === k).length;
      const failed = mine.filter(failedExit).length + n('failed');
      // Provider que "lidera" o workspace (logo da sidebar): o do maestro; sem maestro, o do primeiro terminal executando, senão o do primeiro ativo.
      const lead = running.find((s) => s.role === 'maestro') ?? running[st.indexOf('working')] ?? running[0];
      return {
        id: w.id, name: names.get(w.id), original: String(w.name ?? '').trim() || base(w.path), renamed: !!String(w.displayName ?? '').trim(), path: w.path, active: w.id === activeId, total: mine.length, running: running.length,
        working: n('working'), waiting: n('waiting'), done: n('done'), exited: mine.length - running.length, failed, pendingTasks, finished: finished.has(w.id), agent: lead ? providerOf(lead) : null, attention: failed > 0 || n('waiting') > 0,
      };
    });
}

/**
 * "!" da sidebar. Aparece (1) quando algum terminal do workspace falhou, ou (2) quando a equipe TERMINOU tudo (nenhum agente trabalhando nem aguardando) e o usuário ainda não viu:
 * `finished` = término não visto (store: some ao ativar o workspace ou interagir com o squad). Enquanto a equipe trabalha ou espera por você, não há "!" de término.
 */
export const wsAlert = (tone, finished = false) => tone === 'err' || (finished === true && (tone === 'done' || tone === 'idle'));

/**
 * Quantos terminais vivos, em QUALQUER workspace, estão executando agora: a mesma regra da sidebar (`paneState`: estado real do agente pelos hooks; sem hooks, a leitura pela saída).
 * Alimenta o "!" da aba forge-app. Usar só `workingIds` (saída que cresce) fazia o "!" sumir com o agente rodando em silêncio ou logo depois de o usuário mexer na interface.
 */
export function workingCount(sessions = [], workingIds = new Set(), maestroTasks = []) {
  const pending = pendingPanes(maestroTasks);
  return (Array.isArray(sessions) ? sessions : []).filter((s) => s && s.status === 'running' && paneState(s, workingIds, pending) === 'working').length;
}

/** Estado do ÍCONE do workspace (agregado dos terminais, só a partir de `environments()`). Prioridade: err (falha) > wait (aguarda você) > work (executando) > done (tudo concluído) > idle. */
export const wsTone = (e) => (e?.failed > 0 ? 'err' : e?.waiting > 0 ? 'wait' : e?.working > 0 ? 'work' : e?.done > 0 ? 'done' : 'idle');

/**
 * Estado de UM terminal, a mesma regra para o cabeçalho do pane, a sidebar e as abas:
 *   failed (processo saiu com erro, ou o agente reportou falha) > waiting (agente pede permissão, ou há tarefa do maestro esperando você) > working (executando) > done (terminou a vez) > idle.
 * Fonte de verdade = `session.agent.state`, o estado REAL que o servidor lê dos hooks do Claude Code. Sem ele (hooks indisponíveis, terminal retomado de uma versão antiga) cai na leitura pela saída:
 * `workingIds` (activity.js). Terminal aberto sem atividade é `idle`, nunca "executando". `exited` = processo encerrado com sucesso.
 */
export function paneState(session, workingIds = new Set(), pendingIds = new Set()) {
  if (session.status !== 'running') return failedExit(session) ? 'failed' : 'exited';
  const a = session.agent?.state;
  if (a === 'error') return 'failed';
  if (a === 'waiting') return 'waiting';
  if (a === 'running') return 'working';
  if (pendingIds.has(session.id)) return 'waiting';
  if (a === 'completed') return 'done';
  if (a === 'idle') return 'idle';
  return workingIds.has(session.id) ? 'working' : 'idle';
}

// Providers (CLIs) conhecidos. Sessões antigas não carregam o campo `provider` e valem como Claude Code. A disponibilidade real (CLI instalada no PATH) vem do servidor em GET /api/terminals (`providers`).
export const PROVIDERS = [
  { id: 'claude', label: 'Claude Code CLI', available: true },
  { id: 'codex', label: 'Codex CLI', available: true },
];
/** Texto do provider nos seletores: "(não instalado)" sem a CLI; "(não conectado)" quando a CLI está instalada mas a sonda de login (`auth`) diz que não há conta. Login desconhecido não alerta. */
export const providerOptionLabel = (p) => `${p.label}${!p.available ? ' (não instalado)' : p.auth?.known && p.auth.loggedIn === false ? (p.id === 'codex' ? ' (não conectado: rode "codex login")' : ' (não conectado)') : ''}`;
/** IAs que conversam com o Maestro (capabilities.mcp do servidor; ausente = sim, servidor antigo): só elas entram em times, missões e no Maestro. As demais abrem só terminal livre. */
export const coordinating = (providers) => (Array.isArray(providers) ? providers : []).filter((p) => p && p.capabilities?.mcp !== false);
export const providerOf =(s) => (typeof s?.provider === 'string' && s.provider ? s.provider : 'claude');

/**
 * Painel por provider, só das sessões reais registradas (todos os ambientes). Encerrado nunca conta como ativo: `active` = processos rodando.
 * @returns {{id:string,label:string,available:boolean,total:number,active:number,working:number,idle:number,failed:number,exited:number}[]}
 */
export function providerSummary(sessions = [], workingIds = new Set(), live = null) {
  const known = new Set(PROVIDERS.map((p) => p.id));
  // `live` = providers como o servidor informa (GET /api/terminals): disponibilidade e login reais; sem ele vale o padrão estático (todos disponíveis).
  // Do servidor vêm também as capacidades, o comando de instalação e o aviso de permissões; e as IAs que ele conhece além das fixas (Gemini, OpenCode, Cursor…), depois delas.
  const extra = (l) => ({ ...(l.auth ? { auth: l.auth } : {}), ...(l.capabilities && typeof l.capabilities === 'object' ? { capabilities: l.capabilities } : {}), ...(typeof l.install === 'string' ? { install: l.install } : {}), ...(typeof l.note === 'string' ? { note: l.note } : {}) });
  const rows = PROVIDERS.map((p) => { const l = Array.isArray(live) ? live.find((x) => x && x.id === p.id) : null; return { ...p, ...(l ? { available: l.available !== false, ...extra(l) } : Array.isArray(live) ? { available: false } : {}) }; });
  for (const l of Array.isArray(live) ? live : []) if (l && typeof l.id === 'string' && l.id && !known.has(l.id)) { known.add(l.id); rows.push({ id: l.id, label: typeof l.label === 'string' && l.label ? l.label : l.id, available: l.available !== false, ...extra(l) }); }
  for (const s of sessions) if (!known.has(providerOf(s))) { known.add(providerOf(s)); rows.push({ id: providerOf(s), label: providerOf(s), available: true }); }
  return rows.map((r) => {
    const mine = sessions.filter((s) => providerOf(s) === r.id), st = mine.map((s) => paneState(s, workingIds));
    const n = (k) => st.filter((x) => x === k).length;
    return { ...r, total: mine.length, active: n('working') + n('idle') + n('waiting') + n('done'), working: n('working'), idle: n('idle') + n('done'), failed: n('failed'), exited: n('exited') };
  });
}

/** Tarefas do maestro que esperam decisão, por pane de destino (`to`). Só `status === 'pending'` conta; some quando a tarefa é aprovada, recusada ou expira. Não interpreta a saída do terminal. */
export function pendingByPane(tasks = []) {
  const m = new Map();
  for (const t of Array.isArray(tasks) ? tasks : []) if (needsYou(t) && typeof t.to === 'string') m.set(t.to, [...(m.get(t.to) ?? []), t]);
  return m;
}

/** Nome do pane sem repetir o papel: o título já costuma começar pelo papel ("Construtor S1.1"). */
export function paneName(session, role) {
  const label = String(session?.roleLabel || role?.label || '').trim(), title = String(session?.title ?? '').trim();
  if (!label) return { role: '', name: title };
  return !title || title.toLowerCase().includes(label.toLowerCase()) ? { role: '', name: title || label } : { role: label, name: title };
}

/** Formato da grade: colunas, linhas e se o último pane ocupa a linha inteira (contagem ímpar em 2 colunas). */
export function gridShape(n) {
  const count = Math.max(0, Math.trunc(Number(n) || 0));
  if (count <= 1) return { cols: 1, rows: 1, spanLast: false };
  const cols = count <= 4 ? 2 : count <= 9 ? 3 : 4;
  return { cols, rows: Math.ceil(count / cols), spanLast: cols === 2 && count % 2 === 1 };
}

/** Modos de organização da grade. `auto` adapta ao número de terminais; `cols` e `rows` dividem tudo em uma só direção; `focus` dá um terminal grande e os outros numa tira. */
export const LAYOUT_MODES = Object.freeze([
  { id: 'auto', label: 'Grade' },
  { id: 'cols', label: 'Colunas' },
  { id: 'rows', label: 'Linhas' },
  { id: 'focus', label: 'Foco' },
]);
export const layoutModeId = (m) => (LAYOUT_MODES.some((x) => x.id === m) ? m : 'auto');

/** Formato da grade para o modo escolhido. `focus` não usa trilhas arrastáveis (veja focusPlacement); com 1 terminal, todos os modos viram tela cheia. */
export function shapeFor(mode, n) {
  const count = Math.max(0, Math.trunc(Number(n) || 0));
  if (count <= 1) return gridShape(count);
  if (mode === 'cols') return { cols: Math.min(count, 12), rows: 1, spanLast: false };
  if (mode === 'rows') return { cols: 1, rows: Math.min(count, 12), spanLast: false };
  return gridShape(count);
}

/** Modo foco: o terminal em foco ocupa a coluna grande; os demais empilham na tira. Devolve a posição (linha/coluna CSS) de cada índice, ou null se não há o que focar. */
export function focusPlacement(n, focusIndex) {
  const count = Math.max(0, Math.trunc(Number(n) || 0));
  if (count < 2) return null;
  const f = Number.isInteger(focusIndex) && focusIndex >= 0 && focusIndex < count ? focusIndex : 0;
  let k = 0;
  return { rows: count - 1, cells: Array.from({ length: count }, (_, i) => (i === f ? { col: 1, row: `1 / span ${count - 1}` } : { col: 2, row: ++k })) };
}

export const MIN_TRACK = 0.18; // fração mínima de uma trilha: nenhum pane some ao arrastar
/** Trilhas iguais (frações que somam o número de trilhas). */
export const evenTracks = (n) => Array.from({ length: Math.max(1, n) }, () => 1);

/** Move o divisor entre as trilhas `i` e `i+1` por `delta` (em frações). A soma se mantém e nenhuma trilha passa de MIN_TRACK. Devolve uma cópia. */
export function dragTracks(tracks, i, delta, min = MIN_TRACK) {
  const t = [...tracks];
  if (!Number.isInteger(i) || i < 0 || i >= t.length - 1 || !Number.isFinite(delta)) return t;
  const pair = t[i] + t[i + 1];
  const a = Math.min(pair - min, Math.max(min, t[i] + delta));
  t[i] = a; t[i + 1] = pair - a;
  return t;
}

/** Posição (0 a 100, em %) do divisor após a trilha `i`. */
export function dividerAt(tracks, i) {
  const total = tracks.reduce((s, x) => s + x, 0);
  return (tracks.slice(0, i + 1).reduce((s, x) => s + x, 0) / total) * 100;
}

/** ID curto do terminal, como aparece no cabeçalho: "term_5e03a16f" -> "5e03". */
export const shortId = (id) => String(id ?? '').replace(/^term_/, '').slice(0, 4);
/** Este terminal é o Maestro? Pela função (piloto de um time) ou porque já distribuiu tarefa ou pediu para abrir terminais (terminal livre agindo como maestro). */
export function leads(session, maestro) {
  const by = (l) => Array.isArray(l) && l.some((x) => x?.from === session?.id);
  return session?.role === 'maestro' || by(maestro?.tasks) || by(maestro?.openings);
}
