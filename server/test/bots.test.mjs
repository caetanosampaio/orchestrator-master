// Automações (bots), fase 1 (server/bots.js): contrato das rotas /api/bots, limites, PATCH estrito, ordem, duplicar, rollback de gravação e pasta só dentro de bots/.
// Express próprio com a guarda real de /api; banco TEMPORÁRIO (ORCH_DATA_DIR); a 4317 e data/ nunca são tocadas.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-bots-'));
const dataDir = path.join(root, 'data');
process.env.ORCH_DATA_DIR = dataDir;
assert.ok(fs.realpathSync.native(path.dirname(dataDir)).startsWith(fs.realpathSync.native(os.tmpdir())));
const DB_FILE = path.join(dataDir, 'db.json');

const { default: express } = await import('express');
const store = await import('../store.js');
const B = await import('../bots.js');
const { apiGuard } = await import('../origin-guard.js');
const { CAST } = await import('../../client/src/cast.mjs');

let db, server, base, bots;
const disk = () => JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
const call = async (url, method = 'GET', body) => {
  const r = await fetch(`${base}${url}`, { method, headers: { 'content-type': 'application/json', origin: base }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, j: await r.json() };
};
const mk = async (body) => { const r = await call('/api/bots', 'POST', body); assert.equal(r.status, 201, JSON.stringify(r.j)); return r.j.bot; };
const dirOf = (id) => path.join(dataDir, 'bots', id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failSaves = async (fn) => { const tmp = `${DB_FILE}.tmp`; fs.rmSync(tmp, { force: true }); fs.mkdirSync(tmp); try { return await fn(); } finally { fs.rmSync(tmp, { recursive: true, force: true }); } }; // EISDIR: erro real de gravação
const reset = () => { for (const b of [...(db.bots ?? [])]) bots.remove(b.id); };

before(async () => {
  db = store.load();
  const app = express(); app.use('/api', apiGuard); app.use(express.json());
  bots = B.createBots({ db, dataDir: store.dataDir });
  B.setupBots(app, { bots });
  server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); server.closeAllConnections?.(); await sleep(300); fs.rmSync(root, { recursive: true, force: true }); });

test('bonecos e cores do servidor batem com client/src/cast.mjs', () => {
  assert.deepEqual([...B.CAST_IDS], CAST.map((c) => c.ai));
  assert.deepEqual([...B.CAST_COLORS], CAST.map((c) => c.color));
});

test('banco novo tem db.bots = [] e GET devolve lista vazia', async () => {
  assert.deepEqual(disk().bots, []);
  assert.deepEqual((await call('/api/bots')).j, { bots: [] });
});

test('criar: formato do contrato, pasta criada, persistido no disco', async () => {
  const bot = await mk({ name: '  Pesquisador  ', description: 'Pesquisa\nna web', title: 'Ajudante', avatar: { cast: 'codex', color: '#ABCDEF' }, brain: { provider: 'claude' } });
  assert.match(bot.id, /^bot_[0-9a-f]{8}$/);
  assert.deepEqual(Object.keys(bot).sort(), ['avatar', 'brain', 'canTalkTo', 'createdAt', 'description', 'folders', 'hidden', 'id', 'instructions', 'lastMessage', 'muted', 'name', 'permission', 'pinned', 'routines', 'title', 'unread', 'updatedAt', 'usage'].sort());
  assert.equal(bot.name, 'Pesquisador'); assert.equal(bot.description, 'Pesquisa\nna web'); assert.equal(bot.instructions, '');
  assert.deepEqual(bot.avatar, { cast: 'codex', color: '#abcdef' });
  assert.deepEqual(bot.brain, { provider: 'claude', model: null, effort: null, accountId: null, fallbacks: [] });
  assert.equal(bot.permission, 'ask'); assert.deepEqual([bot.canTalkTo, bot.routines], [[], []]);
  assert.deepEqual(bot.folders, []); assert.deepEqual(bot.usage, { inputTokens: 0, outputTokens: 0, runs: 0 });
  assert.deepEqual([bot.pinned, bot.hidden, bot.muted, bot.unread, bot.lastMessage], [false, false, false, false, null]);
  assert.ok(fs.statSync(dirOf(bot.id)).isDirectory());
  assert.equal(disk().bots.find((b) => b.id === bot.id).name, 'Pesquisador');
  assert.deepEqual((await call(`/api/bots/${bot.id}`)).j, { bot });
  reset();
});

test('criar sem avatar/brain: boneco e cor sorteados; provider padrão das preferências, senão claude', async () => {
  const a = await mk({ name: 'Sorteado' });
  assert.ok(B.CAST_IDS.includes(a.avatar.cast)); assert.match(a.avatar.color, /^#[0-9a-f]{6}$/);
  assert.equal(a.brain.provider, 'claude');
  db.settings.ui = { ...(db.settings.ui ?? {}), provider: 'codex' };
  assert.equal((await mk({ name: 'Pref' })).brain.provider, 'codex');
  db.settings.ui.provider = 'inexistente';
  assert.equal((await mk({ name: 'Volta' })).brain.provider, 'claude');
  delete db.settings.ui;
  reset();
});

test('validação do POST: 400 invalid com a mensagem do campo', async () => {
  const cases = [
    [{}, /name/], [{ name: '   ' }, /name/], [{ name: 'x'.repeat(61) }, /name.*60/], [{ name: 7 }, /name/],
    [{ name: 'ok', description: 'd'.repeat(2001) }, /description.*2000/], [{ name: 'ok', instructions: 'i'.repeat(8001) }, /instructions.*8000/], [{ name: 'ok', title: 't'.repeat(121) }, /title.*120/],
    [{ name: 'ok', avatar: { cast: 'nada' } }, /avatar.cast/], [{ name: 'ok', avatar: { color: 'red' } }, /avatar.color/], [{ name: 'ok', avatar: { cast: 'claude', x: 1 } }, /avatar/],
    [{ name: 'ok', brain: { provider: 'nada' } }, /brain.provider/], [{ name: 'ok', brain: { provider: 'claude', model: 'modelo-falso' } }, /brain.model/], [{ name: 'ok', brain: { effort: 'turbo' } }, /brain.effort/],
    [{ name: 'ok', pinned: true }, /não permitidas: pinned/], [{ name: 'ok', permission: 'full' }, /não permitidas/], [[1], /objeto/],
  ];
  for (const [body, re] of cases) {
    const r = await call('/api/bots', 'POST', body);
    assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(r.j.code, 'invalid'); assert.match(r.j.error, re, JSON.stringify(body));
  }
  assert.equal((await mk({ name: 'x'.repeat(60), description: 'd'.repeat(2000), instructions: 'i'.repeat(8000), title: 't'.repeat(120) })).name.length, 60, 'limites exatos passam');
  assert.equal(disk().bots.length, 1);
  reset();
});

test('limite de 100 bots: 409 limit no 101º', async () => {
  for (let i = 0; i < B.MAX_BOTS; i++) bots.create({ name: `Bot ${i}` });
  const r = await call('/api/bots', 'POST', { name: 'Demais' });
  assert.equal(r.status, 409); assert.equal(r.j.code, 'limit');
  assert.equal(disk().bots.length, 100);
  reset();
  assert.equal(disk().bots.length, 0);
});

test('PATCH: subconjunto aplicado; campos desconhecidos e imutáveis recusados; brain parcial; 404', async () => {
  const bot = await mk({ name: 'Edita', avatar: { cast: 'claude', color: '#111111' }, brain: { provider: 'claude' } });
  await sleep(5);
  const r = await call(`/api/bots/${bot.id}`, 'PATCH', { name: 'Editado', title: null, avatar: { color: '#222222' }, pinned: true, muted: true });
  assert.equal(r.status, 200);
  assert.equal(r.j.bot.name, 'Editado'); assert.equal(r.j.bot.title, ''); assert.deepEqual(r.j.bot.avatar, { cast: 'claude', color: '#222222' });
  assert.equal(r.j.bot.pinned, true); assert.equal(r.j.bot.muted, true);
  assert.equal(r.j.bot.createdAt, bot.createdAt); assert.ok(r.j.bot.updatedAt > bot.updatedAt);
  for (const body of [{ routines: [{}] }, { canTalkTo: ['bot_00000000'] }, { id: 'bot_11111111' }, { createdAt: 'x' }, { updatedAt: 'x' }, { lastMessage: null }, { foo: 1 }]) {
    const x = await call(`/api/bots/${bot.id}`, 'PATCH', body);
    assert.equal(x.status, 400, JSON.stringify(body)); assert.equal(x.j.code, 'invalid'); assert.match(x.j.error, /não permitidas/);
  }
  for (const body of [{}, { pinned: 'sim' }, { name: '' }, { name: null }, { brain: { provider: 'nada' } }]) assert.equal((await call(`/api/bots/${bot.id}`, 'PATCH', body)).status, 400, JSON.stringify(body));
  const now = (await call(`/api/bots/${bot.id}`)).j.bot;
  assert.equal(now.permission, 'ask'); assert.equal(now.name, 'Editado');
  // trocar de provider sem model/effort zera os dois
  const sw = await call(`/api/bots/${bot.id}`, 'PATCH', { brain: { provider: 'codex' } });
  assert.equal(sw.status, 200); assert.deepEqual(sw.j.bot.brain, { provider: 'codex', model: null, effort: null, accountId: null, fallbacks: [] });
  for (const [m, u] of [['GET', undefined], ['PATCH', { name: 'x' }], ['DELETE', undefined]]) {
    for (const id of ['bot_ffffffff', 'nada', 'bot_XYZ']) { const x = await call(`/api/bots/${id}`, m, u); assert.equal(x.status, 404, `${m} ${id}`); assert.equal(x.j.code, 'not_found'); }
  }
  assert.equal((await call('/api/bots/bot_ffffffff/duplicate', 'POST')).status, 404);
  reset();
});

test('ordem: fixados primeiro, depois updatedAt decrescente; ocultos só com ?hidden=1', async () => {
  const a = await mk({ name: 'A' }); await sleep(5);
  const b = await mk({ name: 'B' }); await sleep(5);
  const c = await mk({ name: 'C' }); await sleep(5);
  assert.deepEqual((await call('/api/bots')).j.bots.map((x) => x.name), ['C', 'B', 'A']);
  await call(`/api/bots/${a.id}`, 'PATCH', { pinned: true }); await sleep(5);
  await call(`/api/bots/${b.id}`, 'PATCH', { description: 'mexido' });
  assert.deepEqual((await call('/api/bots')).j.bots.map((x) => x.name), ['A', 'B', 'C']);
  await call(`/api/bots/${c.id}`, 'PATCH', { hidden: true });
  assert.deepEqual((await call('/api/bots')).j.bots.map((x) => x.name), ['A', 'B']);
  assert.deepEqual((await call('/api/bots?hidden=1')).j.bots.map((x) => x.name), ['A', 'C', 'B']);
  reset();
});

test('duplicar: "X (cópia)", mesmo avatar e cérebro, sem fixar, pasta nova', async () => {
  const src = await mk({ name: 'Original', description: 'papel', instructions: 'faça', avatar: { cast: 'kimi', color: '#123456' }, brain: { provider: 'codex' } });
  await call(`/api/bots/${src.id}`, 'PATCH', { pinned: true, unread: true });
  const r = await call(`/api/bots/${src.id}/duplicate`, 'POST');
  assert.equal(r.status, 201);
  const d = r.j.bot;
  assert.notEqual(d.id, src.id); assert.equal(d.name, 'Original (cópia)');
  assert.deepEqual(d.avatar, src.avatar); assert.deepEqual(d.brain, src.brain);
  assert.equal(d.description, 'papel'); assert.equal(d.instructions, 'faça');
  assert.deepEqual([d.pinned, d.unread, d.hidden, d.lastMessage], [false, false, false, null]);
  assert.ok(fs.statSync(dirOf(d.id)).isDirectory());
  const long = await mk({ name: 'n'.repeat(60) });
  const dl = (await call(`/api/bots/${long.id}/duplicate`, 'POST')).j.bot;
  assert.ok(dl.name.length <= 60 && dl.name.endsWith(' (cópia)'));
  reset();
});

test('rollback: falha de gravação no criar, editar, duplicar e excluir deixa tudo como estava', async () => {
  const bot = await mk({ name: 'Firme' });
  const before = JSON.stringify(db.bots), dirsBefore = fs.readdirSync(path.join(dataDir, 'bots')).sort();
  await failSaves(async () => {
    for (const [url, method, body] of [['/api/bots', 'POST', { name: 'Falha' }], [`/api/bots/${bot.id}`, 'PATCH', { name: 'Falha' }], [`/api/bots/${bot.id}/duplicate`, 'POST'], [`/api/bots/${bot.id}`, 'DELETE']]) {
      const r = await call(url, method, body);
      assert.equal(r.status, 500, `${method} ${url}`); assert.equal(r.j.code, 'persistence'); assert.match(r.j.error, /nada foi alterado/);
      assert.equal(JSON.stringify(db.bots), before, `${method} ${url}: memória intacta`);
      assert.deepEqual(fs.readdirSync(path.join(dataDir, 'bots')).sort(), dirsBefore, `${method} ${url}: nenhuma pasta criada nem removida`);
    }
  });
  // banco antigo sem db.bots: a falha devolve o banco sem o campo
  const saved = db.bots; delete db.bots;
  const m = B.createBots({ db, dataDir, persist: () => { throw new Error('disco cheio'); } });
  assert.throws(() => m.create({ name: 'X' }), (e) => e.status === 500 && e.code === 'persistence');
  assert.equal(Object.hasOwn(db, 'bots'), false);
  db.bots = saved;
  reset();
});

test('excluir: remove o registro e a pasta (com conteúdo), nunca fora de bots/', async () => {
  const bot = await mk({ name: 'Some' });
  fs.mkdirSync(path.join(dirOf(bot.id), 'sub'), { recursive: true }); fs.writeFileSync(path.join(dirOf(bot.id), 'sub', 'a.txt'), 'x');
  // pasta fora de bots/ que não pode ser tocada, inclusive por link
  const outside = path.join(root, 'fora'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'importante.txt'), 'não apagar');
  const linked = await mk({ name: 'Link' });
  fs.rmSync(dirOf(linked.id), { recursive: true });
  let linkMade = true; try { fs.symlinkSync(outside, dirOf(linked.id), 'junction'); } catch { linkMade = false; }
  const r = await call(`/api/bots/${bot.id}`, 'DELETE');
  assert.equal(r.status, 200); assert.deepEqual(r.j, { deleted: true });
  assert.equal(fs.existsSync(dirOf(bot.id)), false);
  assert.equal(disk().bots.some((b) => b.id === bot.id), false);
  assert.equal((await call(`/api/bots/${bot.id}`)).status, 404);
  assert.equal((await call(`/api/bots/${linked.id}`, 'DELETE')).status, 200);
  if (linkMade) assert.equal(fs.existsSync(dirOf(linked.id)), false, 'o link sai');
  assert.equal(fs.readFileSync(path.join(outside, 'importante.txt'), 'utf8'), 'não apagar', 'o alvo do link fica intacto');
  // id malformado (travessia) nunca chega ao disco
  assert.equal((await call(`/api/bots/${encodeURIComponent('../fora')}`, 'DELETE')).status, 404);
  assert.ok(fs.existsSync(outside));
  // a pasta bots/ apontando para fora (link): nada é criado nem apagado lá
  fs.rmSync(path.join(dataDir, 'bots'), { recursive: true });
  let rootLinked = true; try { fs.symlinkSync(outside, path.join(dataDir, 'bots'), 'junction'); } catch { rootLinked = false; }
  if (rootLinked) {
    const x = await call('/api/bots', 'POST', { name: 'Fora' });
    assert.equal(x.status, 500); assert.equal(x.j.code, 'unsafe_dir');
    assert.deepEqual(fs.readdirSync(outside), ['importante.txt']);
    fs.unlinkSync(path.join(dataDir, 'bots'));
  }
  reset();
});

test('leitura tolerante: registro torto no banco não derruba a lista', async () => {
  db.bots.push(null, { id: 'ruim' }, { id: 'bot_0000abcd', name: 5, avatar: { cast: 'x', color: 'y' }, brain: { provider: 'nada', model: 'm' }, pinned: 'sim', permission: 'tudo', folders: [{ workspaceId: 'sumiu' }, 3], routines: [1, { id: 'rt_00000001', schedule: { kind: 'nada' } }], usage: { inputTokens: -1, runs: 'x' } });
  const r = await call('/api/bots');
  assert.equal(r.status, 200); assert.equal(r.j.bots.length, 1);
  const b = r.j.bots[0];
  assert.equal(b.name, 'Bot'); assert.equal(b.permission, 'ask'); assert.deepEqual(b.routines, []); assert.equal(b.pinned, false);
  assert.deepEqual(b.folders, []); assert.deepEqual(b.usage, { inputTokens: 0, outputTokens: 0, runs: 0 });
  assert.ok(B.CAST_IDS.includes(b.avatar.cast)); assert.equal(b.brain.provider, 'claude'); assert.equal(b.brain.model, null);
  db.bots = [];
  store.saveOrThrow();
});

test('token de sessão: leitura e escrita de /api/bots exigem o token quando ele existe (descrição e instruções são sensíveis)', async () => {
  const { createTokenGuard } = await import('../session-token.js');
  const tok = 'a'.repeat(40), g = createTokenGuard(tok);
  const run = (method, p, headers = {}) => { let out = 'next'; g({ method, path: p, get: (h) => headers[h.toLowerCase()] }, { status: (c) => ({ json: () => { out = c; } }) }, () => { out = 'next'; }); return out; };
  for (const p of ['/bots', '/bots/', '/bots/bot_0123abcd', '/bots/bot_0123abcd/duplicate', '/bots/bot_0123abcd/routines', '/bots/bot_0123abcd/routines/rt_0123abcd', '/bots/bot_0123abcd/usage']) { assert.equal(run('GET', p), 403, `GET ${p} sem token`); assert.equal(run('GET', p, { 'x-orch-token': tok }), 'next', `GET ${p} com token`); }
  assert.equal(run('POST', '/bots'), 403); assert.equal(run('DELETE', '/bots/bot_0123abcd'), 403);
  for (const [m, p] of [['POST', '/bots/bot_0123abcd/routines'], ['PATCH', '/bots/bot_0123abcd/routines/rt_0123abcd'], ['DELETE', '/bots/bot_0123abcd/routines/rt_0123abcd'], ['PATCH', '/bots/bot_0123abcd']]) { assert.equal(run(m, p), 403, `${m} ${p} sem token`); assert.equal(run(m, p, { 'x-orch-token': tok }), 'next'); }
});

test('excluir: se a pasta não puder ser apagada, o agente NÃO é excluído (nada de sucesso com pasta órfã) e dá para tentar de novo', async () => {
  const bot = await mk({ name: 'Preso' });
  const outside = path.join(root, 'fora2'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'importante.txt'), 'não apagar');
  const real = path.join(dataDir, 'bots'), parked = path.join(root, 'bots-guardada');
  fs.renameSync(real, parked);
  let linked = true; try { fs.symlinkSync(outside, real, 'junction'); } catch { linked = false; }
  if (linked) {
    const r = await call(`/api/bots/${bot.id}`, 'DELETE');
    assert.equal(r.status, 500); assert.equal(r.j.code, 'cleanup'); assert.match(r.j.error, /não foi excluído/);
    assert.equal(disk().bots.some((b) => b.id === bot.id), true, 'o registro continua');
    assert.equal(fs.readFileSync(path.join(outside, 'importante.txt'), 'utf8'), 'não apagar');
    fs.unlinkSync(real);
  }
  fs.renameSync(parked, real);
  assert.equal((await call(`/api/bots/${bot.id}`, 'DELETE')).status, 200, 'com a pasta de volta, exclui');
  reset();
});

