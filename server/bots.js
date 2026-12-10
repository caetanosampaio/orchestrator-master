// Automações (bots), fases 1 e 1b: cadastro de bots (docs/automacoes-spec.md). Sem execução: o registro em db.bots (com permissão, pastas, rotinas e uso)
// e a pasta <dataDir>/bots/<id>/ de cada bot. Entrada da API validada de forma ESTRITA; leitura do banco tolerante. Falha ao gravar desfaz tudo (saveOrThrow + rollback).
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { now } from './store.js';
import { isProvider, validateChoice, DEFAULT_PROVIDER } from './providers/index.js';
import { readUi } from './ui-settings.js';
import { nextRun, validateSchedule, readSchedule } from './bot-schedule.js';

export const MAX_BOTS = 100, MAX_NAME = 60, MAX_TITLE = 120, MAX_DESCRIPTION = 2000, MAX_INSTRUCTIONS = 8000;
export const MAX_FOLDERS = 5, MAX_ROUTINES = 20, MAX_ROUTINE_TITLE = 80, MAX_ROUTINE_PROMPT = 4000;
// Ids dos bonecos de client/src/cast.mjs (CAST). Repetidos aqui porque o servidor empacotado não leva client/src; bots.test.mjs confere que batem.
export const CAST_IDS = Object.freeze(['claude', 'codex', 'gemini', 'cursor', 'copilot', 'antigravity', 'grok', 'kimi', 'kiro', 'opencode']);
export const CAST_COLORS = Object.freeze(['#f27031', '#09cf6e', '#8753ff', '#ee3f44', '#ffba12', '#246bf8', '#2a2a2e', '#09c0da', '#87cb29', '#f778ad']);
export const ID_RE = /^bot_[0-9a-f]{8}$/;
export const ROUTINE_ID_RE = /^rt_[0-9a-f]{8}$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const POST_KEYS = ['name', 'title', 'description', 'instructions', 'avatar', 'brain'];
const PATCH_KEYS = [...POST_KEYS, 'pinned', 'hidden', 'muted', 'unread', 'permission', 'folders', 'acknowledgeFull'];
const FLAGS = ['pinned', 'hidden', 'muted', 'unread'];
const AVATAR_KEYS = ['cast', 'color'], BRAIN_KEYS = ['provider', 'model', 'effort'];
const ROUTINE_KEYS = ['title', 'prompt', 'schedule', 'enabled'];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const hex8 = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
const short = (k) => String(k).slice(0, 40);
/** Uma linha: sem caracteres de controle nem quebras; espaços repetidos colapsados. */
const oneLine = (s) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/ {2,}/g, ' ').trim();
/** Texto longo: mantém \n e \t, tira os demais controles; \r\n vira \n. */
const multiLine = (s) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\p{Cf}]/gu, '').trim();

export class BotError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const invalid = (msg) => ({ error: msg });

function text(b, key, max, { line = false, required = false } = {}) {
  const v = b[key];
  if (v === undefined) return required ? invalid(`${key} é obrigatório.`) : { skip: true };
  if (v === null && !required) return { value: '' };
  if (typeof v !== 'string') return invalid(`${key} deve ser um texto.`);
  const t = line ? oneLine(v) : multiLine(v);
  if (required && !t) return invalid(`${key} deve ter de 1 a ${max} caracteres.`);
  if (t.length > max) return invalid(required ? `${key} deve ter de 1 a ${max} caracteres.` : `${key} deve ter até ${max} caracteres.`);
  return { value: t };
}

function cleanAvatar(a, cur) {
  if (!isObj(a)) return invalid('avatar deve ser um objeto { cast, color }.');
  const extra = Object.keys(a).filter((k) => !AVATAR_KEYS.includes(k));
  if (extra.length) return invalid(`avatar: propriedades não permitidas: ${extra.map(short).join(', ')}.`);
  if (a.cast !== undefined && !CAST_IDS.includes(a.cast)) return invalid(`avatar.cast deve ser um destes bonecos: ${CAST_IDS.join(', ')}.`);
  if (a.color !== undefined && (typeof a.color !== 'string' || !COLOR_RE.test(a.color))) return invalid('avatar.color deve ser uma cor #rrggbb.');
  return { value: { cast: a.cast ?? cur?.cast ?? pick(CAST_IDS), color: (a.color ?? cur?.color ?? pick(CAST_COLORS)).toLowerCase() } };
}

