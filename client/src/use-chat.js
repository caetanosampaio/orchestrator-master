// A conversa de UMA sessão: busca, mescla, envia, cancela, para e responde pedidos (contrato em docs/chat-spec.md). As regras ficam em chat-view.js, que é puro.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { createChatSync, mergeChat, newClientId, prunePending, withPending } from './chat-view.js';
import { createVoiceMonitor, voiceBarScales } from './chat-voice.js';
import { usePrefersReduced, usePrefs } from './hooks.js';

const base = (id) => `/api/terminals/${encodeURIComponent(id)}`;
/** Troca a visão da sessão (o mesmo processo continua). */
export const setSessionView = (id, view) => api.post(`${base(id)}/view`, { view });
export const postMessage = (id, clientId, text) => api.post(`${base(id)}/chat/messages`, { clientId, text });

// Rascunho por sessão: trocar para o terminal e voltar (ou mudar de workspace) não perde o que estava sendo escrito nem os anexos.
const drafts = new Map();
const draftAttachments = new Map();
export const getDraft = (id) => drafts.get(id) ?? '';
export const setDraft = (id, text) => { if (text) drafts.set(id, text); else drafts.delete(id); };
export const getDraftAttachments = (id) => draftAttachments.get(id) ?? [];
export const setDraftAttachments = (id, list) => { if (Array.isArray(list) && list.length) draftAttachments.set(id, list); else draftAttachments.delete(id); };

/** Modo de voz local: mede o volume do microfone via Web Audio (sem gravar nem enviar áudio para fora). */
export function useVoiceMode({ disabled = false, onError } = {}) {
  const sysReduced = usePrefersReduced();
  const [{ motion }] = usePrefs();
  const reducedMotion = sysReduced || motion === 'reduced';
  const [voice, setVoice] = useState(() => ({ active: false, speaking: false, level: 0, bars: voiceBarScales({ speaking: false, reducedMotion }) }));
  const mon = useRef(null), starting = useRef(false), errRef = useRef(onError), reducedRef = useRef(reducedMotion);
  errRef.current = onError;
  reducedRef.current = reducedMotion;

  useEffect(() => {
    mon.current?.setReducedMotion(reducedMotion);
    if (reducedMotion) setVoice((v) => ({ ...v, bars: voiceBarScales({ speaking: false, reducedMotion: true }) }));
  }, [reducedMotion]);

  const stop = useCallback(() => {
    const cur = mon.current;
    mon.current = null;
    cur?.stop();
    setVoice((v) => (v.active || v.speaking || v.level ? { active: false, speaking: false, level: 0, bars: voiceBarScales({ speaking: false, reducedMotion: reducedRef.current }) } : v));
  }, []);

  const toggle = useCallback(async () => {
    if (mon.current) { stop(); return; }
    if (disabled || starting.current) return;
    const m = createVoiceMonitor({
      reducedMotion: reducedRef.current,
      onUpdate: (next) => { if (mon.current === m) setVoice(next); },
      onError: (msg) => { if (mon.current === m) errRef.current?.(msg); },
    });
    mon.current = m;
    starting.current = true;
    try {
      const ok = await m.start();
      if (!ok && mon.current === m) mon.current = null;
    } finally {
      starting.current = false;
      if (mon.current === m && !m.isActive()) mon.current = null;
    }
  }, [disabled, stop]);

  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);
  useEffect(() => () => stop(), [stop]);

  return { voice, toggle, stop };
}