// ---------- Fase 1b: permissão, pastas, rotinas e uso ----------
const ensureWs = (...ids) => { for (const id of ids) if (!db.workspaces.some((w) => w.id === id)) db.workspaces.push({ id, name: id, path: path.join(root, id) }); };
const DAILY = { kind: 'daily', time: '08:30' };

test('permission: full só com acknowledgeFull; voltar para ask não pede nada', async () => {
  const bot = await mk({ name: 'Perm' });
  for (const body of [{ permission: 'full' }, { permission: 'full', acknowledgeFull: false }, { permission: 'tudo' }, { acknowledgeFull: 'sim' }, { acknowledgeFull: true }]) {
    const r = await call(`/api/bots/${bot.id}`, 'PATCH', body);
    assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(r.j.code, 'invalid');
  }
  assert.match((await call(`/api/bots/${bot.id}`, 'PATCH', { permission: 'full' })).j.error, /acknowledgeFull/);
  const full = await call(`/api/bots/${bot.id}`, 'PATCH', { permission: 'full', acknowledgeFull: true });
  assert.equal(full.status, 200); assert.equal(full.j.bot.permission, 'full');
  assert.equal(disk().bots.find((b) => b.id === bot.id).permission, 'full');
  assert.equal(Object.hasOwn(disk().bots.find((b) => b.id === bot.id), 'acknowledgeFull'), false, 'a confirmação não é gravada');
  const back = await call(`/api/bots/${bot.id}`, 'PATCH', { permission: 'ask' });
  assert.equal(back.status, 200); assert.equal(back.j.bot.permission, 'ask');
  assert.equal((await call('/api/bots', 'POST', { name: 'x', permission: 'full' })).status, 400, 'POST não aceita permission');
  reset();
});

