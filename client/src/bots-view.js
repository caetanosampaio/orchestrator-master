// Automações (bots), fase 1: lógica pura da interface (docs/automacoes-spec.md, "Contrato da fase 1").
// Lista, busca, ordem, formulário (validação e corpo das chamadas), sugestões, menu do bot. Nada de rede nem de React: testado em server/test/bots-view.test.mjs.
import { CAST } from './cast.mjs';

export const LIMITS = Object.freeze({ name: 60, title: 120, description: 2000, instructions: 8000, bots: 100 });

/** Grade de cores do boneco (2 linhas de 9, como na referência). `color` do bot é sempre #rrggbb. */
export const BOT_COLORS = Object.freeze([
  '#ec4899', '#ef4444', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
  '#4f46e5', '#6366f1', '#8b5cf6', '#d946ef', '#fb7185', '#be123c', '#92400e', '#d4b483', '#9ca3af',
]);
export const HEX = /^#[0-9a-f]{6}$/i;
const isCast = (id) => CAST.some((c) => c.ai === id);

/** Sugestões prontas da tela de criar: nome + "em que ajudar" + boneco e cor sugeridos. */
export const SUGGESTIONS = Object.freeze([
  { id: 'email', name: 'Assistente de e-mail', description: 'Rascunha respostas e não deixa nenhum retorno passar.', cast: 'opencode', color: '#ec4899' },
  { id: 'research', name: 'Pesquisador', description: 'Pesquisa um tema na web, compara fontes e entrega um resumo com os links.', cast: 'antigravity', color: '#3b82f6' },
  { id: 'consult', name: 'Consultor', description: 'Analisa uma situação do meu negócio e propõe opções com prós, contras e próximos passos.', cast: 'copilot', color: '#eab308' },
  { id: 'dispatch', name: 'Disparador de mensagens', description: 'Prepara e envia mensagens para uma lista de contatos, uma por vez, e registra as respostas.', cast: 'codex', color: '#22c55e' },
  { id: 'organizer', name: 'Organizador pessoal', description: 'Transforma notas, pendências e tarefas em um plano simples.', cast: 'claude', color: '#f59e0b' },
  { id: 'tutor', name: 'Tutor de estudos', description: 'Explica temas difíceis e cria planos de estudo.', cast: 'gemini', color: '#6366f1' },
]);

const str = (v) => (typeof v === 'string' ? v : '');
const pickRand = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/** Formulário novo: boneco e cor sorteados (`rand` injetável nos testes), cérebro no provider padrão, modelo e esforço no padrão. */
export function newDraft({ provider = 'claude', rand = Math.random } = {}) {
  return { name: '', title: '', description: '', instructions: '', cast: pickRand(CAST, rand).ai, color: pickRand(BOT_COLORS, rand), provider: str(provider) || 'claude', model: '', effort: '' };
}
/** Formulário preenchido a partir de um bot (edição). */
export function draftFromBot(bot) {
  const b = bot ?? {};
  return {
    name: str(b.name), title: str(b.title), description: str(b.description), instructions: str(b.instructions),
    cast: isCast(b.avatar?.cast) ? b.avatar.cast : CAST[0].ai, color: HEX.test(str(b.avatar?.color)) ? b.avatar.color.toLowerCase() : BOT_COLORS[0],
    provider: str(b.brain?.provider) || 'claude', model: str(b.brain?.model), effort: str(b.brain?.effort),
  };
}
/** Aplica uma sugestão: nome, descrição, boneco e cor; o cérebro escolhido fica como está. */
export function applySuggestion(draft, s) {
  if (!s) return draft;
  return { ...draft, name: s.name, description: s.description, cast: isCast(s.cast) ? s.cast : draft.cast, color: HEX.test(s.color) ? s.color : draft.color };
}

/**
 * Valida o formulário. Devolve { ok, errors: { campo: 'texto' } } com a mensagem do primeiro problema de cada campo.
 * Na criação a descrição ("em que ajudar") é obrigatória; na edição só o tamanho conta.
 */
