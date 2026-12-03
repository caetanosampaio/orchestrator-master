// O ferreiro do FORGE (Configurações > Ferreiro): lógica PURA (sem React, sem rede). A forja dele cresce com o seu trabalho: sobe de nível com os tokens (entrada + saída,
// sem cache) de TODAS as IAs da máquina, desde o primeiro dia (GET /api/provider-activity?days=0), e a cada nível ele ganha
// roupa, joias, martelo e bigorna novos (smith-gear.js). Nada de cuidar: ele nunca adoece nem some. Ocupou o lugar do golem de liga; o banco e a rota (db.golem, /api/golem) guardam o nome antigo. Testado em server/test/smith.test.mjs.
import { paneState } from './env-view.js';

/** Níveis, do aprendiz à lenda. `min` = tokens para chegar nele (escala pensada para ~300 mil tokens/dia: o mestre em semanas, a lenda em meses). O visual: smith-gear.js > GEAR. */
export const STAGES = Object.freeze([
  Object.freeze({ id: 'aprendiz', label: 'Aprendiz', min: 0, hint: 'Descalço, de linho remendado, com um martelo de madeira e um toco no lugar da bigorna.' }),
  Object.freeze({ id: 'ajudante', label: 'Ajudante', min: 50_000, hint: 'Ganhou camisa vermelha, bandana, avental de couro, botas e um martelo de ferro.' }),
  Object.freeze({ id: 'ferreiro', label: 'Ferreiro', min: 300_000, hint: 'Colete verde, braceletes de couro, um brinco de ouro e a própria bigorna.' }),
  Object.freeze({ id: 'forjador', label: 'Forjador', min: 1_000_000, hint: 'Túnica azul, óculos de forja, ombreiras e bigorna de aço.' }),
  Object.freeze({ id: 'mestre', label: 'Mestre da bigorna', min: 5_000_000, hint: 'Armadura de aço, elmo com penacho, colar de rubi, braceletes de ouro e capa vermelha.' }),
  Object.freeze({ id: 'ouro', label: 'Mestre do ouro', min: 25_000_000, hint: 'Coroa, manto púrpura, esmeraldas e rubis, martelo e bigorna de ouro.' }),
  Object.freeze({ id: 'lenda', label: 'Lenda da forja', min: 100_000_000, hint: 'Barba branca, armadura de runas, coroa e martelo de cristal, e o fogo azul.' }),
]);

const nn = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** Nível pelos tokens: { index, stage, next, progress (0..1 até o próximo), toNext }. */
export function stageFor(tokens) {
  const t = nn(tokens);
  let i = 0; while (i + 1 < STAGES.length && t >= STAGES[i + 1].min) i++;
  const stage = STAGES[i], next = STAGES[i + 1] ?? null;
  const progress = next ? (t - stage.min) / (next.min - stage.min) : 1;
  return { index: i, stage, next, progress: Math.min(1, Math.max(0, progress)), toNext: next ? next.min - t : 0 };
}

/** Tokens que valem para o nível: o ferreiro nunca regride, então não fica abaixo do nível já visto (`seen`). */
export const levelTokens = (total, seen) => Math.max(nn(total), STAGES[seen]?.min ?? 0);

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/**
 * Recordes do trabalho: total, maior dia, dias seguidos com consumo (terminando hoje ou ontem) e o primeiro dia. Tudo dos dados reais; sem dado = 0/null.
 */
export function records(activity, now = new Date()) {
  const perDay = new Map();
  for (const p of Array.isArray(activity?.providers) ? activity.providers : []) for (const [k, v] of Object.entries(p.days ?? {})) perDay.set(k, (perDay.get(k) ?? 0) + nn(v?.io));
  let total = 0, best = { day: null, tokens: 0 };
  for (const [k, n] of perDay) { total += n; if (n > best.tokens) best = { day: k, tokens: n }; }
  const days = [...perDay.keys()].filter((k) => perDay.get(k) > 0).sort();
  let streak = 0; const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!perDay.get(dayKey(d))) d.setDate(d.getDate() - 1); // hoje ainda sem consumo: a sequência pode terminar ontem
  while (perDay.get(dayKey(d)) > 0) { streak++; d.setDate(d.getDate() - 1); }
  return { total, best, streak, since: days[0] ?? null, today: perDay.get(dayKey(now)) ?? 0 };
}

/** Tokens em texto curto: "950", "12 mil", "3,1 mi", "2,4 bi". */
export function fmtTokens(n) {
  const v = nn(n), f = (x, d) => x.toLocaleString('pt-BR', { maximumFractionDigits: d });
  if (v < 1000) return f(v, 0);
  if (v < 1e6) return `${f(v / 1e3, v < 1e4 ? 1 : 0)} mil`;
  if (v < 1e9) return `${f(v / 1e6, v < 1e7 ? 1 : 0)} mi`;
  return `${f(v / 1e9, 1)} bi`;
}