/** Cérebro: provider de uma lista fechada; model/effort das opções desse provider (null = padrão). Trocar de provider sem informar model/effort zera os dois. */
function cleanBrain(b, cur, fallbackProvider) {
  if (!isObj(b)) return invalid('brain deve ser um objeto { provider, model, effort }.');
  const extra = Object.keys(b).filter((k) => !BRAIN_KEYS.includes(k));
  if (extra.length) return invalid(`brain: propriedades não permitidas: ${extra.map(short).join(', ')}.`);
  if (b.provider !== undefined && !isProvider(b.provider)) return invalid('brain.provider não é uma IA conhecida.');
  const provider = b.provider ?? cur?.provider ?? fallbackProvider();
  const same = cur && provider === cur.provider;
  const model = b.model !== undefined ? b.model : (same ? cur.model : null);
  const effort = b.effort !== undefined ? b.effort : (same ? cur.effort : null);
  for (const [k, v] of [['model', model], ['effort', effort]]) if (v !== null && typeof v !== 'string') return invalid(`brain.${k} deve ser um texto ou null.`);
  const c = validateChoice(provider, { model, effort });
  if (c.error) return invalid(`brain.${c.field} não está entre as opções de ${provider}.`);
  return { value: { provider, model: model ?? null, effort: effort ?? null, accountId: cur?.accountId ?? null, fallbacks: [] } };
}

/** Pastas: lista de até MAX_FOLDERS { workspaceId } de workspaces cadastrados, sem repetir. */
function cleanFolders(f, workspaceExists) {
  if (!Array.isArray(f) || f.length > MAX_FOLDERS) return invalid(`folders deve ser uma lista de até ${MAX_FOLDERS} pastas { workspaceId }.`);
  const out = [], seen = new Set();
  for (const [i, x] of f.entries()) {
    if (!isObj(x) || Object.keys(x).some((k) => k !== 'workspaceId') || typeof x.workspaceId !== 'string') return invalid(`folders[${i}] deve ser { workspaceId }.`);
    if (!workspaceExists(x.workspaceId)) return invalid(`folders[${i}]: o workspace ${short(x.workspaceId)} não existe.`);
    if (seen.has(x.workspaceId)) return invalid(`folders[${i}]: workspace repetido.`);
    seen.add(x.workspaceId); out.push({ workspaceId: x.workspaceId });
  }
  return { value: out };
}

/**
 * Validação ESTRITA do corpo. POST: name obrigatório; PATCH: qualquer subconjunto de PATCH_KEYS (pelo menos um). Devolve { value } (só os campos informados) ou { error }.
 * `cur` = o bot atual (PATCH), para completar avatar/brain parciais. Campos desconhecidos são recusados. permission 'full' só com acknowledgeFull: true.
 */
export function validateBotBody(b, { partial = false, cur = null, defaultProvider = () => DEFAULT_PROVIDER, workspaceExists = () => false } = {}) {
  if (!isObj(b)) return invalid('O corpo deve ser um objeto.');
  const allowed = partial ? PATCH_KEYS : POST_KEYS;
  const extra = Object.keys(b).filter((k) => !allowed.includes(k));
  if (extra.length) return invalid(`Propriedades não permitidas: ${extra.map(short).join(', ')}.`);
  const value = {};
  const fields = [['name', MAX_NAME, { line: true, required: !partial || b.name !== undefined }], ['title', MAX_TITLE, { line: true }], ['description', MAX_DESCRIPTION, {}], ['instructions', MAX_INSTRUCTIONS, {}]];
  for (const [k, max, o] of fields) {
    if (partial && b[k] === undefined) continue;
    const r = text(b, k, max, o);
    if (r.error) return r;
    if (!r.skip) value[k] = r.value;
  }
  if (b.avatar !== undefined) { const r = cleanAvatar(b.avatar, cur?.avatar); if (r.error) return r; value.avatar = r.value; }
  if (b.brain !== undefined) { const r = cleanBrain(b.brain, cur?.brain, defaultProvider); if (r.error) return r; value.brain = r.value; }
  if (partial) {
    for (const k of FLAGS) if (b[k] !== undefined) { if (typeof b[k] !== 'boolean') return invalid(`${k} deve ser verdadeiro ou falso.`); value[k] = b[k]; }
    if (b.acknowledgeFull !== undefined && typeof b.acknowledgeFull !== 'boolean') return invalid('acknowledgeFull deve ser verdadeiro ou falso.');
    if (b.permission !== undefined) {
      if (b.permission !== 'ask' && b.permission !== 'full') return invalid('permission deve ser "ask" (perguntar antes) ou "full" (acesso completo).');
      if (b.permission === 'full' && b.acknowledgeFull !== true) return invalid('Acesso completo pede confirmação explícita: envie acknowledgeFull: true junto de permission: "full".');
      value.permission = b.permission;
    }
    if (b.folders !== undefined) { const r = cleanFolders(b.folders, workspaceExists); if (r.error) return r; value.folders = r.value; }
    if (!Object.keys(value).length) return invalid(`Informe ao menos um destes campos: ${PATCH_KEYS.filter((k) => k !== 'acknowledgeFull').join(', ')}.`);
  }
  return { value };
}