export function validateDraft(d, { create = false } = {}) {
  const errors = {}, name = str(d?.name).trim(), desc = str(d?.description).trim();
  if (!name) errors.name = 'Dê um nome ao agente.';
  else if (name.length > LIMITS.name) errors.name = `O nome tem no máximo ${LIMITS.name} letras.`;
  if (create && !desc) errors.description = 'Conte em que este agente deve ajudar.';
  else if (str(d?.description).length > LIMITS.description) errors.description = `A descrição tem no máximo ${LIMITS.description} letras.`;
  if (str(d?.title).trim().length > LIMITS.title) errors.title = `O título tem no máximo ${LIMITS.title} letras.`;
  if (str(d?.instructions).length > LIMITS.instructions) errors.instructions = `As instruções têm no máximo ${LIMITS.instructions} letras.`;
  if (!isCast(d?.cast)) errors.cast = 'Escolha um boneco.';
  if (!HEX.test(str(d?.color))) errors.color = 'Escolha uma cor.';
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Corpo do POST /api/bots. Modelo e esforço vazios = padrão (omitidos). */
export function createBody(d) {
  const brain = { provider: d.provider || 'claude' };
  if (d.model) brain.model = d.model;
  if (d.effort) brain.effort = d.effort;
  const body = { name: d.name.trim(), description: str(d.description).trim(), avatar: { cast: d.cast, color: d.color.toLowerCase() }, brain };
  if (str(d.title).trim()) body.title = d.title.trim();
  if (str(d.instructions).trim()) body.instructions = d.instructions.trim();
  return body;
}

/** Corpo do PATCH: só o que mudou em relação ao bot salvo (null = nada a salvar). Campos do contrato; avatar e brain vão inteiros. */
export function patchBody(bot, d) {
  const cur = draftFromBot(bot), out = {};
  for (const k of ['name', 'title', 'description', 'instructions']) { const v = k === 'name' || k === 'title' ? str(d[k]).trim() : str(d[k]); if (v !== cur[k]) out[k] = v; }
  if (d.cast !== cur.cast || str(d.color).toLowerCase() !== cur.color) out.avatar = { cast: d.cast, color: d.color.toLowerCase() };
  if (d.provider !== cur.provider || d.model !== cur.model || d.effort !== cur.effort) out.brain = { provider: d.provider || 'claude', model: d.model || null, effort: d.effort || null };
  return Object.keys(out).length ? out : null;
}
export const isDirty = (bot, d) => patchBody(bot, d) !== null;

/** Fixados primeiro, depois o mais recente (updatedAt). A API já ordena; a interface repete para refletir a mudança na hora. */
export function sortBots(bots) {
  const t = (b) => Date.parse(b?.updatedAt) || 0;
  return [...(Array.isArray(bots) ? bots : [])].sort((a, b) => (b.pinned === true) - (a.pinned === true) || t(b) - t(a));
}
const fold = (s) => str(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Busca por nome, título, descrição ou última mensagem (sem acento, sem maiúsculas). */
export function filterBots(bots, query) {
  const q = fold(query).trim(); if (!q) return bots;
  return bots.filter((b) => [b.name, b.title, b.description, b.lastMessage?.text].some((x) => fold(x).includes(q)));
}

/** Data curta da linha: hoje = hora; senão "23 de nov."; ano diferente = com o ano. */
export function shortDate(iso, now = Date.now()) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const d = new Date(t), n = new Date(now);
  if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', d.getFullYear() === n.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
const oneLine = (s, max = 90) => { const t = str(s).replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

/** Linhas da lista: busca + ordem, com o texto de apoio (última mensagem, senão o título ou o começo da descrição) e a data. */
export function botRows(bots, { query = '', now = Date.now() } = {}) {
  return filterBots(sortBots(bots), query).map((b) => ({
    id: b.id, name: b.name, cast: b.avatar?.cast, color: b.avatar?.color,
    preview: b.lastMessage?.text ? oneLine(b.lastMessage.text) : oneLine(b.title || b.description) || 'Sem mensagens ainda',
    date: shortDate(b.lastMessage?.at ?? b.updatedAt, now), pinned: b.pinned === true, unread: b.unread === true, muted: b.muted === true, hidden: b.hidden === true,
  }));
}

/** Itens do menu do bot, na ordem da spec. `kind`: 'danger' pede confirmação. `patch` = corpo do PATCH quando é uma troca simples. */
export function menuItems(bot) {
  const b = bot ?? {};
  return [
    { id: 'pin', label: b.pinned ? 'Desafixar' : 'Fixar', icon: 'pin', patch: { pinned: !b.pinned } },
    { id: 'unread', label: b.unread ? 'Marcar como lido' : 'Marcar como não lido', icon: 'dot', patch: { unread: !b.unread } },
    { id: 'mute', label: b.muted ? 'Reativar notificações' : 'Silenciar', icon: 'bell', patch: { muted: !b.muted } },
    { id: 'edit', label: 'Editar', icon: 'pencil' },
    { id: 'duplicate', label: 'Duplicar', icon: 'copy' },
    { id: 'hide', label: b.hidden ? 'Exibir na lista' : 'Ocultar', icon: 'eye', patch: { hidden: !b.hidden } },
    { id: 'delete', label: 'Excluir', icon: 'trash', kind: 'danger' },
  ];
}

/** Texto da confirmação de exclusão. */
export const deleteWarning = (bot) => `Excluir “${str(bot?.name)}” apaga o agente e a pasta dele (arquivos e memórias). Isto não pode ser desfeito.`;

/** Modelo/esforço vazios = "padrão" nas listas do servidor; converte o par do seletor (`{model}` ou `{effort}`) no formulário. */
export const withBrainPick = (d, pick) => ({ ...d, ...(Object.hasOwn(pick ?? {}, 'model') ? { model: str(pick.model) } : {}), ...(Object.hasOwn(pick ?? {}, 'effort') ? { effort: str(pick.effort) } : {}) });
/** Trocar de IA zera modelo e esforço (as listas são de cada IA). */
export const withProvider = (d, provider) => (provider === d.provider ? d : { ...d, provider, model: '', effort: '' });

/** Filtra a lista de modelos pela busca (sem acento nem maiúsculas), pelo nome legível (`labelOf`) ou pelo id. */
export function filterModels(models, query, labelOf = (m) => m.label ?? m.id) {
  const list = Array.isArray(models) ? models : [], q = fold(query).trim();
  return q ? list.filter((m) => fold(labelOf(m)).includes(q) || fold(m.id).includes(q)) : list;
}
/** Altura de um campo de texto que cresce com o conteúdo, entre `min` e `max` (px). `scroll` = a altura do conteúdo. */
export const growHeight = (scroll, min = 72, max = 240) => Math.round(Math.max(min, Math.min(Number(scroll) || 0, max)));

/* ---------------- Fase 1b, parte B: permissões, pastas, rotinas e uso ---------------- */
export const MAX_FOLDERS = 5, MAX_ROUTINES = 20;
export const WEEKDAYS = Object.freeze([{ n: 0, short: 'Dom', long: 'domingo' }, { n: 1, short: 'Seg', long: 'segunda' }, { n: 2, short: 'Ter', long: 'terça' }, { n: 3, short: 'Qua', long: 'quarta' }, { n: 4, short: 'Qui', long: 'quinta' }, { n: 5, short: 'Sex', long: 'sexta' }, { n: 6, short: 'Sáb', long: 'sábado' }]);
export const SCHEDULE_KINDS = Object.freeze([{ id: 'interval', label: 'A cada N horas' }, { id: 'daily', label: 'Diária' }, { id: 'weekly', label: 'Semanal' }, { id: 'monthly', label: 'Mensal' }, { id: 'cron', label: 'Cron (avançado)' }]);
export const CRON_EXAMPLES = Object.freeze([{ expr: '*/15 * * * *', text: 'a cada 15 minutos' }, { expr: '0 9 * * 1-5', text: 'dias úteis às 09:00' }, { expr: '30 18 1 * *', text: 'dia 1 de cada mês às 18:30' }]);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Corpo do PATCH de permissão: "acesso completo" leva o aceite explícito; voltar para "pergunta antes" não pede nada. */
export const permissionPatch = (mode) => (mode === 'full' ? { permission: 'full', acknowledgeFull: true } : { permission: 'ask' });
export const permissionLabel = (p) => (p === 'full' ? 'Acesso completo' : 'Pergunta antes');

/** Horário em linguagem comum: "A cada 6 horas", "Diariamente às 18:05", "Dias úteis às 09:00", "Todo dia 5 às 08:00", cron cru. */
export function describeSchedule(s) {
  if (!s || typeof s !== 'object') return '';
  if (s.kind === 'interval') return s.everyHours === 1 ? 'A cada hora' : `A cada ${s.everyHours} horas`;
  if (s.kind === 'daily') return `Diariamente às ${s.time}`;
  if (s.kind === 'weekly') {
    const days = [...new Set(Array.isArray(s.days) ? s.days : [])].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).sort((a, b) => a - b), key = days.join(',');
    if (key === '0,1,2,3,4,5,6') return `Diariamente às ${s.time}`;
    if (key === '1,2,3,4,5') return `Dias úteis às ${s.time}`;
    if (key === '0,6') return `Fins de semana às ${s.time}`;
    const names = days.map((n) => WEEKDAYS[n].short);
    return `${names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0] ?? 'Sem dias'} às ${s.time}`;
  }
  if (s.kind === 'monthly') return s.dayOfMonth === 'last' ? `Último dia do mês às ${s.time}` : `Todo dia ${s.dayOfMonth} às ${s.time}`;
  if (s.kind === 'cron') return `Cron: ${s.expr}`;
  return '';
}
/** Próxima execução: "Desligada", "Hoje às 18:05", "Amanhã às 09:00" ou "12 de dez. às 08:00". */
export function nextRunLabel(routine, now = Date.now()) {
  if (!routine?.enabled) return 'Desligada';
  const t = Date.parse(routine.nextRunAt); if (!Number.isFinite(t)) return 'Sem próxima execução';
  const d = new Date(t), n = new Date(now), hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(n)) / 86400000);
  if (diff === 0) return `Hoje às ${hm}`; if (diff === 1) return `Amanhã às ${hm}`;
  return `${d.toLocaleDateString('pt-BR', d.getFullYear() === n.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })} às ${hm}`;
}
/** Ligadas primeiro, por próxima execução; depois as desligadas por título. */
export function sortRoutines(list) {
  const t = (r) => (Number.isFinite(Date.parse(r.nextRunAt)) ? Date.parse(r.nextRunAt) : Infinity);
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => (b.enabled === true) - (a.enabled === true) || t(a) - t(b) || String(a.title).localeCompare(String(b.title), 'pt-BR'));
}

