// O ferreiro: a lógica pura (client/src/smith.js: níveis pelos tokens, recordes, sinal de vida dos terminais, humor ao vivo), o desenho (pixel-smith.js, smith-gear.js) e o servidor (server/golem.js: nome e nível visto).
// ORCH_DATA_DIR temporário; o servidor de teste sobe numa porta própria com banco em memória.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-smith-'));
process.env.ORCH_DATA_DIR = path.join(tmp, 'store');
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const G = await import('../../client/src/smith.js');
const { readGolem, validateGolemPatch, setupGolem } = await import('../golem.js');
const { default: express } = await import('express');

const act = (rows) => ({ providers: Object.entries(rows).map(([id, days]) => ({ id, days: Object.fromEntries(Object.entries(days).map(([k, io]) => [k, { io, cache: 999 }])) })) });

test('níveis pelos tokens: limites exatos, progresso até o próximo e o nível máximo', () => {
  assert.deepEqual(G.STAGES.map((s) => s.min), [0, 50_000, 300_000, 1_000_000, 5_000_000, 25_000_000, 100_000_000]);
  assert.equal(G.stageFor(0).stage.id, 'aprendiz'); assert.equal(G.stageFor(49_999).index, 0); assert.equal(G.stageFor(50_000).stage.id, 'ajudante');
  const s = G.stageFor(3_147_122); assert.equal(s.stage.id, 'forjador'); assert.equal(s.next.id, 'mestre'); assert.equal(s.toNext, 5_000_000 - 3_147_122);
  assert.ok(Math.abs(s.progress - (2_147_122 / 4_000_000)) < 1e-9);
  const top = G.stageFor(5e9); assert.deepEqual([top.stage.id, top.next, top.progress, top.toNext], ['lenda', null, 1, 0]);
  for (const bad of [-5, NaN, undefined, 'x']) assert.equal(G.stageFor(bad).index, 0);
});

test('a liga de metais saiu: a lógica não expõe mais metais nem mistura de cores', () => {
  for (const k of ['METALS', 'IRON', 'metalOf', 'alloyOf', 'mixColors', 'totalsByProvider']) assert.equal(G[k], undefined, k);
});

test('recordes: total, maior dia, sequência terminando hoje ou ontem, primeiro dia', () => {
  const now = new Date(2026, 10, 24, 15);
  const r = G.records(act({ claude: { '2026-11-20': 100, '2026-11-22': 300, '2026-11-23': 50, '2026-11-24': 10 }, codex: { '2026-11-23': 500 } }), now);
  assert.equal(G.records(act({ claude: { '2026-11-20': 1000, '2026-11-21': 500 }, codex: { '2026-11-21': 4000 }, kimi: {} }), now).total, 5500, 'soma todas as IAs, só entrada + saída (o cache fica fora)');
  assert.deepEqual([r.total, r.best.day, r.best.tokens, r.streak, r.since, r.today], [960, '2026-11-23', 550, 3, '2026-11-20', 10]);
  const y = G.records(act({ claude: { '2026-11-22': 1, '2026-11-23': 1 } }), now); assert.equal(y.streak, 2, 'sem consumo hoje: a sequência vale até ontem');
  assert.equal(G.records(act({ claude: { '2026-11-20': 1 } }), now).streak, 0);
  assert.deepEqual(G.records(null, now), { total: 0, best: { day: null, tokens: 0 }, streak: 0, since: null, today: 0 });
});

test('humor ao vivo, tokens em texto, nome e a evolução acumulada', () => {
  const now = 10_000_000;
  assert.equal(G.liveMood({ working: 2, now }), 'working');
  assert.equal(G.liveMood({ lastEnd: now - 1000, lastActive: now - 1000, now }), 'slowing', 'o trabalho acabou de terminar: primeiro os últimos golpes');
  assert.equal(G.liveMood({ lastEnd: now - G.SLOW_MS - 500, lastActive: now - G.SLOW_MS - 500, now }), 'cheer', 'depois dos últimos golpes, comemora');
  assert.equal(G.liveMood({ lastActive: now - 60_000, now }), 'idle'); assert.equal(G.liveMood({ lastActive: now - G.SLEEP_AFTER_MS, now }), 'sleep'); assert.equal(G.liveMood({ now }), 'sleep', 'sem trabalho nesta sessão: cochilando');
  assert.deepEqual([950, 12_345, 3_147_122, 25_000_000, 2.4e9].map(G.fmtTokens), ['950', '12 mil', '3,1 mi', '25 mi', '2,4 bi']);
  assert.equal(G.cleanName('  Bigorna\u0000 de Cobre muito comprido '), 'Bigorna de Cobre mui');
  assert.deepEqual(G.evolutionSteps(null, 3), [1, 2, 3], 'nunca viu: anima do aprendiz até o nível atual');
  assert.deepEqual(G.evolutionSteps(1, 3), [2, 3]); assert.deepEqual(G.evolutionSteps(3, 3), []); assert.deepEqual(G.evolutionSteps(5, 3), [], 'nunca anima para trás');
});