/** Rotina: validação ESTRITA (POST completo, PATCH parcial). Devolve { value } ou { error }. */
export function validateRoutineBody(b, { partial = false } = {}) {
  if (!isObj(b)) return invalid('O corpo deve ser um objeto.');
  const extra = Object.keys(b).filter((k) => !ROUTINE_KEYS.includes(k));
  if (extra.length) return invalid(`Propriedades não permitidas: ${extra.map(short).join(', ')}.`);
  const value = {};
  for (const [k, max, line] of [['title', MAX_ROUTINE_TITLE, true], ['prompt', MAX_ROUTINE_PROMPT, false]]) {
    if (partial && b[k] === undefined) continue;
    const r = text(b, k, max, { line, required: true });
    if (r.error) return r;
    value[k] = r.value;
  }
  if (b.schedule !== undefined || !partial) { const r = validateSchedule(b.schedule); if (r.error) return r; value.schedule = r.value; }
  if (b.enabled !== undefined) { if (typeof b.enabled !== 'boolean') return invalid('enabled deve ser verdadeiro ou falso.'); value.enabled = b.enabled; }
  if (partial && !Object.keys(value).length) return invalid(`Informe ao menos um destes campos: ${ROUTINE_KEYS.join(', ')}.`);
  return { value };
}

/** Rotina do banco (tolerante) com o próximo horário calculado a partir de `nowMs` (null se desligada). */
export function readRoutine(r, nowMs = Date.now()) {
  if (!isObj(r) || typeof r.id !== 'string' || !ROUTINE_ID_RE.test(r.id)) return null;
  const schedule = readSchedule(r.schedule);
  if (!schedule) return null;
  const enabled = r.enabled !== false, created = typeof r.createdAt === 'string' ? r.createdAt : new Date(0).toISOString();
  const next = enabled ? nextRun(schedule, nowMs) : null;
  return {
    id: r.id, title: (typeof r.title === 'string' ? r.title.slice(0, MAX_ROUTINE_TITLE) : '') || 'Rotina', prompt: typeof r.prompt === 'string' ? r.prompt.slice(0, MAX_ROUTINE_PROMPT) : '',
    enabled, schedule, nextRunAt: next === null ? null : new Date(next).toISOString(), createdAt: created, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : created,
  };
}

const n0 = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
/** Uso (tokens de entrada + saída e execuções), tolerante; zerado enquanto o chat do bot não existe. */
export function readUsage(u) {
  const x = isObj(u) ? u : {};
  const byModel = (Array.isArray(x.byModel) ? x.byModel : []).filter((m) => isObj(m) && isProvider(m.provider)).slice(0, 50)
    .map((m) => ({ provider: m.provider, model: typeof m.model === 'string' ? m.model : null, effort: typeof m.effort === 'string' ? m.effort : null, inputTokens: n0(m.inputTokens), outputTokens: n0(m.outputTokens), runs: n0(m.runs) }));
  return { inputTokens: n0(x.inputTokens), outputTokens: n0(x.outputTokens), runs: n0(x.runs), updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : null, byModel };
}

/**
 * Leitura TOLERANTE de um registro do banco: o formato completo (rotinas com nextRunAt, uso completo), ou null se nem id válido tem.
 * `workspaceExists`, se dado, descarta pastas de workspaces que já não existem.
 */