/** Rascunho de rotina (formulário do diálogo). `days` como lista de números; `dayOfMonth` como texto ('1'–'28' ou 'last'). */
export const emptyRoutineDraft = () => ({ title: '', prompt: '', enabled: true, kind: 'daily', everyHours: '6', time: '09:00', days: [1, 2, 3, 4, 5], dayOfMonth: '1', expr: '0 9 * * 1-5' });
export function draftFromRoutine(r) {
  const s = r?.schedule ?? {}, d = { ...emptyRoutineDraft(), title: str(r?.title), prompt: str(r?.prompt), enabled: r?.enabled !== false, kind: SCHEDULE_KINDS.some((k) => k.id === s.kind) ? s.kind : 'daily' };
  if (s.kind === 'interval') d.everyHours = String(s.everyHours ?? '');
  if (s.time) d.time = s.time;
  if (s.kind === 'weekly') d.days = [...(Array.isArray(s.days) ? s.days : [])];
  if (s.kind === 'monthly') d.dayOfMonth = String(s.dayOfMonth ?? '1');
  if (s.kind === 'cron') d.expr = str(s.expr);
  return d;
}
export const toggleDay = (days, n) => (days.includes(n) ? days.filter((x) => x !== n) : [...days, n].sort((a, b) => a - b));
/** Valida o rascunho (o servidor valida de novo; aqui só o que dá para saber sem ele). */
export function validateRoutineDraft(d) {
  const errors = {}, title = str(d?.title).trim(), prompt = str(d?.prompt).trim();
  if (!title) errors.title = 'Dê um título à rotina.'; else if (title.length > 80) errors.title = 'O título tem no máximo 80 letras.';
  if (!prompt) errors.prompt = 'Diga o que o agente deve fazer.'; else if (prompt.length > 4000) errors.prompt = 'O texto tem no máximo 4000 letras.';
  const k = d?.kind;
  if (k === 'interval') { const n = Number(d.everyHours); if (!Number.isInteger(n) || n < 1 || n > 168) errors.everyHours = 'Use um número inteiro de 1 a 168 horas.'; }
  if (k === 'daily' || k === 'weekly' || k === 'monthly') if (!TIME.test(str(d.time))) errors.time = 'Use o horário no formato 09:00.';
  if (k === 'weekly' && !(Array.isArray(d.days) && d.days.length)) errors.days = 'Marque ao menos um dia.';
  if (k === 'monthly' && d.dayOfMonth !== 'last') { const n = Number(d.dayOfMonth); if (!Number.isInteger(n) || n < 1 || n > 28) errors.dayOfMonth = 'Use um dia de 1 a 28 ou “último dia”.'; }
  if (k === 'cron' && str(d.expr).trim().split(/\s+/).filter(Boolean).length !== 5) errors.expr = 'Use 5 campos: minuto hora dia-do-mês mês dia-da-semana.';
  if (!SCHEDULE_KINDS.some((x) => x.id === k)) errors.kind = 'Escolha o tipo de horário.';
  return { ok: Object.keys(errors).length === 0, errors };
}
export function scheduleOf(d) {
  if (d.kind === 'interval') return { kind: 'interval', everyHours: Number(d.everyHours) };
  if (d.kind === 'daily') return { kind: 'daily', time: d.time };
  if (d.kind === 'weekly') return { kind: 'weekly', days: [...d.days].sort((a, b) => a - b), time: d.time };
  if (d.kind === 'monthly') return { kind: 'monthly', dayOfMonth: d.dayOfMonth === 'last' ? 'last' : Number(d.dayOfMonth), time: d.time };
  return { kind: 'cron', expr: str(d.expr).trim().split(/\s+/).join(' ') };
}
/** Corpo do POST/PATCH da rotina. */
export const routineBody = (d) => ({ title: d.title.trim(), prompt: d.prompt.trim(), enabled: d.enabled !== false, schedule: scheduleOf(d) });