test('servidor: leitura tolerante e validação estrita do PUT', () => {
  assert.deepEqual(readGolem({}), { name: '', seenStage: null, shownStage: null });
  assert.deepEqual(readGolem({ golem: { name: 'a\u0007', seenStage: 9, shownStage: -2 } }), { name: '', seenStage: null, shownStage: null }, 'banco editado à mão: inválido volta ao padrão');
  assert.deepEqual(validateGolemPatch({ shownStage: null }).patch, { shownStage: null }, 'null volta para o nível atual'); assert.deepEqual(validateGolemPatch({ shownStage: 2 }).patch, { shownStage: 2 });
  assert.deepEqual(validateGolemPatch({ name: '  Bigorna ', seenStage: 3 }).patch, { name: 'Bigorna', seenStage: 3 });
  for (const bad of [null, [], { x: 1 }, { name: 5 }, { name: 'a'.repeat(21) }, { name: 'a\nb' }, { seenStage: 7 }, { seenStage: -1 }, { seenStage: 1.5 }, { seenStage: '2' }, { shownStage: 7 }, { shownStage: 'x' }, { shownStage: false }]) assert.ok(validateGolemPatch(bad).error, JSON.stringify(bad));
});

test('rotas: GET padrão, PUT parcial (nome e nível visto) e rollback quando a gravação falha', async () => {
  const db = {}, st = { fail: false };
  const app = express(); app.use(express.json());
  setupGolem(app, { db, save: () => { if (st.fail) throw new Error('disco cheio'); } });
  const srv = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const call = async (method, body) => { const res = await fetch(`${base}/api/golem`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: res.status, body: await res.json() }; };
  try {
    assert.deepEqual((await call('GET')).body, { name: '', seenStage: null, shownStage: null });
    assert.deepEqual((await call('PUT', { name: 'Bigorna' })).body, { name: 'Bigorna', seenStage: null, shownStage: null });
    assert.deepEqual((await call('PUT', { seenStage: 3 })).body, { name: 'Bigorna', seenStage: 3, shownStage: null }, 'parcial: o nome fica');
    assert.deepEqual((await call('PUT', { shownStage: 1 })).body, { name: 'Bigorna', seenStage: 3, shownStage: 1 });
    assert.equal((await call('PUT', { seenStage: 3, tokens: 1e9 })).status, 400, 'os tokens não entram pelo PUT (vêm da atividade real)');
    st.fail = true; const before = JSON.stringify(db.golem);
    assert.equal((await call('PUT', { name: 'Outro' })).status, 500); assert.equal(JSON.stringify(db.golem), before);
  } finally { await new Promise((r) => srv.close(r)); }
});

test('tokens: só a alta de um terminal JÁ conhecido é trabalho (abrir ou retomar um com consumo antigo não faz martelar)', () => {
  const now = 50_000_000, one = [{ id: 't1', bytes: 10, usage: { io: 1200 } }], a = G.trackPulses(null, one, now);
  assert.equal(a.rose, false, 'primeira leitura'); assert.equal(a.pulses.get('t1').io, 1200);
  const b = G.trackPulses(a.pulses, [...one, { id: 't2', bytes: 900, usage: { input: 300_000, output: 50 } }], now + 1500);
  assert.equal(b.rose, false, 'terminal retomado com consumo antigo'); assert.equal(b.pulses.get('t2').io, 300_050);
  assert.equal(G.trackPulses(b.pulses, [{ id: 't1', bytes: 10, usage: { io: 1300 } }], now + 3000).rose, true, 'os tokens de um conhecido subiram');
  assert.equal(G.trackPulses(b.pulses, [{ id: 't1', bytes: 10, usage: { io: 5 } }], now + 3000).rose, false, 'consumo que voltou (sessão nova no mesmo terminal) não conta');
  assert.equal(G.trackPulses(b.pulses, [{ id: 't1', bytes: 10, usage: null }, null, 'x', { usage: { io: 9 } }], now).rose, false, 'formatos estranhos não quebram'); assert.equal(G.trackPulses(null, null, now).pulses.size, 0);
  const sem = G.trackPulses(null, [{ id: 't9', bytes: 1, usage: null }], now); assert.equal(G.trackPulses(sem.pulses, [{ id: 't9', bytes: 1, usage: { io: 90_000 } }], now + 1500).rose, false, 'retomado: o consumo antigo aparece uma consulta depois, e ainda assim não é trabalho');
  assert.ok(G.TOKEN_FRESH_MS >= 5000 && G.TOKEN_FRESH_MS <= 30_000);
});

test('sinal de vida: "executando" sem saída nem tokens por PULSE_MS não conta (interromper com Esc pode não avisar o fim)', () => {
  const t0 = 60_000_000, s = (bytes, io = 0) => [{ id: 'a', bytes, usage: { io } }];
  let p = G.trackPulses(null, s(10), t0).pulses; assert.deepEqual(G.aliveWork(['a'], p, t0), { working: 1, alive: ['a'], stoppedAt: null });
  p = G.trackPulses(p, s(20), t0 + 10_000).pulses; assert.equal(G.aliveWork(['a'], p, t0 + 20_000).working, 1, 'a saída andou há 10 s: vivo');
  p = G.trackPulses(p, s(20), t0 + 20_000).pulses; assert.deepEqual(G.aliveWork(['a'], p, t0 + 10_000 + G.PULSE_MS), { working: 0, alive: [], stoppedAt: t0 + 10_000 + G.PULSE_MS }, 'parado há PULSE_MS: não martela mais');
  p = G.trackPulses(p, s(20, 7), t0 + 40_000).pulses; assert.equal(G.aliveWork(['a'], p, t0 + 41_000).working, 1, 'os tokens subiram: vivo de novo');
  const semBytes = G.trackPulses(G.trackPulses(null, [{ id: 'a' }], t0).pulses, [{ id: 'a' }], t0 + 60_000).pulses; assert.equal(G.aliveWork(['a'], semBytes, t0 + 60_000).working, 1, 'servidor sem a contagem de bytes: vale o estado');
  assert.deepEqual(G.aliveWork([], p, t0), { working: 0, alive: [], stoppedAt: null }); assert.deepEqual(G.aliveWork(['outro'], p, t0), { working: 0, alive: [], stoppedAt: null });
  const mood = (ms) => { const a = G.aliveWork(['a'], new Map([['a', { bytes: 1, io: 0, at: t0 }]]), t0 + ms); return G.liveState({ working: a.working, lastActive: a.stoppedAt, now: t0 + ms }).mood; };
  assert.deepEqual([0, G.PULSE_MS - 1, G.PULSE_MS, G.PULSE_MS + G.SLOW_MS, G.PULSE_MS + G.COOL_MS].map(mood), ['working', 'working', 'slowing', 'cooling', 'idle']);
});