export function readBot(r, { nowMs = Date.now(), workspaceExists = null } = {}) {
  if (!isObj(r) || typeof r.id !== 'string' || !ID_RE.test(r.id)) return null;
  const s = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const a = isObj(r.avatar) ? r.avatar : {}, br = isObj(r.brain) ? r.brain : {};
  const provider = isProvider(br.provider) ? br.provider : DEFAULT_PROVIDER;
  const choice = validateChoice(provider, { model: typeof br.model === 'string' ? br.model : null, effort: typeof br.effort === 'string' ? br.effort : null });
  const created = typeof r.createdAt === 'string' ? r.createdAt : new Date(0).toISOString();
  const seen = new Set(), routineIds = new Set();
  return {
    id: r.id, name: s(r.name, MAX_NAME) || 'Bot', title: s(r.title, MAX_TITLE), description: s(r.description, MAX_DESCRIPTION), instructions: s(r.instructions, MAX_INSTRUCTIONS),
    avatar: { cast: CAST_IDS.includes(a.cast) ? a.cast : CAST_IDS[0], color: typeof a.color === 'string' && COLOR_RE.test(a.color) ? a.color.toLowerCase() : CAST_COLORS[0] },
    brain: { provider, model: choice.error ? null : (choice.value.model ?? null), effort: choice.error ? null : (choice.value.effort ?? null), accountId: typeof br.accountId === 'string' ? br.accountId : null, fallbacks: [] },
    permission: r.permission === 'full' ? 'full' : 'ask', canTalkTo: [],
    folders: (Array.isArray(r.folders) ? r.folders : [])
      .filter((f) => isObj(f) && typeof f.workspaceId === 'string' && !seen.has(f.workspaceId) && seen.add(f.workspaceId) && (!workspaceExists || workspaceExists(f.workspaceId)))
      .slice(0, MAX_FOLDERS).map((f) => ({ workspaceId: f.workspaceId })),
    routines: (Array.isArray(r.routines) ? r.routines : []).slice(0, MAX_ROUTINES * 2).map((x) => readRoutine(x, nowMs)).filter((x) => x && !routineIds.has(x.id) && routineIds.add(x.id)).slice(0, MAX_ROUTINES),
    pinned: r.pinned === true, hidden: r.hidden === true, muted: r.muted === true, unread: r.unread === true,
    lastMessage: null, createdAt: created, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : created,
    usage: readUsage(r.usage),
  };
}

/** O que se grava: sem nextRunAt (sempre calculado na leitura). */
const stored = (bot) => ({ ...bot, routines: bot.routines.map(({ nextRunAt, ...rt }) => rt) }); // eslint-disable-line no-unused-vars
/** O que a API devolve no bot: uso resumido (o completo fica em GET /api/bots/:id/usage). */
export const viewBot = (bot) => ({ ...bot, usage: { inputTokens: bot.usage.inputTokens, outputTokens: bot.usage.outputTokens, runs: bot.usage.runs } });

/** Fixados primeiro, depois updatedAt decrescente (empate: id, para a ordem ser estável). */
export const sortBots = (list) => [...list].sort((x, y) => (y.pinned - x.pinned) || (y.updatedAt > x.updatedAt ? 1 : y.updatedAt < x.updatedAt ? -1 : 0) || (x.id < y.id ? -1 : 1));

/**
 * Gerenciador. `dataDir` = raiz dos dados (a pasta dos bots é <dataDir>/bots). `persist` = gravação confirmada (store.saveOrThrow por padrão; injetável nos testes).
 * `clock` = agora em ms (injetável nos testes). Erros saem como BotError { status, code, message }. Tudo que sai daqui já está no formato da API (viewBot).
 */