/** Pastas: nome e caminho dos workspaces vinculados (id que sumiu do cadastro aparece como "removido"). */
export function folderRows(folders, workspaces) {
  const by = new Map((Array.isArray(workspaces) ? workspaces : []).map((w) => [w.id, w]));
  return (Array.isArray(folders) ? folders : []).map((f) => { const w = by.get(f.workspaceId); return { workspaceId: f.workspaceId, name: w?.name || 'Workspace removido', path: w?.path ?? '', missing: !w }; });
}
export function availableWorkspaces(folders, workspaces) {
  const used = new Set((Array.isArray(folders) ? folders : []).map((f) => f.workspaceId));
  return (Array.isArray(workspaces) ? workspaces : []).filter((w) => w?.id && !used.has(w.id));
}
export const canAddFolder = (folders) => (Array.isArray(folders) ? folders.length : 0) < MAX_FOLDERS;
export const foldersBody = (folders) => ({ folders: folders.map((f) => ({ workspaceId: f.workspaceId })) });

/** Tokens em formato curto: 842, 12,4 mil, 1,2 mi. */
export function formatTokens(n) {
  const v = Math.max(0, Math.round(Number(n) || 0)), f = (x) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  if (v < 1000) return String(v);
  if (v < 999_950) return `${f(v / 1000)} mil`;
  return `${f(v / 1_000_000)} mi`;
}
/** Linhas do uso por IA, modelo e esforço: as que mais gastaram primeiro (entrada + saída). */
export function usageRows(usage) {
  const list = Array.isArray(usage?.byModel) ? usage.byModel : [];
  return list.map((r) => ({ provider: str(r.provider), model: str(r.model), effort: str(r.effort), input: r.inputTokens || 0, output: r.outputTokens || 0, total: (r.inputTokens || 0) + (r.outputTokens || 0), runs: r.runs || 0 })).sort((a, b) => b.total - a.total);
}
export const usageEmpty = (usage) => !usage || ((usage.inputTokens || 0) + (usage.outputTokens || 0) === 0 && !(usage.runs > 0));