test('vai parando aos poucos: martela -> últimos golpes -> (comemora) -> esfria -> parado -> com sono -> cochila', () => {
  const t0 = 80_000_000, at = (ms, extra = {}) => G.liveMood({ lastActive: t0, now: t0 + ms, ...extra });
  assert.equal(G.liveMood({ working: 1, lastActive: t0 - 5 * 60_000, now: t0 }), 'working', 'trabalhando vale mais que qualquer horário antigo');
  assert.equal(at(0), 'slowing'); assert.equal(at(G.SLOW_MS - 1), 'slowing');
  assert.equal(at(G.SLOW_MS), 'cooling', 'sem fim de trabalho (os tokens só pararam): esfria direto, sem comemorar');
  assert.equal(at(G.SLOW_MS, { lastEnd: t0 }), 'cheer'); assert.equal(at(G.SLOW_MS + G.CHEER_MS - 1, { lastEnd: t0 }), 'cheer');
  assert.equal(at(G.SLOW_MS + G.CHEER_MS, { lastEnd: t0 }), 'cooling', 'a comemoração acaba e ele esfria');
  assert.equal(at(G.SLOW_MS, { lastEnd: t0 - 60_000 }), 'cooling', 'um fim de trabalho antigo não faz comemorar de novo');
  assert.equal(at(G.COOL_MS - 1), 'cooling'); assert.equal(at(G.COOL_MS), 'idle');
  assert.equal(at(G.SLEEP_AFTER_MS - G.DROWSY_MS - 1), 'idle'); assert.equal(at(G.SLEEP_AFTER_MS - G.DROWSY_MS), 'drowsy'); assert.equal(at(G.SLEEP_AFTER_MS), 'sleep');
  assert.equal(G.liveMood({ now: t0 }), 'sleep', 'nada nesta sessão: cochilando');
  assert.equal(G.liveMood({ lastEnd: t0 - 1000, now: t0 }), 'cheer', 'fim de trabalho sem instante ativo conhecido: comemora');
  assert.equal(G.liveMood({ lastActive: t0 + 5000, now: t0 }), 'slowing', 'relógio que andou para trás não quebra a sequência');
});

test('ao vivo pelos tokens: subiu agora = rajada; para TOKEN_FRESH_MS depois da última subida e então desacelera', () => {
  const t0 = 90_000_000, st = (ms, extra = {}) => G.liveState({ tokensAt: t0, now: t0 + ms, ...extra });
  assert.deepEqual(st(500), { mood: 'working', burst: true });
  assert.deepEqual(st(G.BURST_MS), { mood: 'working', burst: false }, 'ainda trabalhando, mas sem rajada');
  assert.equal(st(G.TOKEN_FRESH_MS).mood, 'slowing', 'os tokens pararam: começa a desacelerar a partir daí, não pula a desaceleração');
  assert.equal(st(G.TOKEN_FRESH_MS + G.SLOW_MS).mood, 'cooling');
  assert.deepEqual(G.liveState({ working: 1, now: t0 }), { mood: 'working', burst: false }, 'agente executando sem tokens novos: martela no ritmo normal');
  assert.equal(G.liveState({ lastActive: t0, now: t0 + 1000 }).mood, 'slowing', 'o último agente acabou de parar');
  assert.equal(G.liveState({ now: t0 }).mood, 'sleep');
});

test('agentes executando e esperando você pelo MESMO estado dos indicadores (hooks antes da saída)', () => {
  const run = (id, agent, extra = {}) => ({ id, status: 'running', agent: agent ? { state: agent } : null, ...extra });
  const sessions = [run('a', 'running'), run('b', 'idle'), run('c', 'waiting'), run('d', null), run('e', null), { id: 'f', status: 'exited', exitCode: 0 }, null];
  assert.deepEqual(G.liveCounts(sessions, new Set(['b', 'd'])), { working: 2, waiting: 1, ids: ['a', 'd'] }, "o hook diz 'idle' em b: a saída crescendo (redesenho) não conta; d sem hooks conta pela saída");
  assert.deepEqual(G.liveCounts(null, null), { working: 0, waiting: 0, ids: [] });
});

// ---------- o desenho (pixel-smith.js) ----------
const PX = await import('../../client/src/pixel-smith.js');
const FR = await import('../../client/src/smith-frames.js');
const GR = await import('../../client/src/smith-gear.js');
const MOODS = ['working', 'slowing', 'cheer', 'cooling', 'idle', 'drowsy', 'sleep'];
const count = (im, pred = () => true) => { let n = 0; for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] > 0 && pred(im.data[i], im.data[i + 1], im.data[i + 2], im.data[i + 3])) n++; return n; };
const same = (a, b) => Buffer.from(a.data.buffer).equals(Buffer.from(b.data.buffer));