export function createBots({ db, dataDir, persist = store.saveOrThrow, defaultProvider, clock = Date.now } = {}) {
  if (!db || typeof dataDir !== 'string') throw new TypeError('createBots espera { db, dataDir }.');
  const root = path.join(dataDir, 'bots');
  const provider = defaultProvider ?? (() => { const p = readUi(db).provider; return isProvider(p) ? p : DEFAULT_PROVIDER; });
  const workspaceExists = (id) => (db.workspaces ?? []).some((w) => w?.id === id);
  const raw = () => (Array.isArray(db.bots) ? db.bots : []);
  const read = (r) => readBot(r, { nowMs: clock(), workspaceExists });
  const all = () => raw().map(read).filter(Boolean);
  const find = (id) => (typeof id === 'string' && ID_RE.test(id) ? all().find((b) => b.id === id) ?? null : null);
  const must = (id) => { const b = find(id); if (!b) throw new BotError(404, 'not_found', 'Bot não encontrado.'); return b; };
  const mustRoutine = (bot, rid) => { const rt = typeof rid === 'string' ? bot.routines.find((x) => x.id === rid) : null; if (!rt) throw new BotError(404, 'not_found', 'Rotina não encontrada.'); return rt; };

  /** Troca db.bots pela lista nova e grava; se falhar, o banco volta ao que era e lança 500. */
  function commit(next) {
    const had = Object.hasOwn(db, 'bots'), prev = db.bots;
    try { db.bots = next; persist(); } catch {
      if (had) db.bots = prev; else delete db.bots;
      throw new BotError(500, 'persistence', 'Não foi possível gravar o bot: o banco não pôde ser gravado; nada foi alterado.');
    }
  }
  /** Substitui um bot (já normalizado) e grava. */
  const replace = (bot) => { commit(raw().map((b) => (b?.id === bot.id ? stored(bot) : b))); return read(stored(bot)); };

  /** Caminho da pasta de um bot, garantido DENTRO de <dataDir>/bots (id validado + conferência do caminho resolvido). */
  function dirOf(id) {
    if (!ID_RE.test(id)) throw new BotError(400, 'invalid', 'Id de bot inválido.');
    const dir = path.resolve(root, id), rel = path.relative(path.resolve(root), dir);
    if (rel !== id || path.isAbsolute(rel)) throw new BotError(400, 'invalid', 'Pasta do bot fora de bots/.');
    return dir;
  }
  /** A pasta bots/ real tem de ser <dataDir>/bots (não um link para outro lugar). */
  function rootIsSafe() {
    try { return fs.realpathSync.native(root) === path.join(fs.realpathSync.native(dataDir), 'bots'); } catch { return false; }
  }
  function removeDir(id) {
    const dir = dirOf(id);
    if (!fs.existsSync(root)) return true; // nada a apagar
    if (!rootIsSafe()) return false; // bots/ aponta para fora: recusa
    let st; try { st = fs.lstatSync(dir); } catch { return true; } // já não existe
    if (st.isSymbolicLink()) { fs.unlinkSync(dir); return true; } // nunca segue um link para fora
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }

  function newId() {
    const taken = new Set(raw().map((b) => b?.id));
    for (;;) { const id = `bot_${hex8()}`; if (!taken.has(id) && !fs.existsSync(path.join(root, id))) return id; }
  }
  const newRoutineId = (bot) => { for (;;) { const id = `rt_${hex8()}`; if (!bot.routines.some((x) => x.id === id)) return id; } };

  /** Cria o registro e a pasta juntos: a pasta antes; se a gravação falhar, ela é removida. */
  function insert(fields) {
    if (all().length >= MAX_BOTS) throw new BotError(409, 'limit', `Limite de ${MAX_BOTS} bots atingido: exclua algum para criar outro.`);
    const id = newId(), at = now();
    const bot = read({ id, ...fields, createdAt: at, updatedAt: at });
    fs.mkdirSync(root, { recursive: true });
    if (!rootIsSafe()) throw new BotError(500, 'unsafe_dir', 'A pasta dos bots não está dentro da pasta de dados.');
    try { fs.mkdirSync(dirOf(id)); } catch { throw new BotError(500, 'dir', 'Não foi possível criar a pasta do bot; nada foi alterado.'); }
    try { commit([...raw(), stored(bot)]); } catch (e) { try { removeDir(id); } catch { /* melhor esforço */ } throw e; }
    return bot;
  }

  return {
    root,
    list: ({ hidden = false } = {}) => sortBots(all().filter((b) => hidden || !b.hidden)).map(viewBot),
    get: (id) => viewBot(must(id)),
    usage: (id) => must(id).usage,
    create(body) {
      const v = validateBotBody(body, { defaultProvider: provider, workspaceExists });
      if (v.error) throw new BotError(400, 'invalid', v.error);
      const f = v.value;
      return viewBot(insert({ title: '', description: '', instructions: '', ...f, avatar: f.avatar ?? cleanAvatar({}).value, brain: f.brain ?? cleanBrain({}, null, provider).value }));
    },
    update(id, body) {
      const cur = must(id);
      const v = validateBotBody(body, { partial: true, cur, defaultProvider: provider, workspaceExists });
      if (v.error) throw new BotError(400, 'invalid', v.error);
      return viewBot(replace({ ...cur, ...v.value, id: cur.id, createdAt: cur.createdAt, updatedAt: now() }));
    },
    remove(id) {
      must(id);
      // A pasta sai ANTES do registro: se não der para apagá-la, o agente continua na lista e o usuário tenta de novo (nada de sucesso enganoso com pasta órfã).
      let ok = false;
      try { ok = removeDir(id); } catch (e) { console.error(`[bots] pasta de ${id} não removida: ${e.code || e.message}`); }
      if (!ok) throw new BotError(500, 'cleanup', 'Não foi possível apagar a pasta do agente. Feche o que a estiver usando e tente de novo; o agente não foi excluído.');
      try { commit(raw().filter((b) => b?.id !== id)); } catch (e) { try { fs.mkdirSync(dirOf(id), { recursive: true }); } catch { /* melhor esforço */ } throw e; } // gravação falhou: o registro fica e a pasta volta
      return true;
    },
    /** Cópia: nunca herda o acesso completo; mesmas pastas; rotinas copiadas DESLIGADAS (ids novos); uso zerado. */
    duplicate(id) {
      const src = must(id);
      const name = `${src.name.slice(0, MAX_NAME - ' (cópia)'.length).trimEnd()} (cópia)`, at = now();
      const ids = new Set(), rid = () => { for (;;) { const x = `rt_${hex8()}`; if (!ids.has(x)) { ids.add(x); return x; } } };
      const routines = src.routines.map(({ nextRunAt, ...rt }) => ({ ...rt, id: rid(), enabled: false, createdAt: at, updatedAt: at })); // eslint-disable-line no-unused-vars
      return viewBot(insert({ name, title: src.title, description: src.description, instructions: src.instructions, avatar: { ...src.avatar }, brain: { ...src.brain }, permission: 'ask', folders: src.folders.map((f) => ({ ...f })), routines }));
    },
    routines: (id) => must(id).routines,
    addRoutine(id, body) {
      const bot = must(id);
      const v = validateRoutineBody(body);
      if (v.error) throw new BotError(400, 'invalid', v.error);
      if (bot.routines.length >= MAX_ROUTINES) throw new BotError(409, 'limit', `Limite de ${MAX_ROUTINES} rotinas por bot atingido: exclua alguma para criar outra.`);
      const at = now(), rtId = newRoutineId(bot);
      const saved = replace({ ...bot, routines: [...bot.routines, { id: rtId, enabled: true, ...v.value, createdAt: at, updatedAt: at }], updatedAt: at });
      return mustRoutine(saved, rtId);
    },
    updateRoutine(id, rid, body) {
      const bot = must(id), cur = mustRoutine(bot, rid);
      const v = validateRoutineBody(body, { partial: true });
      if (v.error) throw new BotError(400, 'invalid', v.error);
      const at = now();
      const saved = replace({ ...bot, routines: bot.routines.map((x) => (x.id === rid ? { ...cur, ...v.value, id: cur.id, createdAt: cur.createdAt, updatedAt: at } : x)), updatedAt: at });
      return mustRoutine(saved, rid);
    },
    removeRoutine(id, rid) {
      const bot = must(id);
      mustRoutine(bot, rid);
      replace({ ...bot, routines: bot.routines.filter((x) => x.id !== rid), updatedAt: now() });
      return true;
    },
  };
}