/**
 * Estado ao vivo, como uma forja que esfria aos poucos. Trabalhando = algum agente executando (o mesmo estado dos indicadores do Cockpit) OU tokens subindo há menos
 * de TOKEN_FRESH_MS. Quando para, ele NÃO congela de uma vez: 'working' (martela) -> 'slowing' (termina o golpe e fica em pé) -> 'cheer' (só se um trabalho
 * terminou: pula com o braço erguido) -> 'cooling' (toma fôlego, sai vapor da barra) -> 'idle' (em pé, respira) -> 'drowsy' (cabeceia) -> 'sleep' (cochila em pé).
 * `lastActive` = ms do último instante em que havia trabalho (null = ainda não nesta sessão); `lastEnd` = ms do último fim de trabalho.
 */
export const SLEEP_AFTER_MS = 20 * 60_000, DROWSY_MS = 2 * 60_000, SLOW_MS = 2500, CHEER_MS = 4000, COOL_MS = 20_000;
export function liveMood({ working = 0, lastActive = null, lastEnd = null, now = Date.now() } = {}) {
  if (working > 0) return 'working';
  if (lastActive === null) return lastEnd !== null && now - lastEnd < CHEER_MS ? 'cheer' : 'sleep';
  const since = Math.max(0, now - lastActive);
  if (since < SLOW_MS) return 'slowing';
  // o fim do trabalho chega junto do último instante ativo (ou um pouco antes/depois, conforme a consulta): comemora logo depois dos últimos golpes
  if (lastEnd !== null && lastEnd >= lastActive - 5000 && now - Math.max(lastEnd, lastActive + SLOW_MS) < CHEER_MS) return 'cheer';
  if (since < COOL_MS) return 'cooling';
  if (since < SLEEP_AFTER_MS - DROWSY_MS) return 'idle';
  return since < SLEEP_AFTER_MS ? 'drowsy' : 'sleep';
}
/** Tokens subiram há menos que isso = ainda trabalhando (o consumo chega a cada 1,5 s, mas o transcript só grava ao fim de cada mensagem do agente). */
export const TOKEN_FRESH_MS = 6000;
/** Tokens subiram há menos que isso = rajada: ele martela mais rápido e solta mais faíscas. */
export const BURST_MS = 3000;
/** Humor efetivo e se está numa rajada. `tokensAt` = ms da última subida de tokens; `working` = agentes executando agora. */
export function liveState({ working = 0, tokensAt = null, lastActive = null, lastEnd = null, now = Date.now() } = {}) {
  const fresh = tokensAt !== null && now - tokensAt < TOKEN_FRESH_MS;
  const active = working > 0 || fresh;
  // sem agente executando, o trabalho "acabou" quando os tokens deixaram de ser frescos (não no instante da última subida)
  const last = active ? now : Math.max(lastActive ?? -Infinity, tokensAt !== null ? tokensAt + TOKEN_FRESH_MS : -Infinity);
  const mood = liveMood({ working: active ? 1 : 0, lastActive: Number.isFinite(last) ? last : null, lastEnd, now });
  return { mood, burst: mood === 'working' && tokensAt !== null && now - tokensAt < BURST_MS };
}
/** Um agente "executando" sem NENHUM sinal de vida há mais que isso (nem saída, nem tokens) não conta: interromper a CLI com Esc pode não avisar o fim, e ele martelaria para sempre. */
export const PULSE_MS = 15_000;
/** Tokens (entrada + saída) que um terminal informa, ou null quando a IA dele não informa (só o Claude Code grava o consumo por sessão). */
const ioOf = (s) => { const u = s?.usage; return Number.isFinite(u?.io) ? u.io : Number.isFinite(u?.input) && Number.isFinite(u?.output) ? u.input + u.output : null; };
/**
 * O sinal de vida de cada terminal entre uma consulta e outra. `prev` = Map(id -> { bytes, io, at }) da consulta anterior (null na primeira). Devolve { pulses, rose }:
 * `at` = ms da última vez em que a saída ou os tokens mudaram; `rose` = os tokens de um terminal JÁ conhecido subiram (abrir ou retomar um terminal com consumo antigo não é trabalho).
 */
export function trackPulses(prev, sessions, now = Date.now()) {
  const pulses = new Map(); let rose = false;
  for (const s of Array.isArray(sessions) ? sessions : []) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string') continue;
    const io = ioOf(s), bytes = Number.isFinite(s.bytes) ? s.bytes : null, p = prev?.get(s.id);
    if (p && p.io !== null && io !== null && io > p.io) rose = true;
    pulses.set(s.id, { bytes, io, at: !p || bytes === null || bytes !== p.bytes || io !== p.io ? now : p.at });
  }
  return { pulses, rose };
}
/** Janela do "gastando agora": o consumo chega ao fim de cada mensagem do agente, então uma janela curta demais mostraria zero entre uma e outra. */
export const SPEND_WINDOW_MS = 5 * 60_000;
/**
 * O consumo de cada terminal ao longo do tempo. `prev` = Map(id -> { ws, io, samples: [[at, io]...] }) da consulta anterior. A 1ª leitura de um terminal é só a base (o que ele já
 * tinha gasto não é "agora"). Terminal que sumiu da lista continua contando até a última alta dele sair da janela.
 */