test('desenho: todas as camadas desempacotam para a grade inteira, só com símbolos conhecidos', () => {
  const n = PX.SIZE.w * PX.SIZE.h, figs = FR.FIGURES.map(PX.unpack);
  assert.equal(figs.length, 19, 'os 19 quadros do GIF');
  for (const f of figs) { assert.equal(f.length, n); assert.ok(f.every((c) => c === '.' || PX.PALETTE[c])); assert.ok(f.filter((c) => c !== '.').length >= 290, 'o ferreiro aparece inteiro'); assert.ok(f.filter((c) => 'BCDE'.includes(c)).length >= 20, 'com o martelo'); }
  for (const layer of [FR.ANVIL, FR.GLOW, ...FR.TRAIL, ...FR.SPARKS]) assert.equal(PX.unpack(layer).length, n);
  assert.equal(FR.FLICKER.length, 19); assert.equal(PX.STRIKE_MS.length, 19);
  assert.deepEqual(PX.unpack('3.2ab'), ['.', '.', '.', 'a', 'a', 'b']);
});

test('desenho: um quadro por nível e humor, com fundo transparente, estável e dentro da grade', () => {
  for (let stage = 0; stage < 7; stage++) for (const mood of MOODS) for (const t of [0, 333, 1234, 98_765]) {
    const im = PX.paint({ stage, mood, t, alert: t === 333 });
    assert.deepEqual([im.w, im.h, im.data.length], [PX.SIZE.w, PX.SIZE.h, PX.SIZE.w * PX.SIZE.h * 4]);
    assert.ok(count(im) > 600, `nível ${stage}, ${mood}: desenhado`); assert.equal(im.data[3], 0, 'o canto é transparente (sem fundo)');
    assert.ok(same(im, PX.paint({ stage, mood, t, alert: t === 333 })), 'o mesmo instante dá sempre o mesmo quadro');
  }
  assert.ok(same(PX.paint({ stage: 99, mood: 'idle' }), PX.paint({ stage: 6, mood: 'idle' })) && same(PX.paint({ stage: 'x', mood: 'idle' }), PX.paint({ stage: 0, mood: 'idle' })), 'nível inválido não quebra');
  assert.ok(count(PX.paint({ mood: 'desconhecido' })) > 600, 'humor desconhecido cai no repouso');
  for (const t of [NaN, Infinity, -Infinity, undefined]) assert.ok(same(PX.paint({ stage: 3, mood: 'working', t }), PX.paint({ stage: 3, mood: 'working', t: 0 })), `instante inválido (${t}) vale 0`);
  assert.ok(count(PX.paint({ stage: 3, mood: 'working', t: 1e12 })) > 600, 'aberto por muito tempo');
  const mini = PX.paint({ stage: 3, mood: 'cooling', crop: PX.MINI }); assert.deepEqual([mini.w, mini.h], [PX.MINI.w, PX.MINI.h]);
  assert.ok(PX.MINI.x + PX.MINI.w <= PX.SIZE.w && PX.MINI.y + PX.MINI.h <= PX.SIZE.h, 'o recorte cabe no desenho');
});

test('desenho: cada nível é VISIVELMENTE outro (roupa, joias, martelo e bigorna), em todos os quadros', () => {
  const diff = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) + Math.abs(a.data[i + 3] - b.data[i + 3]) > 60) n++; return n; };
  const alvos = [['idle', 0], ['cheer', 600], ['sleep', 0], ...PX.STRIKE_MS.map((_, i) => ['working', PX.STRIKE_MS.slice(0, i).reduce((a, b) => a + b, 0) + 1])];
  for (const [mood, t] of alvos) for (let i = 1; i < 7; i++) assert.ok(diff(PX.paint({ stage: i, mood, t }), PX.paint({ stage: i - 1, mood, t })) >= 150, `${mood} ${t}: o nível ${i} é bem diferente do anterior`);
  for (let i = 0; i < 7; i++) for (let j = 0; j < i; j++) assert.ok(diff(PX.paint({ stage: i, mood: 'idle', crop: PX.MINI }), PX.paint({ stage: j, mood: 'idle', crop: PX.MINI })) >= 90, `miniatura: ${i} x ${j}`);
  for (let i = 0; i < MOODS.length; i++) for (let j = i + 1; j < MOODS.length; j++) if (!(MOODS[i] === 'working' && MOODS[j] === 'slowing')) assert.ok(!same(PX.paint({ stage: 3, mood: MOODS[i], t: 400 }), PX.paint({ stage: 3, mood: MOODS[j], t: 400 })), `${MOODS[i]} x ${MOODS[j]}`);
  assert.equal(GR.GEAR.length, 7); assert.equal(GR.GEAR[2].vest, undefined, 'o Ferreiro veste a roupa do GIF');
  assert.ok(GR.GEAR.slice(3).every((g) => g.hat && g.pauldron && g.cape && g.bracer), 'do Forjador em diante: chapéu, ombreiras, braceletes e capa'); assert.ok(GR.GEAR.slice(4).every((g) => g.necklace && g.buckle), 'joias do Mestre em diante');
  for (let lv = 0; lv < 7; lv++) for (let f = 0; f < FR.FIGURES.length + GR.POSES.length; f++) { const look = PX.lookAt(lv, f); assert.equal(look.length, PX.SIZE.w * PX.SIZE.h); assert.ok(look.every((c) => c === null || (c.length === 3 && c.every(Number.isFinite))), `nível ${lv}, quadro ${f}: cores válidas`); assert.ok(look.filter(Boolean).length > 280); assert.equal(PX.lookAt(lv, f), look, 'memorizado'); }
  assert.equal(PX.paletteFor(3), PX.paletteFor(3));
});

