import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { mergeAttachments, removeAttachment, toAttachment } from '../../chat-attachments.js';
import { canStop, chatStatus, groupItems, modelName } from '../../chat-view.js';
import { liveText } from '../../chat-live.js';
import { getDraft, getDraftAttachments, setDraft, setDraftAttachments, useChat, useVoiceMode } from '../../use-chat.js';
import { useStore } from '../../store.jsx';
import { permsOf } from '../../workspace-menu.js';
import { Birgona } from '../Birgona.jsx';
import StatusGlyph from '../StatusGlyph.jsx';
import { Icon } from '../ui.jsx';
import AgentRequests from './AgentRequests.jsx';
import Composer from './Composer.jsx';
import Message from './Message.jsx';
import ModelSwitch from './ModelSwitch.jsx';
import PermissionMenu from './PermissionMenu.jsx';
import RequestCard from './RequestCard.jsx';
import ToolGroup from './ToolGroup.jsx';
import VoiceBanner from './VoiceBanner.jsx';

const NEAR = 48; // px do fim que ainda contam como "estava no fim"
const TO_TERMINAL = ['none', 'unreadable', 'needs_you', 'error', 'unknown'];
/** "Trabalhou 1m 3s · ↓ 4.3k tokens": o fim do último turno, como o terminal mostrava na hora. */
const turnText = (v) => { const t = v?.elapsed ? liveText({ ...v, elapsed: null }) : liveText(v); return v?.elapsed ? `Trabalhou ${v.elapsed}${t ? ` · ${t}` : ''}` : t; };
const NO_LIVE = { get: () => null, subscribe: () => () => {} };
// última leitura de cada conversa (por registro: a troca de modelo muda o terminal, não a conversa): o resumo do turno sobrevive à remontagem do painel
const lastTurn = new Map();
/** Movimento reduzido (sistema ou preferência do app): a troca de lugar do campo acontece sem deslizar. */
const still = () => document.documentElement.dataset.motion === 'reduced' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Tempo e tokens do passo em curso, lidos da linha de status do terminal (chat-live.js): os mesmos números que o terminal mostra, ao vivo. */
function LiveMeta({ live, turnKey }) {
  const v = useSyncExternalStore(live.subscribe, live.get), t = liveText(v);
  useEffect(() => { if (t) { lastTurn.set(turnKey, v); if (lastTurn.size > 50) lastTurn.delete(lastTurn.keys().next().value); } }, [t, turnKey]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando o texto muda
  return t ? <span className="ch-live">{t}</span> : null;
}

/** A conversa de uma sessão, no lugar do corpo do terminal (que continua montado por trás: é ele que responde às perguntas iniciais da CLI). */
export default function ChatPane({ autonomous = false, session, stream, visible, onTerminal, dropped = null, options = null, live = NO_LIVE }) { // options: modelos/esforços da IA, só quando ela troca no meio da conversa
  const { chat, items, error, busy, actions } = useChat(session.id, { stream, active: visible });
  // o rascunho atravessa a troca de modelo: o terminal muda de id, o registro (recordId) não
  const carry = session.recordId ? `rec:${session.recordId}` : '', turnKey = session.recordId || session.id;
  const [draft, setText] = useState(() => { const c = carry ? getDraft(carry) : ''; if (c) { setDraft(carry, ''); if (!getDraft(session.id)) setDraft(session.id, c); } return getDraft(session.id); });
  const [attachments, setAttachments] = useState(() => { const c = carry ? getDraftAttachments(carry) : []; if (c.length) { setDraftAttachments(carry, []); if (!getDraftAttachments(session.id).length) setDraftAttachments(session.id, c); } return getDraftAttachments(session.id); });
  const { notify, terminals } = useStore();
  const write = useCallback((t) => { setDraft(session.id, t); setText(t); }, [session.id]);
  const writeAttachments = useCallback((list) => { setDraftAttachments(session.id, list); setAttachments(list); }, [session.id]);
  const [fail, setFail] = useState(''), [below, setBelow] = useState(false);
  const log = useRef(null), foot = useRef(null), footTop = useRef(null), stick = useRef(true), shown = useRef(new Set()), composer = useId();
  const blocks = useMemo(() => groupItems(items), [items]);
  const requests = chat?.requests ?? [], open = requests.filter((r) => r.status === 'open'), st = chatStatus(chat, session);
  const full = (chat ? chat.fullAccess : session.fullAccess) === true;

  // ações estáveis para os itens memorizados: a identidade não muda a cada busca
  const act = useRef(actions), toTerminal = useRef(onTerminal); act.current = actions; toTerminal.current = onTerminal;
  const goTerminal = useCallback(() => toTerminal.current?.(), []);
  const report = async (p) => { const e = await p; setFail(e ?? ''); };
  const itemActions = useMemo(() => ({ retry: (id) => act.current.retry(id), discard: (id) => act.current.discard(id), cancel: (id) => report(act.current.cancel(id)) }), []);

  // arquivo solto no painel: entra na lista de anexos do campo de mensagem (o chat nunca digita no terminal)
  const lastDrop = useRef(dropped?.n ?? 0);
  useEffect(() => {
    if (!dropped || dropped.n === lastDrop.current) return;
    lastDrop.current = dropped.n;
    const incoming = Array.isArray(dropped.paths) ? dropped.paths.map((p) => toAttachment(p)).filter(Boolean) : [];
    if (incoming.length) {
      writeAttachments(mergeAttachments(getDraftAttachments(session.id), incoming));
    } else if (dropped.text) {
      const cur = getDraft(session.id);
      write(`${cur}${cur && !/\s$/.test(cur) ? ' ' : ''}${dropped.text}`);
    }
    document.getElementById(composer)?.focus();
  }, [dropped, write, writeAttachments, session.id, composer]);

  // Rolagem: gruda no fim só se a pessoa já estava no fim; senão, avisa que há novidade. Pedido mais alto que a tela aparece pelo começo (o comando é lido antes dos botões).
  const toEnd = useCallback(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; stick.current = true; setBelow(false); }, []);
  const onScroll = () => { const el = log.current; if (!el || !el.clientHeight) return; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR; if (stick.current) setBelow(false); };
  const openKey = open.map((r) => r.id).join(',');
  useLayoutEffect(() => {
    const el = log.current; if (!el) return;
    const fresh = open.find((r) => !shown.current.has(r.id)); for (const r of open) shown.current.add(r.id);
    if (!stick.current) { setBelow(true); return; }
    toEnd();
    const card = fresh && [...el.querySelectorAll('[data-request]')].find((x) => x.dataset.request === fresh.id);
    if (card && card.offsetHeight > el.clientHeight) { el.scrollTop = Math.max(0, card.offsetTop - 8); stick.current = false; }
  }, [chat?.rev, items.length, openKey]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando a conversa muda
  useEffect(() => { // painel redimensionado ou reexibido: quem estava no fim continua no fim
    const el = log.current; if (!el || typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(() => { if (stick.current && el.clientHeight) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Conversa vazia: a saudação e o campo ficam no meio, como no começo; com a primeira mensagem o campo desce para o pé, deslizando (só transform, e nada com movimento reduzido)
  const empty = st.kind === 'empty' && !items.length;
  useLayoutEffect(() => {
    const el = foot.current; if (!el) return;
    const top = el.getBoundingClientRect().top, was = footTop.current; footTop.current = top;
    if (was === null || empty || Math.abs(was - top) < 24 || still() || typeof el.animate !== 'function') return;
    el.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }, [empty]);

  const send = (text) => { write(''); writeAttachments([]); setFail(''); stick.current = true; actions.send(text); };
  const off = st.kind === 'none' || st.kind === 'ended';
  const voice = useVoiceMode({ disabled: off || !visible, onError: (msg) => setFail(msg) });
  // a troca fecha este painel e abre outro (mesma conversa): o erro vai também para o aviso geral, que sobrevive ao painel
  const switchModel = async (c) => { if (carry && draft) setDraft(carry, draft); if (carry && attachments.length) setDraftAttachments(carry, attachments); setFail(''); const e = await actions.model(c); if (e) { if (carry && !/voltou com (o modelo|a permissão) anterior/.test(e)) setDraft(carry, ''); setFail(e); notify?.(e, 'error'); } if (e && carry && !/voltou com (o modelo|a permissão) anterior/.test(e)) setDraftAttachments(carry, []); }; // recusa: o painel fica e o rascunho com ele; falhou mas o agente voltou: o rascunho segue para o painel novo
  // Permissão: a mesma troca (o agente volta na MESMA conversa com o modo novo). Vale SÓ para esta conversa (decisão do usuário em 02/12): o padrão do workspace e as outras sessões não mudam
  const prov = terminals?.providers?.find((p) => p.id === (session.provider || 'claude')), modes = permsOf(prov);
  const perm = full ? 'bypass' : modes.some((m) => m.id === session.permission) ? session.permission : 'default';
  const free = st.kind === 'idle' || st.kind === 'error';
  const permBlocked = !options ? 'Esta IA não troca a permissão no meio da conversa: abra uma conversa nova.' : st.kind === 'empty' ? 'Mande a primeira mensagem antes de trocar a permissão.' : !free ? 'Espere o agente terminar (ou pare-o) para trocar a permissão.' : '';
  const switchPerm = async (permission, extra) => {
    if (busy) return 'Espere a troca em andamento terminar.'; // uma troca de cada vez (a ação ignoraria a segunda sem avisar)
    if (carry && draft) setDraft(carry, draft);
    if (carry && attachments.length) setDraftAttachments(carry, attachments);
    const e = await actions.model({ permission, ...extra });
    if (e) { if (carry && !/voltou com a permissão anterior/.test(e)) { setDraft(carry, ''); setDraftAttachments(carry, []); } if (/voltou com/.test(e)) notify?.(e, 'error'); return e; } // o erro aparece no próprio menu; se o painel foi trocado, também no aviso geral
    return '';
  };
  // Aviso curto para leitor de tela: o que o agente pede ou faz. A conversa em si não é lida a cada linha que chega.
  const say = open.length ? (open.length > 1 ? `O agente fez ${open.length} pedidos e espera a sua resposta.` : 'O agente fez um pedido e espera a sua resposta.')
    : st.kind === 'tool' || st.kind === 'thinking' ? 'O agente está trabalhando.' : st.kind === 'idle' && items.at(-1)?.kind === 'text' ? 'O agente respondeu.' : st.text;
  return (
    <div className="ch" data-state={st.kind}>
      <VoiceBanner voice={voice.voice} onStop={voice.stop} />
      {/* cabeçalho fino: a conversa, o modelo e a troca Chat | Terminal (só quando o painel está sozinho; na grade, o cabeçalho do painel já faz isso) */}
      <header className="ch-head">
        <span className="ch-head-t" title={session.title}>{session.title}</span>
        {chat?.model && <span className="ch-head-m">{modelName(chat.model, options)}</span>}
        <span className="ch-head-g" />
        <div className="ch-mode" role="group" aria-label="Ver esta sessão como">
          <span className="ch-mode-o on" aria-current="true"><Icon name="chat" size={13} />Chat</span>
          <button type="button" className="ch-mode-o" onClick={goTerminal} title="Ver esta conversa no terminal"><Icon name="terminal" size={13} />Terminal</button>
        </div>
      </header>
      <div className="ch-view">
        <div className="ch-log" ref={log} onScroll={onScroll} role="log" aria-live="off" aria-label={`Conversa com ${session.title}`} tabIndex={0}>
          <div className="ch-col">
            {chat?.hasMore && <p className="ch-notice">O começo da conversa não aparece aqui.</p>}
            {empty && <div className="ch-empty"><Birgona size={72} className="ch-empty-fig" /><h3>O que você quer fazer?</h3><p>Escreva como falaria com uma pessoa. O agente mostra aqui o que faz{full ? '.' : ' e pede a sua permissão quando precisar.'}</p></div>}
            {blocks.map((b) => (b.kind === 'tools' ? <ToolGroup key={b.id} tools={b.tools} /> : <Message key={b.id} it={b.item} actions={itemActions} onTerminal={goTerminal} />))}
            <AgentRequests sessionId={session.id} />
            {requests.map((r) => <RequestCard key={r.id} r={r} busy={busy === `req:${r.id}`} onAnswer={actions.answer} onTerminal={goTerminal} />)}
            {st.kind === 'idle' && !open.length && lastTurn.has(turnKey) && <p className="ch-turn">{turnText(lastTurn.get(turnKey))}</p>}
            {st.text && !(st.kind === 'needs_you' && open.length > 0) && (
              <div className={`ch-status k-${st.kind}`}>
                {st.kind === 'tool' || st.kind === 'thinking' ? <Birgona size={20} mood={st.kind === 'thinking' ? 'thinking' : 'working'} lookAt="center" className="ch-status-fig" />
                  : st.kind === 'error' ? <Birgona size={20} mood="error" lookAt="center" className="ch-status-fig err" /> : <StatusGlyph state={st.tone} size={14} />}
                <span>{st.text}</span>
                {(st.kind === 'tool' || st.kind === 'thinking') && <LiveMeta live={live} turnKey={turnKey} />}
                {TO_TERMINAL.includes(st.kind) && <button type="button" className="ch-link" onClick={goTerminal}>Ver no terminal</button>}
              </div>
            )}
          </div>
        </div>
        {below && <button type="button" className="btn ch-below" onClick={toEnd}><Icon name="chevronDown" size={12} />{open.length ? 'O agente espera você' : 'Novas mensagens'}</button>}
      </div>
      <span className="sr" role="status" aria-live="polite">{say}</span>
      <div className="ch-foot" ref={foot}>
        {error && <p className="ch-fail" role="status">{error.status === 404 ? 'Esta conversa não está mais disponível.' : 'Sem resposta do FORGE. Tentando de novo…'}</p>}
        {fail && <p className="ch-fail" role="alert">{fail}</p>}
        <Composer id={composer} value={draft} onChange={write} onSend={send} disabled={off} label={`Mensagem para ${session.title}`} placeholder={off ? st.text : 'Escreva para o agente…'}
          onStop={canStop(chat) && !off ? () => report(actions.stop()) : null} stopping={busy === 'stop'}
          attachments={attachments}
          onAttach={(items) => writeAttachments(mergeAttachments(getDraftAttachments(session.id), items))}
          onRemoveAttachment={(p) => writeAttachments(removeAttachment(getDraftAttachments(session.id), p))}
          voice={voice.voice}
          onToggleVoice={() => { setFail(''); voice.toggle(); }}
          tools={<>
            {/* um botão só para a IA: o modelo que a CLI de fato usa (lido da conversa) e o esforço; trocar só com o agente livre (o servidor confere de novo) */}
            <ModelSwitch model={chat?.model} effort={session.effort} options={options} provider={session.provider || 'claude'} providerLabel={session.providerLabel} switching={busy === 'model'} onSwitch={switchModel}
              canSwitch={st.kind === 'idle' || st.kind === 'error'} why={st.kind === 'empty' ? 'Mande a primeira mensagem antes de trocar o modelo.' : 'Espere o agente terminar (ou pare-o) para trocar o modelo.'} />
            <span className="ch-sep" aria-hidden="true" />
            {/* a permissão fica junto da IA: um botão só, que mostra o modo e troca (Maestro autônomo = acesso total, travado) */}
            <PermissionMenu value={perm} modes={modes} locked={autonomous} blocked={permBlocked} bypassAvailable={terminals?.bypassAvailable !== false} busy={busy === 'model'} onPick={switchPerm}
              where="esta conversa" scope="Vale só para esta conversa. Trocar reinicia o agente por alguns segundos; a conversa continua de onde parou." />
          </>} />
        <div className="ch-meta">
          <span className="ch-kbd">Enter envia · Shift+Enter quebra a linha</span>
        </div>
      </div>
    </div>
  );
}