export function trackSpend(prev, sessions, now = Date.now()) {
  const out = new Map(), cutoff = now - SPEND_WINDOW_MS;
  for (const s of Array.isArray(sessions) ? sessions : []) {
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || typeof s.workspaceId !== 'string') continue;
    const io = ioOf(s), p = prev?.get(s.id);
    if (io === null) { out.set(s.id, { ws: s.workspaceId, io: null, samples: [] }); continue; }
    let samples = p && p.io !== null && p.ws === s.workspaceId && io >= p.io ? p.samples : [[now, io]]; // consumo que voltou = sessão nova no mesmo terminal: recomeça
    if (samples[samples.length - 1][1] !== io) samples = [...samples, [now, io]];
    while (samples.length > 1 && samples[1][0] <= cutoff) samples = samples.slice(1); // guarda uma leitura de antes da janela: é a base
    out.set(s.id, { ws: s.workspaceId, io, samples });
  }
  for (const [id, p] of prev ?? []) if (!out.has(id) && p.io !== null && p.samples.length > 1 && p.samples[p.samples.length - 1][0] > cutoff) out.set(id, p);
  return out;
}
/**
 * Os workspaces por consumo: [{ id, recent, total, working, measured }], quem mais gasta AGORA primeiro (depois quem está trabalhando, depois o total). `recent` = tokens nos últimos
 * SPEND_WINDOW_MS; `total` = dos terminais abertos; `measured` = algum terminal dele informa tokens. Fora da lista: quem não gastou nada e não está trabalhando.
 */
export function spendByWorkspace(spend, aliveIds = [], now = Date.now()) {
  const cutoff = now - SPEND_WINDOW_MS, alive = new Set(aliveIds), rows = new Map();
  for (const [id, t] of spend ?? []) {
    const r = rows.get(t.ws) ?? { id: t.ws, recent: 0, total: 0, working: false, measured: false };
    if (t.io !== null) { const base = [...t.samples].reverse().find(([at]) => at <= cutoff) ?? t.samples[0]; r.measured = true; r.total += t.io; r.recent += Math.max(0, t.io - base[1]); }
    if (alive.has(id)) r.working = true;
    rows.set(t.ws, r);
  }
  return [...rows.values()].filter((r) => r.total > 0 || r.working).sort((a, b) => b.recent - a.recent || Number(b.working) - Number(a.working) || b.total - a.total);
}
/** Dos terminais executando (`ids`), quantos (e quais, `alive`) deram sinal de vida há pouco, e o instante em que o último deixou de dar (null se ainda há algum ou se não há nenhum). */
export function aliveWork(ids, pulses, now = Date.now()) {
  let working = 0, last = null; const alive = [];
  for (const id of ids) { const at = pulses.get(id)?.at; if (at === undefined) continue; if (now - at < PULSE_MS) { working++; alive.push(id); } else last = Math.max(last ?? 0, at + PULSE_MS); }
  return { working, alive, stoppedAt: working > 0 ? null : last };
}
/** Terminais executando e esperando você, pelo MESMO estado dos indicadores do Cockpit (paneState: hooks do agente; sem hooks, `workingIds` pela saída). */
export function liveCounts(sessions, workingIds) {
  let working = 0, waiting = 0; const ids = [];
  for (const s of Array.isArray(sessions) ? sessions : []) {
    if (!s || typeof s !== 'object') continue;
    const st = paneState(s, workingIds instanceof Set ? workingIds : new Set());
    if (st === 'working') { working++; ids.push(s.id); } else if (st === 'waiting') waiting++;
  }
  return { working, waiting, ids };
}
export const MOOD_LABEL = Object.freeze({ working: 'forjando', slowing: 'diminuindo o ritmo', cheer: 'comemorando', cooling: 'esfriando', idle: 'descansando', drowsy: 'com sono', sleep: 'cochilando' });

/** Nome: até 20 caracteres, sem caracteres de controle. */
export const NAME_MAX = 20;
export const cleanName = (s) => (typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, NAME_MAX) : '');

/** Nível exibido: o escolhido pelo usuário, se ele já o desbloqueou (<= o atual); senão o atual. Nunca mostra um nível ainda bloqueado. */
export const shownIndex = (chosen, current) => (Number.isInteger(chosen) && chosen >= 0 && chosen <= current ? chosen : current);

/** Níveis que ele atravessou desde o último visto (`seen` = índice já mostrado; null = nunca viu: anima do começo). Lista de índices a animar, em ordem. */
export function evolutionSteps(seen, current) {
  const from = Number.isInteger(seen) && seen >= 0 ? seen : 0;
  const out = [];
  for (let i = from + 1; i <= current; i++) out.push(i);
  return out;
}