test('folders: só workspaces existentes, no máximo 5, sem repetir; workspace removido some da leitura', async () => {
  ensureWs('wsA', 'wsB', 'wsC', 'wsD', 'wsE', 'wsF');
  const bot = await mk({ name: 'Pastas' });
  const ok = await call(`/api/bots/${bot.id}`, 'PATCH', { folders: [{ workspaceId: 'wsA' }, { workspaceId: 'wsB' }] });
  assert.equal(ok.status, 200); assert.deepEqual(ok.j.bot.folders, [{ workspaceId: 'wsA' }, { workspaceId: 'wsB' }]);
  const cases = [
    [[{ workspaceId: 'naoexiste' }], /não existe/], [[{ workspaceId: 'wsA' }, { workspaceId: 'wsA' }], /repetido/],
    [['wsA', 'wsB', 'wsC', 'wsD', 'wsE', 'wsF'].map((workspaceId) => ({ workspaceId })), /até 5/], [[{ workspaceId: 'wsA', path: 'C:/' }], /workspaceId/], [{ workspaceId: 'wsA' }, /lista/], [['wsA'], /workspaceId/],
  ];
  for (const [folders, re] of cases) { const r = await call(`/api/bots/${bot.id}`, 'PATCH', { folders }); assert.equal(r.status, 400, JSON.stringify(folders)); assert.match(r.j.error, re); }
  assert.equal((await call(`/api/bots/${bot.id}`, 'PATCH', { folders: ['wsA', 'wsB', 'wsC', 'wsD', 'wsE'].map((workspaceId) => ({ workspaceId })) })).status, 200, '5 passa');
  assert.deepEqual((await call(`/api/bots/${bot.id}`, 'PATCH', { folders: [] })).j.bot.folders, []);
  await call(`/api/bots/${bot.id}`, 'PATCH', { folders: [{ workspaceId: 'wsF' }, { workspaceId: 'wsA' }] });
  db.workspaces = db.workspaces.filter((w) => w.id !== 'wsF');
  assert.deepEqual((await call(`/api/bots/${bot.id}`)).j.bot.folders, [{ workspaceId: 'wsA' }]);
  reset();
});

