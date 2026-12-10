// Automações (bots), fase 1: cadastro de bots (docs/automacoes-spec.md, "Contrato da fase 1"). Sem execução: só o registro em db.bots e a pasta
// <dataDir>/bots/<id>/ de cada bot. Entrada da API validada de forma ESTRITA; leitura do banco tolerante. Falha ao gravar desfaz tudo (saveOrThrow + rollback).
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { now } from './store.js';
import { isProvider, validateChoice, DEFAULT_PROVIDER } from './providers/index.js';
import { readUi } from './ui-settings.js';

export const MAX_BOTS = 100, MAX_NAME = 60, MAX_TITLE = 120, MAX_DESCRIPTION = 2000, MAX_INSTRUCTIONS = 8000;
// Ids dos bonecos de client/src/cast.mjs (CAST). Repetidos aqui porque o servidor empacotado não leva client/src; bots.test.mjs confere que batem.
export const CAST_IDS = Object.freeze(['claude', 'codex', 'gemini', 'cursor', 'copilot', 'antigravity', 'grok', 'kimi', 'kiro', 'opencode']);
export const CAST_COLORS = Object.freeze(['#f27031', '#09cf6e', '#8753ff', '#ee3f44', '#ffba12', '#246bf8', '#2a2a2e', '#09c0da', '#87cb29', '#f778ad']);
export const ID_RE = /^bot_[0-9a-f]{8}$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const POST_KEYS = ['name', 'title', 'description', 'instructions', 'avatar', 'brain'];
const PATCH_KEYS = [...POST_KEYS, 'pinned', 'hidden', 'muted', 'unread'];
const FLAGS = ['pinned', 'hidden', 'muted', 'unread'];
const AVATAR_KEYS = ['cast', 'color'], BRAIN_KEYS = ['provider', 'model', 'effort'];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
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

/**
 * Validação ESTRITA do corpo. POST: name obrigatório; PATCH: qualquer subconjunto de PATCH_KEYS (pelo menos um). Devolve { value } (só os campos informados) ou { error }.
 * `cur` = o bot atual (PATCH), para completar avatar/brain parciais. Campos desconhecidos são recusados.
 */
export function validateBotBody(b, { partial = false, cur = null, defaultProvider = () => DEFAULT_PROVIDER } = {}) {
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
    if (!Object.keys(value).length) return invalid(`Informe ao menos um destes campos: ${PATCH_KEYS.join(', ')}.`);
  }
  return { value };
}

/** Leitura TOLERANTE de um registro do banco: sempre devolve o formato do contrato (ou null se nem id válido tem). */
export function readBot(r) {
  if (!isObj(r) || typeof r.id !== 'string' || !ID_RE.test(r.id)) return null;
  const s = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const a = isObj(r.avatar) ? r.avatar : {}, br = isObj(r.brain) ? r.brain : {};
  const provider = isProvider(br.provider) ? br.provider : DEFAULT_PROVIDER;
  const choice = validateChoice(provider, { model: typeof br.model === 'string' ? br.model : null, effort: typeof br.effort === 'string' ? br.effort : null });
  const created = typeof r.createdAt === 'string' ? r.createdAt : new Date(0).toISOString();
  return {
    id: r.id, name: s(r.name, MAX_NAME) || 'Bot', title: s(r.title, MAX_TITLE), description: s(r.description, MAX_DESCRIPTION), instructions: s(r.instructions, MAX_INSTRUCTIONS),
    avatar: { cast: CAST_IDS.includes(a.cast) ? a.cast : CAST_IDS[0], color: typeof a.color === 'string' && COLOR_RE.test(a.color) ? a.color.toLowerCase() : CAST_COLORS[0] },
    brain: { provider, model: choice.error ? null : (choice.value.model ?? null), effort: choice.error ? null : (choice.value.effort ?? null), accountId: typeof br.accountId === 'string' ? br.accountId : null, fallbacks: [] },
    permission: 'ask', canTalkTo: [], routines: [],
    pinned: r.pinned === true, hidden: r.hidden === true, muted: r.muted === true, unread: r.unread === true,
    lastMessage: null, createdAt: created, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : created,
  };
}