test('desenho: o golpe completo no compasso do GIF (rastro, impacto com faíscas, rajada mais forte)', () => {
  assert.equal(PX.poseAt('working', 0).f, 0); assert.equal(PX.poseAt('working', PX.HIT_AT).f, 5, 'o martelo bate no quadro 5'); assert.equal(PX.poseAt('working', PX.STRIKE_TOTAL - 1).f, 18);
  const p = PX.poseAt('slowing', PX.STRIKE_TOTAL * 3 + PX.HIT_AT + 10); assert.deepEqual([p.f, p.strike.cycle], [5, 3], 'os últimos golpes usam o mesmo ciclo');
  const seen = new Set(); for (let t = 0; t < PX.STRIKE_TOTAL; t += 10) seen.add(PX.poseAt('working', t).f); assert.equal(seen.size, 19, 'passa pelos 19 quadros');
  const light = (t) => { const im = PX.paint({ stage: 4, mood: 'working', t }); let sum = 0; for (let y = 22; y < 39; y++) for (let x = 46; x < im.w; x++) { const i = (y * im.w + x) * 4; sum += im.data[i] * im.data[i + 3]; } return sum; }; // em volta da bigorna
  assert.ok(light(PX.HIT_AT + 60) > 1.5 * light(PX.STRIKE_TOTAL - 50), 'no impacto há um clarão');
  assert.ok(!same(PX.paint({ stage: 4, mood: 'working', t: PX.HIT_AT + 90 }), PX.paint({ stage: 4, mood: 'working', t: PX.HIT_AT + 90, burst: true })), 'rajada de tokens: mais faíscas');
  assert.ok(PX.speedOf('working', true) > PX.speedOf('working', false), 'rajada bate mais rápido');
  assert.ok(PX.isHammering('working') && PX.isHammering('slowing') && !PX.isHammering('cheer'));
});

test('parado é SEMPRE em pé: fora do golpe, nenhum quadro do GIF aparece, o martelo fica no chão e não se mexe', () => {
  const poses = (mood) => Array.from({ length: 1500 }, (_, i) => PX.poseAt(mood, i * 10)), figs = [...FR.FIGURES.map(PX.unpack), ...GR.POSES], hammer = (f) => figs[f].map((c, i) => ('BCDEH'.includes(c) ? i : -1)).filter((i) => i >= 0).join();
  assert.equal(GR.POSES.length, 3); assert.ok(GR.POSES.every((p) => p.length === PX.SIZE.w * PX.SIZE.h && p.every((c) => c === '.' || PX.PALETTE[c])));
  const rest = hammer(GR.STAND_F);
  for (const mood of ['cheer', 'cooling', 'idle', 'drowsy', 'sleep']) for (const p of poses(mood)) { assert.ok(p.f >= FR.FIGURES.length, `${mood}: em pé`); assert.equal(p.strike, null); assert.equal(hammer(p.f), rest, `${mood}: o martelo não sai do chão`); }
  const ys = figs[GR.STAND_F].map((c, i) => ('BCDE'.includes(c) ? Math.floor(i / PX.SIZE.w) : -1)).filter((y) => y >= 0); assert.ok(Math.min(...ys) >= 44, 'a cabeça do martelo está no chão');
  assert.ok(poses('cheer').some((p) => p.dy < 0), 'comemora pulando');
  for (const mood of ['idle', 'cooling', 'drowsy', 'sleep']) assert.ok(poses(mood).some((p) => p.up === 1) && poses(mood).some((p) => p.up === 0), `${mood}: respira`);
  // a respiração baixa o corpo, nunca o martelo: os pixels dele são os mesmos nos dois quadros
  const px = (im, i) => im.data.slice(i * 4, i * 4 + 4).join(), a = PX.paint({ stage: 3, mood: 'idle', t: 0 }), b = PX.paint({ stage: 3, mood: 'idle', t: 1600 }); assert.ok(!same(a, b));
  figs[GR.STAND_F].forEach((c, i) => { if ('BCDE'.includes(c)) assert.equal(px(a, i), px(b, i)); });
});

test('desenho: o fogo baixa quando ele para, Zzz dormindo, "!" quando um agente espera, quadro parado com os pés no chão', () => {
  const h = ['working', 'slowing', 'cooling', 'idle', 'drowsy', 'sleep'].map((m) => PX.HEAT[m]); assert.deepEqual([...h].sort((x, y) => y - x), h, 'a forja esfria aos poucos'); assert.ok(PX.HEAT.sleep < 0.25);
  const z = (quiet) => PX.paint({ stage: 3, mood: 'sleep', t: 500, quiet }); assert.ok(count(z(false)) > count(z(true)), 'dormindo: Zzz (menos nas miniaturas)');
  const a = (o) => count(PX.paint({ stage: 3, mood: 'idle', t: 0, ...o }), (r, g, b) => r === 255 && g === 210 && b === 122);
  assert.ok(a({ alert: true }) >= 6 && a({ alert: false }) === 0 && a({ alert: true, quiet: true }) === 0, '"!" quando um agente espera você');
  for (const mood of MOODS) assert.ok(PX.stillAt(mood) >= 0 && PX.poseAt(mood, PX.stillAt(mood)).dy === 0, `${mood}: o quadro parado (Animações reduzidas) tem os pés no chão`);
  assert.ok(PX.tickOf('working') < PX.tickOf('idle') && PX.tickOf('idle') < PX.tickOf('sleep'), 'parado, redesenha menos (não gasta à toa)');
});