/** Rotas /api/bots (as guardas de Host, Origin e token já ficam em /api, no index.js). */
export function setupBots(app, { bots }) {
  const route = (fn, status = 200) => (req, res) => {
    try { res.status(status).json(fn(req)); } catch (e) {
      if (e instanceof BotError) return res.status(e.status).json({ error: e.message, code: e.code });
      console.error('[bots]', e);
      res.status(500).json({ error: 'Erro interno ao tratar o bot.', code: 'internal' });
    }
  };
  app.get('/api/bots', route((req) => ({ bots: bots.list({ hidden: req.query.hidden === '1' }) })));
  app.post('/api/bots', route((req) => ({ bot: bots.create(req.body) }), 201));
  app.get('/api/bots/:id', route((req) => ({ bot: bots.get(req.params.id) })));
  app.patch('/api/bots/:id', route((req) => ({ bot: bots.update(req.params.id, req.body) })));
  app.delete('/api/bots/:id', route((req) => ({ deleted: bots.remove(req.params.id) })));
  app.post('/api/bots/:id/duplicate', route((req) => ({ bot: bots.duplicate(req.params.id) }), 201));
  app.get('/api/bots/:id/usage', route((req) => ({ usage: bots.usage(req.params.id) })));
  app.get('/api/bots/:id/routines', route((req) => ({ routines: bots.routines(req.params.id) })));
  app.post('/api/bots/:id/routines', route((req) => ({ routine: bots.addRoutine(req.params.id, req.body) }), 201));
  app.patch('/api/bots/:id/routines/:rid', route((req) => ({ routine: bots.updateRoutine(req.params.id, req.params.rid, req.body) })));
  app.delete('/api/bots/:id/routines/:rid', route((req) => ({ deleted: bots.removeRoutine(req.params.id, req.params.rid) })));
}