/* ---------------- Fase 1b, parte C: movimento e UX ---------------- */
/** FLIP: quanto cada item da lista andou na vertical entre duas medidas ({ id: top }). Só os que mudaram (> 0,5 px) e existem nas duas. */
export function flipDeltas(prev, next) {
  const out = [];
  for (const [id, top] of Object.entries(next ?? {})) {
    if (!prev || !Object.hasOwn(prev, id)) continue;
    const dy = Math.round((prev[id] - top) * 10) / 10;
    if (Math.abs(dy) > 0.5) out.push({ id, dy });
  }
  return out;
}
/** Ids que entraram na lista (para a animação de entrada); a primeira carga (prev vazio) não anima. */
export const enteredIds = (prevIds, nextIds) => (prevIds && prevIds.length ? nextIds.filter((id) => !prevIds.includes(id)) : []);
/** Trocar de bot (ou criar um novo) com alteração não salva pergunta antes: 'go' = pode ir, 'ask' = mostrar a pergunta. */
export const navigationGuard = (dirty, currentId, nextId) => (dirty && currentId !== nextId ? 'ask' : 'go');
/** Posição (coluna, linha) da opção `index` numa grade de `cols` colunas: o anel de seleção desliza até lá. */
export const ringCell = (index, cols) => { const i = Math.max(0, Number(index) || 0), c = Math.max(1, Number(cols) || 1); return { col: i % c, row: Math.floor(i / c) }; };
/** Resumos do cabeçalho das seções do painel. */
export const foldersSummary = (folders) => { const n = Array.isArray(folders) ? folders.length : 0; return n ? `${n} ${n === 1 ? 'pasta' : 'pastas'}` : 'Só a do agente'; };
export function routinesSummary(routines, now = Date.now()) {
  const l = Array.isArray(routines) ? routines : [], n = l.length; if (!n) return null;
  const on = sortRoutines(l).filter((r) => r.enabled === true && Number.isFinite(Date.parse(r.nextRunAt)));
  const head = `${n} ${n === 1 ? 'rotina' : 'rotinas'}`;
  if (!on.length) return `${head}, ${n === 1 ? 'desligada' : 'todas desligadas'}`;
  const next = nextRunLabel(on[0], now);
  return `${head}, a próxima ${next.charAt(0).toLowerCase()}${next.slice(1)}`;
}
/** Texto do botão Salvar: 'Salvando…', 'Salvo ✓' (logo depois de salvar) ou 'Salvar'. */
export const saveLabel = ({ busy = false, justSaved = false } = {}) => (busy ? 'Salvando…' : justSaved ? 'Salvo ✓' : 'Salvar');
/** A barra Salvar/Descartar aparece com mudança (ou por um instante, mostrando "Salvo ✓"). */
export const showSaveBar = ({ dirty = false, busy = false, justSaved = false } = {}) => dirty || busy || justSaved;

