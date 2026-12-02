import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { canStop, chatStatus, groupItems } from '../../chat-view.js';
import { getDraft, setDraft, useChat } from '../../use-chat.js';
import { useStore } from '../../store.jsx';
import ProviderLogo from '../ProviderLogo.jsx';
import StatusGlyph from '../StatusGlyph.jsx';
import { Icon } from '../ui.jsx';
import AgentRequests from './AgentRequests.jsx';
import Composer from './Composer.jsx';
import Message from './Message.jsx';
import ModelSwitch from './ModelSwitch.jsx';
import RequestCard from './RequestCard.jsx';
import ToolGroup from './ToolGroup.jsx';

const NEAR = 48; // px do fim que ainda contam como "estava no fim"
const TO_TERMINAL = ['none', 'unreadable', 'needs_you', 'error', 'unknown'];

/** A conversa de uma sessão, no lugar do corpo do terminal (que continua montado por trás: é ele que responde às perguntas iniciais da CLI). */
export default function ChatPane({ autonomous = false, session, stream, visible, onTerminal, dropped = null, options = null }) { // options: modelos/esforços da IA, só quando ela troca no meio da conversa
  const { chat, items, error, busy, actions } = useChat(session.id, { stream, active: visible });
  // o rascunho atravessa a troca de modelo: o terminal muda de id, o registro (recordId) não
  const carry = session.recordId ? `rec:${session.recordId}` : '';
  const [draft, setText] = useState(() => { const c = carry ? getDraft(carry) : ''; if (c) { setDraft(carry, ''); if (!getDraft(session.id)) setDraft(session.id, c); } return getDraft(session.id); });
  const { notify } = useStore();
  const write = useCallback((t) => { setDraft(session.id, t); setText(t); }, [session.id]);
  const [fail, setFail] = useState(''), [below, setBelow] = useState(false);
  const log = useRef(null), stick = useRef(true), shown = useRef(new Set()), composer = useId();
  const blocks = useMemo(() => groupItems(items), [items]);
  const requests = chat?.requests ?? [], open = requests.filter((r) => r.status === 'open'), st = chatStatus(chat, session);
  const full = (chat ? chat.fullAccess : session.fullAccess) === true;

  // ações estáveis para os itens memorizados: a identidade não muda a cada busca
  const act = useRef(actions), toTerminal = useRef(onTerminal); act.current = actions; toTerminal.current = onTerminal;
  const goTerminal = useCallback(() => toTerminal.current?.(), []);
  const report = async (p) => { const e = await p; setFail(e ?? ''); };
  const itemActions = useMemo(() => ({ retry: (id) => act.current.retry(id), discard: (id) => act.current.discard(id), cancel: (id) => report(act.current.cancel(id)) }), []);

  // arquivo solto no painel: o caminho entra no campo de mensagem (o chat nunca digita no terminal)
  const lastDrop = useRef(dropped?.n ?? 0);
  useEffect(() => {
    if (!dropped || dropped.n === lastDrop.current) return;
    lastDrop.current = dropped.n;
    const cur = getDraft(session.id);
    write(`${cur}${cur && !/\s$/.test(cur) ? ' ' : ''}${dropped.text}`); document.getElementById(composer)?.focus();
  }, [dropped, write, session.id, composer]);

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

  const send = (text) => { write(''); setFail(''); stick.current = true; actions.send(text); };
  const off = st.kind === 'none' || st.kind === 'ended';
  // a troca fecha este painel e abre outro (mesma conversa): o erro vai também para o aviso geral, que sobrevive ao painel
  const switchModel = async (c) => { if (carry && draft) setDraft(carry, draft); setFail(''); const e = await actions.model(c); if (e) { if (carry && !/voltou com o modelo anterior/.test(e)) setDraft(carry, ''); setFail(e); notify?.(e, 'error'); } }; // recusa: o painel fica e o rascunho com ele; falhou mas o agente voltou: o rascunho segue para o painel novo
  // Aviso curto para leitor de tela: o que o agente pede ou faz. A conversa em si não é lida a cada linha que chega.
  const say = open.length ? (open.length > 1 ? `O agente fez ${open.length} pedidos e espera a sua resposta.` : 'O agente fez um pedido e espera a sua resposta.')
    : st.kind === 'tool' || st.kind === 'thinking' ? 'O agente está trabalhando.' : st.kind === 'idle' && items.at(-1)?.kind === 'text' ? 'O agente respondeu.' : st.text;
  return (
    <div className="ch" data-state={st.kind}>
      <div className="ch-view">
        <div className="ch-log" ref={log} onScroll={onScroll} role="log" aria-live="off" aria-label={`Conversa com ${session.title}`} tabIndex={0}>
          <div className="ch-col">
            {chat?.hasMore && <p className="ch-notice">O começo da conversa não aparece aqui.</p>}
            {st.kind === 'empty' && !items.length && <div className="ch-empty"><h3>O que você quer fazer?</h3><p>Escreva como falaria com uma pessoa. O agente mostra aqui o que faz{full ? '.' : ' e pede a sua permissão quando precisar.'}</p></div>}
            {blocks.map((b) => (b.kind === 'tools' ? <ToolGroup key={b.id} tools={b.tools} /> : <Message key={b.id} it={b.item} actions={itemActions} onTerminal={goTerminal} />))}
            <AgentRequests sessionId={session.id} />
            {requests.map((r) => <RequestCard key={r.id} r={r} busy={busy === `req:${r.id}`} onAnswer={actions.answer} onTerminal={goTerminal} />)}
            {st.text && !(st.kind === 'needs_you' && open.length > 0) && (
              <div className={`ch-status k-${st.kind}`}>
                <StatusGlyph state={st.tone} size={14} /><span>{st.text}</span>
                {TO_TERMINAL.includes(st.kind) && <button type="button" className="ch-link" onClick={goTerminal}>Ver no terminal</button>}
              </div>
            )}
          </div>
        </div>
        {below && <button type="button" className="btn ch-below" onClick={toEnd}><Icon name="chevronDown" size={12} />{open.length ? 'O agente espera você' : 'Novas mensagens'}</button>}
      </div>
      <span className="sr" role="status" aria-live="polite">{say}</span>
      <div className="ch-foot">
        {error && <p className="ch-fail" role="status">{error.status === 404 ? 'Esta conversa não está mais disponível.' : 'Sem resposta do FORGE. Tentando de novo…'}</p>}
        {fail && <p className="ch-fail" role="alert">{fail}</p>}
        <Composer id={composer} value={draft} onChange={write} onSend={send} disabled={off} label={`Mensagem para ${session.title}`} placeholder={off ? st.text : 'Escreva para o agente…'}
          onStop={canStop(chat) && !off ? () => report(actions.stop()) : null} stopping={busy === 'stop'}
          tools={<>
            <span className="ch-who"><ProviderLogo id={session.provider || 'claude'} size={13} />{session.providerLabel || 'Agente'}</span>
            {/* o modelo é o que a CLI de fato usa (lido da conversa); trocar só com o agente livre (o servidor confere de novo) */}
            <ModelSwitch model={chat?.model} effort={session.effort} options={options} switching={busy === 'model'} onSwitch={switchModel}
              canSwitch={st.kind === 'idle' || st.kind === 'error'} why={st.kind === 'empty' ? 'Mande a primeira mensagem antes de trocar o modelo.' : 'Espere o agente terminar (ou pare-o) para trocar o modelo.'} />
          </>} />
        <div className="ch-meta">
          {full && <div className="ch-full"><span className="fx-chip warn">acesso total</span><span>O agente age sem pedir a sua permissão.</span>{autonomous && <a className="ch-link" href="#/settings/orquestracao">Mudar em Orquestração</a>}</div>}
          {!full && <span className="ch-kbd">Enter envia · Shift+Enter quebra a linha</span>}
          <button type="button" className="ch-link" onClick={goTerminal}>Ver no terminal</button>
        </div>
      </div>
    </div>
  );
}