test('rotinas: CRUD, nextRunAt calculado, desligada sem nextRunAt, validação e 404', async () => {
  const bot = await mk({ name: 'Rotineiro' });
  assert.deepEqual((await call(`/api/bots/${bot.id}/routines`)).j, { routines: [] });
  const c = await call(`/api/bots/${bot.id}/routines`, 'POST', { title: ' Resumo ', prompt: 'Resuma\nos e-mails', schedule: DAILY });
  assert.equal(c.status, 201);
  const rt = c.j.routine;
  assert.match(rt.id, /^rt_[0-9a-f]{8}$/);
  assert.deepEqual(Object.keys(rt).sort(), ['createdAt', 'enabled', 'id', 'nextRunAt', 'prompt', 'schedule', 'title', 'updatedAt']);
  assert.equal(rt.title, 'Resumo'); assert.equal(rt.enabled, true); assert.deepEqual(rt.schedule, DAILY);
  const next = new Date(rt.nextRunAt);
  assert.ok(next.getTime() > Date.now() && next.getTime() <= Date.now() + 25 * 3600e3); assert.equal(next.getHours(), 8); assert.equal(next.getMinutes(), 30);
  assert.equal(Object.hasOwn(disk().bots.find((b) => b.id === bot.id).routines[0], 'nextRunAt'), false, 'nextRunAt não é gravado');
  assert.equal((await call(`/api/bots/${bot.id}`)).j.bot.routines[0].id, rt.id);
  // desligar: sem nextRunAt; religar volta
  const off = await call(`/api/bots/${bot.id}/routines/${rt.id}`, 'PATCH', { enabled: false });
  assert.equal(off.status, 200); assert.equal(off.j.routine.enabled, false); assert.equal(off.j.routine.nextRunAt, null);
  assert.equal(off.j.routine.title, 'Resumo', 'PATCH parcial mantém o resto');
  const on = await call(`/api/bots/${bot.id}/routines/${rt.id}`, 'PATCH', { enabled: true, schedule: { kind: 'weekly', days: [5, 1, 3], time: '18:00' } });
  assert.deepEqual(on.j.routine.schedule, { kind: 'weekly', days: [1, 3, 5], time: '18:00' }); assert.ok([1, 3, 5].includes(new Date(on.j.routine.nextRunAt).getDay()));
  // desligada já na criação
  const d = await call(`/api/bots/${bot.id}/routines`, 'POST', { title: 'Parada', prompt: 'x', enabled: false, schedule: { kind: 'cron', expr: '*/15 9-17 * * 1-5' } });
  assert.equal(d.status, 201); assert.equal(d.j.routine.nextRunAt, null);
  // validação
  const bad = [
    {}, { title: '', prompt: 'p', schedule: DAILY }, { title: 't'.repeat(81), prompt: 'p', schedule: DAILY }, { title: 't', prompt: 'p'.repeat(4001), schedule: DAILY }, { title: 't', prompt: 'p' },
    { title: 't', prompt: 'p', schedule: { kind: 'daily', time: '24:00' } }, { title: 't', prompt: 'p', schedule: { kind: 'interval', everyHours: 0 } }, { title: 't', prompt: 'p', schedule: { kind: 'interval', everyHours: 169 } },
    { title: 't', prompt: 'p', schedule: { kind: 'monthly', dayOfMonth: 29, time: '10:00' } }, { title: 't', prompt: 'p', schedule: { kind: 'weekly', days: [], time: '10:00' } }, { title: 't', prompt: 'p', schedule: { kind: 'cron', expr: '* * * *' } },
    { title: 't', prompt: 'p', schedule: { kind: 'daily', time: '10:00', extra: 1 } }, { title: 't', prompt: 'p', schedule: DAILY, nextRunAt: 'x' }, { title: 't', prompt: 'p', schedule: DAILY, enabled: 'sim' },
  ];
  for (const body of bad) { const r = await call(`/api/bots/${bot.id}/routines`, 'POST', body); assert.equal(r.status, 400, JSON.stringify(body)); assert.equal(r.j.code, 'invalid'); }
  assert.equal((await call(`/api/bots/${bot.id}/routines/${rt.id}`, 'PATCH', {})).status, 400);
  assert.equal((await call(`/api/bots/${bot.id}/routines/${rt.id}`, 'PATCH', { id: 'rt_00000000' })).status, 400);
  for (const [m, u, b] of [['PATCH', `/api/bots/${bot.id}/routines/rt_ffffffff`, { enabled: false }], ['DELETE', `/api/bots/${bot.id}/routines/rt_ffffffff`], ['GET', '/api/bots/bot_ffffffff/routines'], ['POST', '/api/bots/bot_ffffffff/routines', { title: 't', prompt: 'p', schedule: DAILY }]]) {
    const r = await call(u, m, b); assert.equal(r.status, 404, `${m} ${u}`); assert.equal(r.j.code, 'not_found');
  }
  // excluir
  assert.deepEqual((await call(`/api/bots/${bot.id}/routines/${rt.id}`, 'DELETE')).j, { deleted: true });
  assert.deepEqual((await call(`/api/bots/${bot.id}/routines`)).j.routines.map((x) => x.title), ['Parada']);
  reset();
});