/* ---------------- Painel v2: linhas agrupadas e subtelas ---------------- */
/** Subtelas do painel, na ordem dos grupos (Cérebro abre o seletor; o resto abre uma subtela com Voltar). */
export const PANEL_GROUPS = Object.freeze([
  { id: 'brain', title: 'Cérebro', rows: [] },
  { id: 'knows', title: 'Sabe', rows: ['instructions'] },
  { id: 'does', title: 'Faz', rows: ['routines', 'usage'] },
  { id: 'rules', title: 'Regras', rows: ['permissions', 'folders'] },
]);
export const SCREENS = Object.freeze({
  instructions: { title: 'Instruções', text: 'Regras, tom de voz e o que o agente nunca deve fazer.' },
  routines: { title: 'Rotinas', text: 'Tarefas que o agente faz sozinho, em horários fixos.' },
  usage: { title: 'Uso', text: 'Quanto este agente já gastou, por IA e modelo.' },
  permissions: { title: 'Permissões', text: 'O que o agente pode fazer sem pedir a sua aprovação.' },
  folders: { title: 'Pastas', text: 'Projetos em que o agente pode ler e alterar arquivos.' },
});
/** Valor curto da linha "Instruções": o começo do texto, numa linha. */
export function instructionsSummary(text, max = 26) {
  const t = str(text).replace(/\s+/g, ' ').trim();
  return !t ? 'Nenhuma' : t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}