/** `active` = a conversa está à vista: só então se consulta o servidor. Devolve { chat, items, error, busy, actions }. */
export function useChat(id, { stream, active }) {
  const [chat, setChat] = useState(null);
  const [error, setError] = useState(null);       // falha da busca (o recuo tenta de novo sozinho)
  const [pending, setPending] = useState([]);     // mensagens enviadas por esta tela que o servidor ainda não mostra
  const [busy, setBusy] = useState('');           // ação em curso: 'stop', 'view' ou o id do pedido
  const sync = useRef(null), alive = useRef(true), lock = useRef(new Set()), pend = useRef([]);
  const now = useRef(null), put = useCallback((c) => { now.current = c; if (alive.current) setChat(c); }, []); // a conversa atual também fora do estado: a mescla parte sempre da mais nova
  const change = useCallback((fn) => { pend.current = fn(pend.current); if (alive.current) setPending(pend.current); }, []);

  useEffect(() => {
    alive.current = true;
    const s = createChatSync({
      load: (since) => api.get(`${base(id)}/chat${since === null ? '' : `?since=${encodeURIComponent(since)}`}`),
      onData: (data, seq, opt) => { put(mergeChat(now.current, data, opt)); change((p) => { const left = prunePending(p, now.current?.items, seq); return left.length === p.length ? p : left; }); },
      onError: (e) => setError(e ? { status: e.status, text: e.message } : null),
    });
    sync.current = s;
    const off = stream?.subscribe(id, { onChat: (rev) => s.bell(rev) });
    return () => { alive.current = false; s.close(); off?.(); sync.current = null; };
  }, [id, stream, change, put]);

  // aba oculta: não consulta; ao voltar, busca na hora
  useEffect(() => {
    const apply = () => sync.current?.setActive(active && !document.hidden);
    apply(); document.addEventListener('visibilitychange', apply);
    return () => { document.removeEventListener('visibilitychange', apply); sync.current?.setActive(false); };
  }, [id, stream, active]);

  const poke = () => sync.current?.poke();
  /** Uma ação de cada tipo por vez (duplo clique não responde duas vezes). Devolve a frase do erro, ou null. */
  const once = async (key, fn) => {
    if (lock.current.has(key)) return null;
    lock.current.add(key); setBusy(key);
    try { await fn(); return null; } catch (e) { return e?.code === 'request_closed' ? 'Este pedido já foi respondido.' : e?.message || 'Não foi possível concluir.'; } finally {
      lock.current.delete(key); if (alive.current) { setBusy(''); poke(); }
    }
  };
  const deliver = async (clientId, text) => {
    change((p) => [...p.filter((x) => x.clientId !== clientId), { clientId, text, status: 'sending' }]);
    try {
      const r = await postMessage(id, clientId, text);
      change((p) => p.map((x) => (x.clientId === clientId ? { ...x, status: r?.item?.status ?? 'queued', itemId: r?.item?.id ?? null, after: sync.current?.seq() ?? 0 } : x)).filter((x) => x.clientId !== clientId || x.itemId));
    } catch (e) {
      if (!alive.current) { if (!getDraft(id)) setDraft(id, text); return; } // a conversa saiu da tela: o texto volta para o campo, nada se perde
      change((p) => p.map((x) => (x.clientId === clientId ? { ...x, status: 'failed', error: e?.message || 'falha de conexão' } : x)));
    }
    poke();
  };
  const actions = {
    send: (text) => deliver(newClientId(), text),
    retry: (clientId) => { const m = pend.current.find((x) => x.clientId === clientId); if (m && m.status === 'failed') deliver(clientId, m.text); }, // o mesmo clientId: se a 1ª chegou, o servidor não repete
    discard: (clientId) => change((p) => p.filter((x) => x.clientId !== clientId)),
    cancel: (itemId) => once(`cancel:${itemId}`, () => api.del(`${base(id)}/chat/messages/${encodeURIComponent(itemId)}`)),
    stop: () => once('stop', () => api.post(`${base(id)}/chat/stop`)),
    // troca de modelo/esforço/permissão: o servidor reinicia o agente na MESMA conversa, num terminal novo. Configuração do projeto não revisada: a pessoa confirma, como ao abrir terminais
    model: (choice) => once('model', async () => {
      try { await api.post(`${base(id)}/chat/model`, choice); } catch (e) {
        if (e?.code !== 'project_config_unreviewed' || !window.confirm(`${e.message}\n\nContinuar mesmo assim?`)) throw e;
        await api.post(`${base(id)}/chat/model`, { ...choice, acknowledgeProjectConfig: true });
      }
    }),
    answer: (reqId, body) => once(`req:${reqId}`, async () => {
      const r = await api.post(`${base(id)}/chat/requests/${encodeURIComponent(reqId)}`, body);
      if (r?.request && now.current) put({ ...now.current, requests: now.current.requests.map((x) => (x.id === reqId ? { ...x, ...r.request } : x)) });
    }),
  };
  return { chat, items: withPending(chat?.items, pending), error, busy, actions };
}