test('rotinas: limite de 20 por bot (409 limit)', async () => {
  const bot = await mk({ name: 'Cheio' });
  for (let i = 0; i < B.MAX_ROUTINES; i++) bots.addRoutine(bot.id, { title: `R${i}`, prompt: 'p', schedule: { kind: 'interval', everyHours: 1 + i } });
  const r = await call(`/api/bots/${bot.id}/routines`, 'POST', { title: 'Demais', prompt: 'p', schedule: DAILY });
  assert.equal(r.status, 409); assert.equal(r.j.code, 'limit');
  assert.equal(disk().bots.find((b) => b.id === bot.id).routines.length, 20);
  reset();
});

test('duplicar (1b): nunca herda acesso completo, copia pastas e rotinas desligadas com ids novos, uso zerado', async () => {
  ensureWs('wsA');
  const src = await mk({ name: 'Fonte' });
  await call(`/api/bots/${src.id}`, 'PATCH', { permission: 'full', acknowledgeFull: true, folders: [{ workspaceId: 'wsA' }] });
  const rt = bots.addRoutine(src.id, { title: 'Diária', prompt: 'p', schedule: DAILY });
  db.bots.find((b) => b.id === src.id).usage = { inputTokens: 10, outputTokens: 5, runs: 2, updatedAt: new Date().toISOString(), byModel: [] };
  const d = (await call(`/api/bots/${src.id}/duplicate`, 'POST')).j.bot;
  assert.equal(d.permission, 'ask'); assert.deepEqual(d.folders, [{ workspaceId: 'wsA' }]);
  assert.equal(d.routines.length, 1); assert.notEqual(d.routines[0].id, rt.id); assert.match(d.routines[0].id, /^rt_[0-9a-f]{8}$/);
  assert.equal(d.routines[0].enabled, false); assert.equal(d.routines[0].nextRunAt, null); assert.deepEqual(d.routines[0].schedule, DAILY);
  assert.deepEqual(d.usage, { inputTokens: 0, outputTokens: 0, runs: 0 });
  assert.equal((await call(`/api/bots/${src.id}`)).j.bot.routines[0].enabled, true, 'a original continua ligada');
  reset();
});