export const usageSummary = (usage) => (usageEmpty(usage) ? 'Ainda sem uso' : `${formatTokens((usage.inputTokens || 0) + (usage.outputTokens || 0))} tokens`);
/** Filtra os workspaces da busca "adicionar pasta" (nome ou caminho, sem acento). */
export function filterWorkspaces(list, query) {
  const l = Array.isArray(list) ? list : [], q = fold(query).trim();
  return q ? l.filter((w) => fold(w.name).includes(q) || fold(w.path).includes(q)) : l;
}
/** Barra por linha do uso: parte (0–1) do que mais gastou. */
export function usageBars(rows) {
  const max = Math.max(0, ...rows.map((r) => r.total));
  return rows.map((r) => ({ ...r, share: max > 0 ? r.total / max : 0 }));
}
/** Posição do popover do cérebro: dentro da janela SEMPRE. Estreito (≤ 520 px) vira folha inferior; senão abaixo do botão (ou acima se faltar espaço). */
export function popoverPlacement({ rect, vw, vh, maxW = 500, margin = 8 }) {
  if (vw <= 520) return { sheet: true, left: margin, width: Math.max(0, vw - margin * 2), bottom: margin, maxHeight: Math.max(220, Math.round(vh * 0.72)) };
  const width = Math.min(maxW, vw - margin * 2), below = vh - rect.bottom - 12, above = rect.top - 12, up = below < 320 && above > below;
  const left = Math.max(margin, Math.min(rect.right - width, vw - width - margin));
  const maxHeight = Math.max(220, Math.min(up ? above : below, 460));
  return { sheet: false, left, width, maxHeight, ...(up ? { bottom: Math.round(vh - rect.top + 6) } : { top: Math.round(rect.bottom + 6) }), up };
}

/** Valor curto da linha "Rotinas": "2 configuradas" ou "Nenhuma". */
export const routinesRowValue = (routines) => { const n = Array.isArray(routines) ? routines.length : 0; return n ? `${n} ${n === 1 ? 'configurada' : 'configuradas'}` : 'Nenhuma'; };