test('ao parar, só termina o golpe que já começou (nunca ergue o martelo de novo)', () => {
  assert.equal(PX.stopClock(0), 0, 'ainda não começou: para na hora'); assert.equal(PX.stopClock(300), PX.STOP_AT, 'no meio do golpe: vai até o martelo assentar');
  assert.equal(PX.stopClock(PX.STOP_AT + 10), PX.STOP_AT + 10, 'já erguendo para o próximo: para na hora'); assert.equal(PX.stopClock(PX.STRIKE_TOTAL * 4 + 300), PX.STRIKE_TOTAL * 4 + PX.STOP_AT);
  assert.equal(PX.poseAt('working', PX.STOP_AT - 1).f, 13, 'assentado na bigorna');
});

test('o relógio do ferreiro: para escondido ou fora da tela, respeita Animações reduzidas e limpa tudo ao sair', async () => {
  const { playSmith, smithSize } = await import('../../client/src/smith-player.js');
  assert.deepEqual(smithSize(false), PX.SIZE); assert.deepEqual(smithSize(true), { w: PX.MINI.w, h: PX.MINI.h });
  const old = { document: globalThis.document, IO: globalThis.IntersectionObserver, ID: globalThis.ImageData, st: globalThis.setTimeout, ct: globalThis.clearTimeout };
  const timers = new Map(); let id = 0, drawn = 0, io = null, vis = null, off = 0;
  globalThis.document = { hidden: false, documentElement: { dataset: {} }, addEventListener: (_, f) => { vis = f; }, removeEventListener: () => { off++; } };
  globalThis.IntersectionObserver = class { constructor(f) { io = { f, on: true }; } observe() {} disconnect() { io.on = false; } };
  globalThis.ImageData = class { constructor(data, w, h) { Object.assign(this, { data, w, h }); } };
  globalThis.setTimeout = (f, ms) => { timers.set(++id, { f, ms }); return id; }; globalThis.clearTimeout = (k) => timers.delete(k);
  const tick = () => { const [k, t] = [...timers][0]; timers.delete(k); t.f(); };
  try {
    const props = { stage: 2, mood: 'working' }, canvas = { width: 0, height: 0, getContext: () => ({ putImageData: () => { drawn++; } }) };
    const p = playSmith(canvas, () => props);
    assert.deepEqual([canvas.width, canvas.height, drawn, timers.size], [PX.SIZE.w, PX.SIZE.h, 1, 1]); assert.equal([...timers.values()][0].ms, PX.tickOf('working'));
    tick(); assert.equal(drawn, 2); p.refresh(); assert.deepEqual([drawn, timers.size], [3, 1], 'refresh redesenha e não duplica o relógio');
    globalThis.document.hidden = true; tick(); assert.deepEqual([drawn, timers.size], [3, 0], 'janela escondida: para'); globalThis.document.hidden = false; vis(); assert.deepEqual([drawn, timers.size], [4, 1], 'voltou: segue');
    io.f([{ isIntersecting: false }]); tick(); assert.deepEqual([drawn, timers.size], [4, 0], 'fora da tela: para'); io.f([{ isIntersecting: true }]); assert.deepEqual([drawn, timers.size], [5, 1]);
    globalThis.document.documentElement.dataset.motion = 'reduced'; tick(); assert.equal([...timers.values()][0].ms, 1000, 'Animações reduzidas: um quadro parado');
    // parado de propósito (miniaturas): pinta uma vez e não deixa relógio
    delete globalThis.document.documentElement.dataset.motion; props.still = true; p.refresh(); assert.equal(timers.size, 0); props.still = false; p.refresh(); assert.equal(timers.size, 1);
    p.stop(); assert.deepEqual([timers.size, io.on, off], [0, false, 1]); p.refresh(); vis(); assert.equal(timers.size, 0, 'depois de parar, nada volta');
  } finally { globalThis.setTimeout = old.st; globalThis.clearTimeout = old.ct; for (const [k, v] of [['document', old.document], ['IntersectionObserver', old.IO], ['ImageData', old.ID]]) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } }
});