test('uso: GET /usage devolve o formato completo; listas trazem o resumo', async () => {
  const bot = await mk({ name: 'Uso' });
  assert.deepEqual((await call(`/api/bots/${bot.id}/usage`)).j, { usage: { inputTokens: 0, outputTokens: 0, runs: 0, updatedAt: null, byModel: [] } });
  const at = new Date().toISOString();
  db.bots.find((b) => b.id === bot.id).usage = { inputTokens: 1200, outputTokens: 300, runs: 3, updatedAt: at, byModel: [{ provider: 'claude', model: null, effort: null, inputTokens: 1200, outputTokens: 300, runs: 3 }, { provider: 'nada' }] };
  const u = (await call(`/api/bots/${bot.id}/usage`)).j.usage;
  assert.deepEqual(u, { inputTokens: 1200, outputTokens: 300, runs: 3, updatedAt: at, byModel: [{ provider: 'claude', model: null, effort: null, inputTokens: 1200, outputTokens: 300, runs: 3 }] });
  assert.deepEqual((await call('/api/bots')).j.bots[0].usage, { inputTokens: 1200, outputTokens: 300, runs: 3 });
  assert.deepEqual((await call(`/api/bots/${bot.id}`)).j.bot.usage, { inputTokens: 1200, outputTokens: 300, runs: 3 });
  assert.equal((await call('/api/bots/bot_ffffffff/usage')).status, 404);
  reset();
});

