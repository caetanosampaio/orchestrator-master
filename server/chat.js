// Modo chat (docs/chat-spec.md): outra VISÃO da mesma sessão de terminal. Lê a conversa do transcript, entrega mensagens ao agente só quando ele está comprovadamente livre e mostra o estado.
// Não abre processo, não muda permissão e não responde diálogo digitando: permissões, perguntas e planos vivem em chat-approvals.js. Nada é persistido: conversa e fila são só em memória.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createReader, normalizeText } from './chat-transcript.js';

export const MAX_QUEUE = 5, MAX_TEXT = 16_000, POLL_MS = 600, VIEWER_MS = 20_000, IDLE_MS = 5 * 60_000, STARTING_MS = 25_000, CONFIRM_MS = 10_000, STOP_EVERY_MS = 2000;
const READY = new Set(['idle', 'completed', 'error']);
const CLIENT_RE = /^[A-Za-z0-9_-]{8,40}$/, SID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fail = (status, error, code) => ({ ok: false, status, error, ...(code ? { code } : {}) });
// Controles (menos quebra de linha), DEL, C1, separadores de linha Unicode, BOM e os que trocam a direção do texto: nada disso chega ao terminal (um ESC sairia da colagem).
const STRIP = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** Texto do usuário pronto para ir ao terminal, ou { error, code }. Prefixos que a CLI trata como comando (`!` roda direto no shell, fora das permissões) são recusados, nunca corrigidos em silêncio. */
export function cleanMessage(text) {
  if (typeof text !== 'string') return { error: 'A mensagem deve ser um texto.', code: 'chat_text' };
  const t = text.replace(/\r\n?/g, '\n').replace(STRIP, '').replace(/\t/g, '  ').trim();
  if (!t) return { error: 'Escreva uma mensagem.', code: 'chat_text' };
  if (t.length > MAX_TEXT) return { error: `A mensagem passou de ${MAX_TEXT} caracteres.`, code: 'chat_text' };
  if (/^(exit|quit|:q!?|:wq)$/i.test(t)) return { error: 'Essa palavra sozinha encerra o agente. Para fechar, use o botão de fechar da conversa.', code: 'chat_prefix' };
  if (/^[\s\u00a0\u200b-\u200d\u2060]*[!/#&]/.test(t)) return { error: 'A mensagem não pode começar com !, /, # ou &: no agente isso vira um comando. Comece com uma palavra.', code: 'chat_prefix' };
  return { text: t };
}

/** Transcript DESTA sessão, na pasta da conta DELA. Nunca usa o caminho que a CLI informa; links e junções não contam. */
export function locateTranscript(sessionId, configDir) {
  if (!SID_RE.test(String(sessionId))) return null;
  const root = path.join(configDir, 'projects');
  let dirs; try { dirs = fs.readdirSync(root, { withFileTypes: true }); } catch { return null; }
  for (const d of dirs) { if (!d.isDirectory()) continue; const f = path.join(root, d.name, `${sessionId}.jsonl`); try { if (fs.lstatSync(f).isFile()) return f; } catch { /* não está aqui */ } }
  return null;
}

export function createChat({ terminals, maestro, approvals, defaultDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), clock = Date.now, setTimer = setInterval, clearTimer = clearInterval }) {
  const entries = new Map(); // terminalId -> { reader, sid, queue, local, sig, seenAt, stopAt }
  let timer = null, seq = 0;
  const iso = () => new Date(clock()).toISOString();
  const paneOf = (id) => terminals().chatPane(id);

  function entryOf(pane) {
    let e = entries.get(pane.id);
    if (!e || e.sid !== pane.claudeSessionId) { const dir = pane.configDir ?? defaultDir(), sid = pane.claudeSessionId; e = { id: pane.id, sid, reader: createReader({ locate: throttled(() => locateTranscript(sid, dir)) }), used: new Set(), queue: [], local: Math.floor(Math.random() * 1e9), // a revisão começa num ponto qualquer: uma tela antiga nunca confunde a conversa refeita com a que já tinha
        sig: '', seenAt: clock(), stopAt: 0, announced: -1 }; entries.set(pane.id, e); }
    start(); return e;
  }
  const LOCATE_MS = 400; // enquanto a CLI não cria o arquivo, não varre as pastas a cada volta
  const throttled = (f) => { let last = -Infinity; return () => { if (clock() - last < LOCATE_MS) return null; const r = f(); if (!r) last = clock(); return r; }; };
  function start() { if (timer) return; timer = setTimer(tick, POLL_MS); timer?.unref?.(); }
  function tick() {
    const t = clock();
    for (const e of [...entries.values()]) {
      try {
        const pane = paneOf(e.id); if (!pane) { entries.delete(e.id); continue; }
        const watched = t - e.seenAt < VIEWER_MS;
        if (!watched && !e.queue.length) { if (t - e.seenAt > IDLE_MS || pane.status !== 'running') entries.delete(e.id); continue; } // ninguém olhando e nada a entregar: não lê o disco
        step(e, pane);
      } catch { /* um chat com defeito nunca derruba os outros nem o servidor */ }
    }
    if (!entries.size && timer) { clearTimer(timer); timer = null; }
  }
  function step(e, pane) {
    e.reader.poll();
    // Processo acabou ou a conversa foi para o terminal: o que ainda não foi entregue sai da fila (não pode ser digitado horas depois, quando ninguém espera).
    if (e.queue.length && (pane.status !== 'running' || pane.view !== 'chat')) e.queue = pane.status !== 'running' ? [] : e.queue.filter((q) => q.status === 'sent');
    settle(e, pane); pump(e, pane); refresh(e, pane); const rev = revOf(e); if (rev !== e.announced) { e.announced = rev; terminals().announceChat(e.id, rev); } }
  const revOf = (e) => e.reader.rev() + e.local;

  /** Estado da conversa. `running` velho depois de um Esc (a CLI não avisa) só vira pronto com a marca de interrupção no transcript. */
  function stateOf(e, pane) {
    if (pane.status !== 'running') return 'ended';
    if (approvals.strayed(pane.id)) return 'unknown'; // a CLI mudou de sessão (ex.: /clear): o chat não sabe mais o que está na tela
    if (approvals.hasOpen(pane.id)) return 'needs_you';
    const a = pane.agent;
    if (!a?.state) return clock() - Date.parse(pane.startedAt) < STARTING_MS ? 'starting' : 'unknown';
    if (a.state === 'waiting') return 'needs_you';
    if (a.state === 'running') return interrupted(e, pane) ? 'ready' : 'working';
    return a.state === 'error' ? 'error' : 'ready';
  }
  const interrupted = (e, pane) => { const at = e.reader.model.interruptedAt, la = e.reader.model.lastUserAt; return !!at && Date.parse(at) >= Date.parse(pane.agent?.at ?? 0) && (!la || Date.parse(at) >= Date.parse(la)); };

  function requestsOf(e, pane, state) {
    const list = approvals.list(pane.id);
    if (!list.length && (state === 'needs_you' || state === 'unknown')) list.push({ id: 'unknown', at: pane.agent?.at ?? pane.startedAt, kind: 'unknown', status: 'open', subjectTruncated: false, canAllow: false, canAllowSession: false });
    return list.map(({ grant, ...r }) => r);
  }
  // o modelo da última resposta, se ela veio DESTE processo; antes disso (logo depois de trocar o modelo), o escolhido ao abrir
  const modelOf = (m, pane) => (m.model && (!pane.model || Date.parse(m.modelAt ?? '') >= Date.parse(pane.startedAt)) ? m.model : pane.model ?? m.model ?? null);
  const pub = (q) => ({ id: q.id, at: q.at, kind: 'user', text: q.text, truncated: false, status: q.status, source: 'you' });
  function refresh(e, pane) {
    const state = stateOf(e, pane), sig = JSON.stringify([state, pane.view, pane.fullAccess, e.reader.health, requestsOf(e, pane, state).map((r) => [r.id, r.status]), e.queue.map((q) => [q.id, q.status]), state === 'working' ? e.reader.model.activity() : null]);
    if (sig !== e.sig) { e.sig = sig; e.local++; }
    return state;
  }

  /** A mensagem enviada apareceu no transcript: sai da fila (a linha de lá é a verdade). Sem confirmação no prazo, fica marcada e trava a fila até o usuário ver. */
  function settle(e, pane) {
    const q = e.queue[0]; if (!q || (q.status !== 'sent' && q.status !== 'unconfirmed')) return;
    const want = normalizeText(q.text), hit = e.reader.model.items.slice(-60).find((it) => it.kind === 'user' && it.source === 'you' && !e.used.has(it.id) && it.at && Date.parse(it.at) >= q.sentAt - 3000 && (normalizeText(it.text) === want || (it.truncated && want.startsWith(normalizeText(it.text).slice(0, 2000)))));
    if (hit) { e.used.add(hit.id); if (e.used.size > 100) e.used.delete(e.used.values().next().value); e.queue.shift(); e.local++; return; } // cada linha confirma UMA mensagem (duas iguais em seguida não se confundem)
    if (q.status === 'sent' && clock() - q.sentAt > CONFIRM_MS && pane.agent?.state !== 'running') q.status = 'unconfirmed';
  }
  /** Entrega a próxima da fila só com o agente livre de verdade: estado conhecido, nenhum pedido aberto, saída quieta e a MESMA trava de digitação do Maestro. */
  function pump(e, pane) {
    const q = e.queue[0]; if (!q || q.status !== 'queued' || pane.status !== 'running' || pane.view !== 'chat' || !pane.lastOutputAt || approvals.strayed(pane.id)) return; // sem nenhuma saída ainda, a CLI nem assumiu a entrada
    const stale = pane.agent?.state === 'running' && interrupted(e, pane);
    if ((!READY.has(pane.agent?.state) && !stale) || approvals.list(pane.id).length) return;
    if (maestro().busyReason(pane.id, stale ? { ...pane, agent: { ...pane.agent, state: 'idle' } } : pane) !== null) return;
    const w = maestro().typeUser(pane.id, pane.provider, q.text); if (!w.ok) return; // tenta de novo na próxima volta
    q.status = 'sent'; q.sentAt = clock();
  }

  const need = (id) => { const pane = paneOf(id); return pane ? { pane } : { err: fail(404, 'Terminal não encontrado.') }; };
  const why = (pane) => (pane.chat !== 'full' ? 'Esta IA ainda não tem chat no FORGE.' : pane.status !== 'running' ? 'Esta conversa foi encerrada.' : null);

  function read(id, since) {
    const { pane, err } = need(id); if (err) return err;
    if (pane.chat !== 'full') return { ok: true, status: 200, body: { rev: 0, id, view: pane.view, chat: 'none', reason: why(pane), health: 'ok', state: pane.status === 'running' ? 'unknown' : 'ended', activity: null, permissionMode: null, fullAccess: pane.fullAccess === true, model: pane.model ?? null, hasMore: false, items: [], requests: [] } };
    const e = entryOf(pane); e.seenAt = clock(); e.reader.poll(); settle(e, pane);
    const state = refresh(e, pane), rev = revOf(e), m = e.reader.model;
    if (Number.isSafeInteger(since) && since === rev) return { ok: true, status: 200, body: { rev, unchanged: true } };
    const items = m.items.map(({ doing, ...it }) => (it.status === 'running' && doing ? { ...it, label: doing } : it)); // em curso = no presente ("Lendo"), feito = no passado ("Leu")
    return { ok: true, status: 200, body: { rev, id, view: pane.view, chat: 'full', health: e.reader.health, state, activity: state === 'working' ? m.activity() : null, permissionMode: m.permissionMode, fullAccess: pane.fullAccess === true, model: modelOf(m, pane), hasMore: m.hasMore, items: [...items, ...e.queue.map(pub)], requests: requestsOf(e, pane, state) } };
  }
  function send(id, body) {
    const { pane, err } = need(id); if (err) return err;
    const block = why(pane); if (block) return fail(409, block, 'chat_unavailable');
    if (typeof body?.clientId !== 'string' || !CLIENT_RE.test(body.clientId)) return fail(400, 'Identificador da mensagem inválido.', 'chat_client_id');
    const c = cleanMessage(body.text); if (c.error) return fail(400, c.error, c.code);
    const e = entryOf(pane), dup = e.queue.find((q) => q.clientId === body.clientId) ?? (e.recent ?? []).find((q) => q.clientId === body.clientId);
    if (dup) return { ok: true, status: 202, body: { item: pub(dup) } }; // a mesma mensagem repetida (rede) nunca é entregue duas vezes
    if (pane.view !== 'chat') return fail(409, 'Esta conversa está no modo terminal.', 'chat_unavailable');
    if (e.queue.length >= MAX_QUEUE) return fail(409, `Há ${MAX_QUEUE} mensagens esperando o agente; aguarde ou cancele uma.`, 'chat_queue_full');
    const q = { id: `msg_${(++seq).toString(36)}${clock().toString(36)}`, clientId: body.clientId, at: iso(), text: /(^|\s)@\S+$/.test(c.text) ? `${c.text} ` : c.text, status: 'queued', sentAt: 0 }; // `@arquivo` no fim abriria o autocompletar, que engole o Enter
    e.queue.push(q); e.recent = [...(e.recent ?? []), q].slice(-30); e.seenAt = clock();
    step(e, pane);
    return { ok: true, status: 202, body: { item: pub(q) } };
  }
  function cancel(id, itemId) {
    const { pane, err } = need(id); if (err) return err;
    const e = entries.get(id), k = e ? e.queue.findIndex((q) => q.id === itemId) : -1; if (k < 0) return fail(404, 'Mensagem não encontrada na fila.');
    if (e.queue[k].status === 'sent') return fail(409, 'Esta mensagem já foi enviada ao agente.', 'chat_sent');
    e.queue.splice(k, 1); refresh(e, pane);
    return { ok: true, status: 200, body: { canceled: itemId } };
  }
  /** Um único Esc, só com trabalho em curso e sem pedido aberto (num diálogo, o Esc seria uma resposta; dois Esc abrem o seletor de mensagens). */
  function stop(id) {
    const { pane, err } = need(id); if (err) return err;
    const block = why(pane); if (block) return fail(409, block, 'chat_unavailable');
    const e = entryOf(pane); e.reader.poll();
    if (approvals.list(id).length || pane.agent?.state === 'waiting') return fail(409, 'O agente está esperando a sua resposta: responda ao pedido.', 'chat_request_open');
    if (stateOf(e, pane) !== 'working') return fail(409, 'O agente não está trabalhando agora.', 'chat_idle');
    if (clock() - e.stopAt < STOP_EVERY_MS) return { ok: true, status: 200, body: { stopped: true } };
    const w = terminals().write(id, '\x1b'); if (!w.ok) return fail(w.status, w.error);
    e.stopAt = clock();
    return { ok: true, status: 200, body: { stopped: true } };
  }
  function answer(id, reqId, body) {
    const { pane, err } = need(id); if (err) return err;
    const r = approvals.decide(id, reqId, body); if (!r.ok) return r;
    const e = entryOf(pane); refresh(e, pane);
    return { ok: true, status: 200, body: { request: (({ grant, ...x }) => x)(r.request) } };
  }
  /**
   * Troca o modelo e/ou o esforço da conversa (terminals.switchModel encerra e retoma a mesma sessão). Só com o agente LIVRE: trabalhando, com pedido aberto ou mensagem na fila,
   * parar o processo perderia trabalho ou uma resposta. Campo ausente = mantém; null = padrão da CLI; texto = só da lista do provedor (conferida lá).
   */
  async function switchModel(id, body) {
    const { pane, err } = need(id); if (err) return err;
    if (pane.chat !== 'full' || pane.status !== 'running') return fail(409, why(pane) ?? 'Esta conversa não aceita a troca.', 'chat_unavailable');
    const b = body && typeof body === 'object' ? body : {}, ok = (v) => v === undefined || v === null || (typeof v === 'string' && v.length <= 64);
    if (!ok(b.model) || !ok(b.effort)) return fail(400, 'Modelo ou esforço inválido.', 'invalid_choice');
    if (b.permission !== undefined && (typeof b.permission !== 'string' || b.permission.length > 16)) return fail(400, 'Permissão inválida.', 'invalid_choice'); // a lista fechada é conferida em terminals.switchModel
    if (b.model === undefined && b.effort === undefined && b.permission === undefined) return fail(400, 'Diga o modelo, o esforço ou a permissão.', 'invalid_choice');
    const what = b.model === undefined && b.effort === undefined ? 'a permissão' : 'o modelo';
    const e = entryOf(pane); e.reader.poll(); settle(e, pane);
    const state = stateOf(e, pane);
    if (state !== 'ready' && state !== 'error') return fail(409, state === 'needs_you' ? `Responda ao pedido do agente antes de trocar ${what}.` : `Espere o agente terminar (ou pare-o) antes de trocar ${what}.`, 'chat_busy');
    if (e.queue.length || approvals.list(id).some((r) => r.status === 'open')) return fail(409, `Há mensagens ou pedidos esperando: resolva-os antes de trocar ${what}.`, 'chat_busy');
    // livre de novo logo antes de parar (a inspeção da configuração espera o disco: uma mensagem ou um pedido pode chegar nesse meio-tempo)
    const stillIdle = () => { const p = paneOf(id); if (!p || p.status !== 'running') return false; settle(e, p); const st = stateOf(e, p); return (st === 'ready' || st === 'error') && !e.queue.length && !approvals.list(id).some((r) => r.status === 'open'); };
    const r = await terminals().switchModel(id, { model: b.model, effort: b.effort, ...(b.permission !== undefined ? { permission: b.permission, acknowledgeBypass: b.acknowledgeBypass === true } : {}), acknowledgeProjectConfig: b.acknowledgeProjectConfig === true, stillIdle });
    if (!r.ok) { if (r.session) entries.delete(id); return r; } // voltou com o modelo anterior num terminal novo: a grade o acha pela lista de sessões (mesmo registro)
    entries.delete(id); // o terminal antigo acabou; a conversa segue no novo (mesma sessão)
    return { ok: true, status: 200, body: { session: r.session } };
  }
  /** Algo mudou fora do transcript (pedido novo ou retirado): avisa quem está olhando, sem esperar a próxima volta. */
  function poke(id) { const e = entries.get(id), pane = e ? paneOf(id) : null; if (!e || !pane) return; refresh(e, pane); e.announced = revOf(e); terminals().announceChat(id, e.announced); }
  return { read, send, cancel, stop, answer, switchModel, poke, tick, size: () => entries.size, stopAll: () => { if (timer) clearTimer(timer); timer = null; entries.clear(); } };
}

/** Rotas sob /api/terminals/:id (mesmas guardas de Host, Origin e token de sessão das demais). */
export function setupChat(app, { chat, terminals }) {
  const out = (res, r, pick = (x) => x.body) => { res.set('Cache-Control', 'no-store'); return r.ok ? res.status(r.status).json(pick(r)) : res.status(r.status).json({ error: r.error, ...(r.code ? { code: r.code } : {}), ...(Array.isArray(r.files) ? { files: r.files } : {}) }); };
  app.get('/api/terminals/:id/chat', (req, res) => out(res, chat.read(req.params.id, /^\d{1,15}$/.test(String(req.query.since ?? '')) ? Number(req.query.since) : null)));
  app.post('/api/terminals/:id/chat/messages', (req, res) => out(res, chat.send(req.params.id, req.body)));
  app.delete('/api/terminals/:id/chat/messages/:item', (req, res) => out(res, chat.cancel(req.params.id, req.params.item)));
  app.post('/api/terminals/:id/chat/stop', (req, res) => out(res, chat.stop(req.params.id)));
  app.post('/api/terminals/:id/chat/requests/:req', (req, res) => out(res, chat.answer(req.params.id, req.params.req, req.body)));
  app.post('/api/terminals/:id/chat/model', (req, res, next) => { chat.switchModel(req.params.id, req.body).then((r) => out(res, r)).catch(next); });
  app.post('/api/terminals/:id/view', (req, res) => out(res, terminals().setView(req.params.id, req.body?.view), (r) => ({ session: r.session })));
}