test('o relógio: ao parar termina o golpe e fica em pé; outra troca de humor recomeça; a rajada anda mais rápido', async () => {
  const { playSmith } = await import('../../client/src/smith-player.js');
  const old = { document: globalThis.document, IO: globalThis.IntersectionObserver, ID: globalThis.ImageData, st: globalThis.setTimeout, ct: globalThis.clearTimeout, now: performance.now };
  let time = 1000, shown = null;
  globalThis.document = { hidden: false, documentElement: { dataset: {} }, addEventListener() {}, removeEventListener() {} }; delete globalThis.IntersectionObserver;
  globalThis.ImageData = class { constructor(data, w, h) { Object.assign(this, { data, w, h }); } };
  globalThis.setTimeout = () => 1; globalThis.clearTimeout = () => {}; performance.now = () => time;
  try {
    const props = { stage: 4, mood: 'working', burst: false }, p = playSmith({ width: 0, height: 0, getContext: () => ({ putImageData: (im) => { shown = im; } }) }, () => props);
    const go = (ms) => { time += ms; p.refresh(); }, is = (mood, t, burst) => same(shown, PX.paint({ stage: 4, mood, t, burst }));
    assert.ok(is('working', 0)); go(200); assert.ok(is('working', 200), 'ritmo normal: 1 ms de relógio por ms');
    props.mood = 'slowing'; go(100); const t = 300; assert.ok(is('slowing', t), 'parou no meio do golpe: termina esse golpe');
    props.mood = 'working'; props.burst = true; go(100); assert.ok(is('working', t + 100 * PX.speedOf('working', true), true), 'rajada: mais rápido');
    go(60_000); assert.ok(is('working', t + 350 * PX.speedOf('working', true), true), 'um intervalo longo (suspensão) não faz a animação saltar');
    props.mood = 'cheer'; props.burst = false; go(50); assert.ok(is('cheer', 0), 'outro humor começa do início');
    // do golpe até ficar em pé: depois de STOP_AT, nunca mais um quadro do golpe, por mais que 'slowing' dure
    props.mood = 'working'; go(10); go(200); props.mood = 'slowing'; for (let i = 0; i < 4; i++) go(250); assert.ok(is('idle', 1200 - PX.STOP_AT), 'terminou o golpe: em pé');
    go(250); assert.ok(is('idle', 1450 - PX.STOP_AT), 'continua em pé'); props.mood = 'idle'; go(10); assert.ok(is('idle', 0));
    props.mood = 'slowing'; go(10); assert.ok(is('idle', 0), "'slowing' sem ter trabalhado: nem levanta o martelo"); p.stop();
  } finally { performance.now = old.now; globalThis.setTimeout = old.st; globalThis.clearTimeout = old.ct; for (const [k, v] of [['document', old.document], ['IntersectionObserver', old.IO], ['ImageData', old.ID]]) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } }
});

// ---------- consumo por workspace (o painel do ferreiro) ----------
test('gastando agora: por workspace, só o que subiu na janela; a 1ª leitura é a base; terminal sem medição nunca vira zero', () => {
  const t0 = 70_000_000, W = G.SPEND_WINDOW_MS, s = (id, ws, io, extra = {}) => ({ id, workspaceId: ws, usage: io === null ? null : { io }, ...extra });
  let m = G.trackSpend(null, [s('a', 'w1', 500_000), s('b', 'w2', 0), s('c', 'w3', null)], t0);
  assert.deepEqual(G.spendByWorkspace(m, ['c'], t0), [{ id: 'w3', recent: 0, total: 0, working: true, measured: false }, { id: 'w1', recent: 0, total: 500_000, working: false, measured: true }], 'consumo antigo não é "agora"; w2 sem gasto nem trabalho fica fora; w3 trabalha sem medição');
  m = G.trackSpend(m, [s('a', 'w1', 503_000), s('b', 'w2', 9_000), s('c', 'w3', null), s('d', 'w1', 100)], t0 + 10_000);
  m = G.trackSpend(m, [s('a', 'w1', 504_000), s('b', 'w2', 9_000), s('c', 'w3', null), s('d', 'w1', 1_100)], t0 + 20_000);
  assert.deepEqual(G.spendByWorkspace(m, ['a'], t0 + 20_000), [{ id: 'w2', recent: 9_000, total: 9_000, working: false, measured: true }, { id: 'w1', recent: 5_000, total: 505_100, working: true, measured: true }], 'quem mais gasta agora vem primeiro; os terminais do mesmo workspace somam');
  const late = G.trackSpend(m, [s('a', 'w1', 504_000), s('b', 'w2', 9_000), s('d', 'w1', 1_100)], t0 + 15_000 + W);
  assert.equal(G.spendByWorkspace(late, [], t0 + 15_000 + W).find((r) => r.id === 'w1').recent, 2_000, 'o que saiu da janela deixa de contar'); assert.equal(G.spendByWorkspace(late, [], t0 + 15_000 + W).find((r) => r.id === 'w2').recent, 0);
  assert.deepEqual(G.spendByWorkspace(late, [], t0 + 40_000 + W).map((r) => [r.id, r.recent]), [['w1', 0], ['w2', 0]], 'mesmo sem nova consulta, o tempo passa');
});
test('gastando agora: terminal fechado conta até sair da janela; consumo que recomeça não fica negativo; entradas estranhas não quebram', () => {
  const t0 = 71_000_000, W = G.SPEND_WINDOW_MS, s = (id, ws, io) => ({ id, workspaceId: ws, usage: { io } });
  let m = G.trackSpend(null, [s('a', 'w1', 10)], t0); m = G.trackSpend(m, [s('a', 'w1', 4_010)], t0 + 1000); m = G.trackSpend(m, [], t0 + 2000);
  assert.equal(G.spendByWorkspace(m, [], t0 + 2000)[0].recent, 4_000, 'fechou: o gasto recente continua'); assert.equal(G.trackSpend(m, [], t0 + 2000 + W).size, 0, 'e some depois da janela');
  let r = G.trackSpend(null, [s('a', 'w1', 9_000)], t0); r = G.trackSpend(r, [s('a', 'w1', 50)], t0 + 1000); assert.deepEqual(G.spendByWorkspace(r, [], t0 + 1000), [{ id: 'w1', recent: 0, total: 50, working: false, measured: true }]);
  let u = G.trackSpend(null, [{ id: 'a', workspaceId: 'w1', usage: null }], t0); u = G.trackSpend(u, [s('a', 'w1', 80_000)], t0 + 1000); assert.equal(G.spendByWorkspace(u, [], t0 + 1000)[0].recent, 0, 'retomado: a 1ª medição é a base');
  assert.equal(G.trackSpend(null, [null, 'x', { id: 1 }, { id: 'z' }, { id: 'y', workspaceId: null, usage: { io: 5 } }], t0).size, 0); assert.deepEqual(G.spendByWorkspace(null), []);
  let big = null; for (let i = 0; i < 2000; i++) big = G.trackSpend(big, [s('a', 'w1', i * 10)], t0 + i * 1500); assert.ok(big.get('a').samples.length <= W / 1500 + 2, 'guarda só a janela (não cresce com o tempo aberto)');
});