test('rollback (1b): falha de gravação em permissão, pastas e rotinas deixa tudo como estava', async () => {
  ensureWs('wsA');
  const bot = await mk({ name: 'Firme 1b' });
  const rt = bots.addRoutine(bot.id, { title: 'R', prompt: 'p', schedule: DAILY });
  const before = JSON.stringify(db.bots);
  await failSaves(async () => {
    for (const [url, method, body] of [
      [`/api/bots/${bot.id}`, 'PATCH', { permission: 'full', acknowledgeFull: true }], [`/api/bots/${bot.id}`, 'PATCH', { folders: [{ workspaceId: 'wsA' }] }],
      [`/api/bots/${bot.id}/routines`, 'POST', { title: 'N', prompt: 'p', schedule: DAILY }], [`/api/bots/${bot.id}/routines/${rt.id}`, 'PATCH', { enabled: false }], [`/api/bots/${bot.id}/routines/${rt.id}`, 'DELETE'],
    ]) {
      const r = await call(url, method, body);
      assert.equal(r.status, 500, `${method} ${url}`); assert.equal(r.j.code, 'persistence');
      assert.equal(JSON.stringify(db.bots), before, `${method} ${url}: memória intacta`);
    }
  });
  assert.equal(disk().bots.find((b) => b.id === bot.id).routines.length, 1);
  reset();
});