/** Fixados primeiro, depois updatedAt decrescente (empate: id, para a ordem ser estável). */
export const sortBots = (list) => [...list].sort((x, y) => (y.pinned - x.pinned) || (y.updatedAt > x.updatedAt ? 1 : y.updatedAt < x.updatedAt ? -1 : 0) || (x.id < y.id ? -1 : 1));

/**
 * Gerenciador. `dataDir` = raiz dos dados (a pasta dos bots é <dataDir>/bots). `persist` = gravação confirmada (store.saveOrThrow por padrão; injetável nos testes).
 * Erros saem como BotError { status, code, message }.
 */
export function createBots({ db, dataDir, persist = store.saveOrThrow, defaultProvider } = {}) {
  if (!db || typeof dataDir !== 'string') throw new TypeError('createBots espera { db, dataDir }.');
  const root = path.join(dataDir, 'bots');
  const provider = defaultProvider ?? (() => { const p = readUi(db).provider; return isProvider(p) ? p : DEFAULT_PROVIDER; });
  const raw = () => (Array.isArray(db.bots) ? db.bots : []);
  const all = () => raw().map(readBot).filter(Boolean);
  const find = (id) => (typeof id === 'string' && ID_RE.test(id) ? all().find((b) => b.id === id) ?? null : null);
  const must = (id) => { const b = find(id); if (!b) throw new BotError(404, 'not_found', 'Bot não encontrado.'); return b; };

  /** Troca db.bots pela lista nova e grava; se falhar, o banco volta ao que era e lança 500. */
  function commit(next) {
    const had = Object.hasOwn(db, 'bots'), prev = db.bots;
    try { db.bots = next; persist(); } catch {
      if (had) db.bots = prev; else delete db.bots;
      throw new BotError(500, 'persistence', 'Não foi possível gravar o bot: o banco não pôde ser gravado; nada foi alterado.');
    }
  }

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
    for (;;) { const id = `bot_${Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0')}`; if (!taken.has(id) && !fs.existsSync(path.join(root, id))) return id; }
  }

  /** Cria o registro e a pasta juntos: a pasta antes; se a gravação falhar, ela é removida. */
  function insert(fields) {
    if (all().length >= MAX_BOTS) throw new BotError(409, 'limit', `Limite de ${MAX_BOTS} bots atingido: exclua algum para criar outro.`);
    const id = newId(), at = now();
    const bot = readBot({ id, ...fields, createdAt: at, updatedAt: at });
    fs.mkdirSync(root, { recursive: true });
    if (!rootIsSafe()) throw new BotError(500, 'unsafe_dir', 'A pasta dos bots não está dentro da pasta de dados.');
    try { fs.mkdirSync(dirOf(id)); } catch { throw new BotError(500, 'dir', 'Não foi possível criar a pasta do bot; nada foi alterado.'); }
    try { commit([...raw(), bot]); } catch (e) { try { removeDir(id); } catch { /* melhor esforço */ } throw e; }
    return bot;
  }

  return {
    root,
    list: ({ hidden = false } = {}) => sortBots(all().filter((b) => hidden || !b.hidden)),
    get: (id) => must(id),
    create(body) {
      const v = validateBotBody(body, { defaultProvider: provider });
      if (v.error) throw new BotError(400, 'invalid', v.error);
      const f = v.value;
      return insert({ title: '', description: '', instructions: '', ...f, avatar: f.avatar ?? cleanAvatar({}).value, brain: f.brain ?? cleanBrain({}, null, provider).value });
    },
    update(id, body) {
      const cur = must(id);
      const v = validateBotBody(body, { partial: true, cur, defaultProvider: provider });
      if (v.error) throw new BotError(400, 'invalid', v.error);
      const bot = readBot({ ...cur, ...v.value, id: cur.id, createdAt: cur.createdAt, updatedAt: now() });
      commit(raw().map((b) => (b?.id === id ? bot : b)));
      return bot;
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
    duplicate(id) {
      const src = must(id);
      const name = `${src.name.slice(0, MAX_NAME - ' (cópia)'.length).trimEnd()} (cópia)`;
      return insert({ name, title: src.title, description: src.description, instructions: src.instructions, avatar: { ...src.avatar }, brain: { ...src.brain } });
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
}