// ---------- a luz da subida de nível ----------
test('subida de nível: o facho cai, o clarão estoura no impacto, o número aparece acima da cabeça e tudo some no fim', async () => {
  const U = await import('../../client/src/pixel-levelup.js');
  assert.equal(U.BEAM.w, PX.SIZE.w, 'alinhado ao ferreiro'); assert.ok(U.BEAM.h > PX.SIZE.h);
  const at = (t, o = {}) => U.paintLevelUp({ level: 6, t, ...o }), alpha = (im, y0 = 0, y1 = im.h) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < im.w; x++) n += im.data[(y * im.w + x) * 4 + 3]; return n; };
  for (const t of [-1, U.END_MS, U.END_MS + 500, NaN, Infinity]) assert.equal(alpha(at(t)), 0, `t=${t}: nada na tela`);
  for (let t = 40; t < U.END_MS; t += 40) { const im = at(t); assert.equal(im.data.length, U.BEAM.w * U.BEAM.h * 4); assert.ok(same(im, at(t)), 'o mesmo instante dá o mesmo quadro'); }
  const chao = U.BEAM.h - 12; assert.equal(alpha(at(U.HIT_MS * 0.5), chao), 0, 'no começo a luz ainda não chegou no chão'); assert.ok(alpha(at(U.HIT_MS * 0.8), 0, chao) > 0, 'e já vem descendo');
  assert.ok(alpha(at(U.HIT_MS + 10)) > 5 * alpha(at(U.HIT_MS * 0.8)), 'clarão no impacto'); assert.ok(alpha(at(U.END_MS - 60)) < alpha(at(1500)) / 3, 'some aos poucos');
  for (const n of [1, 7, 9, 10, 42, 99]) assert.ok(!same(at(1500, { level: n }), at(1500, { level: n === 6 ? 5 : 6 })) , `o número ${n} aparece`);
  assert.ok(same(at(1500, { level: 250 }), at(1500, { level: 99 })) && same(at(1500, { level: 'x' }), at(1500, { level: 1 })), 'número inválido não quebra');
  // sem cor de fogo: luz branca/creme (nunca laranja)
  const im = at(U.HIT_MS + 200); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] > 40) assert.ok(im.data[i] - im.data[i + 2] < 60, 'luz neutra');
  // Animações reduzidas: só o número, sem facho (a coluna de luz fica vazia no alto) nem clarão
  const still = at(1400, { textOnly: true }); assert.equal(alpha(still, 0, 20), 0); assert.ok(alpha(still) > 0); assert.equal(alpha(at(U.HIT_MS + 10, { textOnly: true })), 0);
});
test('visual do ferreiro: barra lisa e sem laranja, degradê ou brilho; a luz e o painel estão ligados', () => {
  const src = (f) => fs.readFileSync(new URL(`../../client/src/${f}`, import.meta.url), 'utf8'), css = src('smith.css');
  assert.ok(!/gradient/.test(css), 'sem degradê'); assert.ok(!/#ff[0-9a-f]{0,1}[7-9ab]|rgba\(255, 1[0-9]{2}, [0-9]+/i.test(css), 'sem laranja'); assert.ok(!/box-shadow: 0 0 \d{2}/.test(css), 'sem glow');
  assert.match(css, /\.gm-bar \{ height: 3px/); assert.match(css, /prefers-reduced-motion/); assert.match(css, /data-motion="reduced"/);
  const bar = src('components/SmithPanel.jsx'); assert.match(bar, /role="progressbar"/); assert.match(bar, /g\.spend/); assert.match(bar, /sem medição/);
  const side = src('components/Sidebar.jsx'); assert.match(side, /<SmithPanel g=\{g\}/); assert.match(side, /className="fx-smith-lv"[^\n]*\{level\}/, 'o nível aparece ao lado dele'); assert.match(side, /lu\.up && !lu\.hit \? lu\.up\.from : g\.index\) \+ 1/, 'o número muda quando a luz toca nele'); assert.match(side, /lu\.start\(g\.seenStage, g\.index\)/); assert.match(side, /document\.hidden/, 'a luz espera a janela voltar');
  assert.match(src('components/SmithLevelUp.jsx'), /textOnly: still/); assert.match(src('use-smith.js'), /scanning !== true/, 'o total subindo na 1ª leitura dos históricos não é subir de nível');
});

test('o ferreiro nunca regride: o nível já visto vale mesmo com o total menor', async () => {
  const { levelTokens, stageFor } = await import('../../client/src/smith.js');
  assert.equal(stageFor(levelTokens(1_200_000, 4)).index, 4);
  assert.equal(stageFor(levelTokens(30_000_000, 4)).index, 5);
  assert.equal(levelTokens(10, null), 10);
});
