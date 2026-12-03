// Estado do ferreiro no cliente (um só para o app): os tokens de todas as IAs (GET /api/provider-activity?days=0, a cada 30 s com a aba visível), o nome e o último nível visto
// (GET/PUT /api/golem) e o "ao vivo" (agentes trabalhando agora, fim de trabalho), que o App informa. A seção Ferreiro e a barra lateral leem daqui. A rota guarda o nome antigo do mascote.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { normalizeActivity } from './home-view.js';
import { stageFor, levelTokens, records, liveState, liveCounts, trackPulses, trackSpend, spendByWorkspace, aliveWork, cleanName, shownIndex, STAGES } from './smith.js';

const POLL_MS = 30_000, SCAN_POLL_MS = 2000;
let scanTimer = null;
let snap = { activity: null, scanning: false, name: '', seenStage: null, shownStage: null, loaded: false, error: null, ids: [], pulses: new Map(), spend: new Map(), waiting: 0, tokensAt: null, lastActive: null, lastEnd: null, tick: 0 };
const subs = new Set();
const set = (patch) => { snap = { ...snap, ...patch }; for (const f of subs) f(); };
let started = false;

async function loadActivity() {
  clearTimeout(scanTimer);
  let ok = false;
  try {
    const raw = await api.get('/api/provider-activity?days=0'), a = normalizeActivity(raw);
    ok = !!a;
    if (a) set({ activity: a, scanning: raw?.scanning === true, error: null }); // só a 1ª leitura (`partial`, listagem grande demais, pode ser permanente e não impede subir de nível)
    else if (!snap.activity) set({ error: 'O servidor respondeu em um formato inesperado.' });
  } catch (e) { if (!snap.activity) set({ error: e?.status === 404 ? 'Este servidor ainda não conta os tokens. Atualize o FORGE.' : 'Sem conexão com o servidor do FORGE.' }); }
  // enquanto o servidor ainda lê os históricos, consulta de perto: o total certo aparece assim que a leitura termina
  if (ok && snap.scanning && !document.hidden) { clearTimeout(scanTimer); scanTimer = setTimeout(loadActivity, SCAN_POLL_MS); }
}
async function loadSmith() {
  try { const g = await api.get('/api/golem'); set({ name: typeof g?.name === 'string' ? g.name : '', seenStage: Number.isInteger(g?.seenStage) ? g.seenStage : null, shownStage: Number.isInteger(g?.shownStage) ? g.shownStage : null }); } catch { /* sem a rota: nome vazio, sem animação gravada */ }
  set({ loaded: true });
}

/** Liga o ferreiro (uma vez, no App). */
export function startSmith() {
  if (started) return; started = true;
  loadSmith(); loadActivity();
  setInterval(() => { if (!document.hidden) loadActivity(); }, POLL_MS);
  setInterval(() => { if (!document.hidden) set({ tick: snap.tick + 1 }); }, 1000); // o "ao vivo" muda com o tempo (os golpes diminuem, a comemoração acaba, ele esfria e cochila)
  addEventListener('visibilitychange', () => { if (!document.hidden) loadActivity(); });
}

export const smithActions = {
  async rename(name) { const n = cleanName(name); const g = await api.put('/api/golem', { name: n }); set({ name: g.name }); },
  /** Grava o nível já mostrado (a animação de subir de nível não toca de novo). */
  async markSeen(index) { set({ seenStage: index }); try { await api.put('/api/golem', { seenStage: index }); } catch { /* tenta de novo na próxima abertura */ } },
  /** Nível exibido (só os já desbloqueados; null = sempre o atual). Muda na hora e grava; falha volta ao que era. */
  async show(index) { const prev = snap.shownStage; set({ shownStage: index }); try { await api.put('/api/golem', { shownStage: index }); } catch { set({ shownStage: prev }); } },
  refresh: loadActivity,
};

/** Visão calculada: nível, recordes, consumo por workspace e humor ao vivo (`mood`, `burst` = tokens acabaram de subir, `waiting` = agentes esperando você). */
export function smithView(s = snap, now = Date.now()) {
  const rec = records(s.activity, new Date(now)), st = stageFor(levelTokens(rec.total, s.seenStage));
  const alive = aliveWork(s.ids, s.pulses, now), lastActive = alive.stoppedAt === null ? s.lastActive : Math.max(s.lastActive ?? 0, alive.stoppedAt);
  const live = liveState({ working: alive.working, tokensAt: s.tokensAt, lastActive, lastEnd: s.lastEnd, now });
  return {
    loaded: s.loaded && s.activity !== null, error: s.error, name: s.name, seenStage: s.seenStage,
    total: rec.total, records: rec, ...st, shown: shownIndex(s.shownStage, st.index), chosen: s.shownStage,
    scanning: s.scanning, spend: spendByWorkspace(s.spend, alive.alive, now),
    mood: live.mood, burst: live.burst, waiting: s.waiting, working: alive.working, stages: STAGES,
  };
}
export function useSmith() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
  return smithView(s);
}

/**
 * No App: informa o "ao vivo" e avisa quando o ferreiro sobe de nível com o app aberto. Ele MARTELA só enquanto há trabalho: terminais executando pelo MESMO estado dos
 * indicadores do Cockpit (hooks do agente; sem hooks, a leitura pela saída) e com sinal de vida (trackPulses), OU o consumo de um terminal subindo. Agentes esperando
 * você = um "!". Fim de trabalho (`workEnds`) = comemora. `notify(texto)` = o aviso do app.
 */
export function useSmithLive({ sessions, workingIds, workEnds, notify }) {
  const ends = useRef(null), stage = useRef(null), pulses = useRef(null);
  useEffect(() => {
    const now = Date.now(), t = trackPulses(pulses.current, sessions, now), c = liveCounts(sessions, workingIds);
    const known = pulses.current !== null; pulses.current = t.pulses;
    // o fim conta a partir de quando o ÚLTIMO agente parou (não de quando começou): grava o instante em que deixou de haver trabalho vivo
    const was = aliveWork(snap.ids, snap.pulses, now).working;
    set({ ids: c.ids, pulses: t.pulses, spend: trackSpend(snap.spend, sessions, now), waiting: c.waiting, ...(known && t.rose ? { tokensAt: now } : {}), ...(was > 0 && c.working === 0 ? { lastActive: now } : {}) });
  }, [sessions, workingIds]);
  useEffect(() => {
    const cur = workEnds && typeof workEnds === 'object' ? workEnds : {};
    if (ends.current && Object.entries(cur).some(([ws, at]) => ends.current[ws] !== at)) { set({ lastEnd: Date.now() }); loadActivity(); } // trabalho terminou: comemora e relê os tokens
    ends.current = cur;
  }, [workEnds]);
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap, () => snap);
  const idx = s.activity && s.scanning !== true ? stageFor(levelTokens(records(s.activity).total, s.seenStage)).index : null; // durante a 1ª leitura dos históricos o total ainda sobe sozinho: não é subir de nível
  useEffect(() => {
    if (idx === null) return;
    if (stage.current !== null && idx > stage.current && snap.seenStage === null) set({ seenStage: stage.current }); // nunca abriu a seção: a luz toca a partir do nível de antes
    if (stage.current !== null && idx > stage.current) notify?.(`Seu ferreiro subiu de nível: agora é ${STAGES[idx].label}! Abra Configurações > Ferreiro para ver.`);
    stage.current = idx;
  }, [idx, notify]);
}
