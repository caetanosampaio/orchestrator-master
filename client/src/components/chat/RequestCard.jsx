import React, { useEffect, useId, useRef, useState } from 'react';
import { buildAnswers, canApprove, proseText } from '../../chat-view.js';
import StatusGlyph from '../StatusGlyph.jsx';
import Literal from './Literal.jsx';
import Markdown from './Markdown.jsx';

const ARM_MS = 500;
/** Enter NUNCA aprova: o cartão pode aparecer enquanto se digita. Nos botões que decidem valem o clique e a barra de espaço. */
const noEnter = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } };
/** Botão que decide. Nasce inativo por um instante: o cartão surge sob o ponteiro, e um clique que já estava a caminho não pode virar resposta. */
function Decide({ kind = '', armed, onClick, children, ...p }) {
  return <button type="button" className={`btn ${kind}`} aria-disabled={!armed || undefined} onKeyDown={noEnter} onClick={() => { if (armed) onClick(); }} {...p}>{children}</button>;
}
const TITLE = { permission: 'O agente pede a sua permissão', question: 'O agente tem uma pergunta', plan: 'O agente apresentou um plano', unknown: 'O agente espera uma resposta' };

/** Permissão e plano: o que será feito, na íntegra, e a decisão. */
function Permission({ r, armed, busy, send, onTerminal }) {
  const [why, setWhy] = useState(false), [msg, setMsg] = useState('');
  const ok = canApprove(r), plan = r.kind === 'plan', hint = useId(), field = useRef(null);
  const deny = () => send({ decision: 'deny', ...(msg.trim() ? { message: msg.trim() } : {}) });
  return (
    <>
      {plan ? <div className="ch-plan"><Markdown text={r.plan ?? ''} /></div> : (
        <>
          {r.label && <p className="ch-req-l">{proseText(r.label)}</p>}
          {r.subject && <Literal as="pre" text={r.subject} className="ch-subject" aria-label="O que será feito, na íntegra" />}
          {r.detail && <details className="ch-req-d" open={r.mustSee === true || undefined}><summary>{r.mustSee ? 'O que vai ser escrito' : 'Ver detalhes'}</summary><Literal as="pre" text={r.detail} className="ch-detail" tabIndex={0} /></details>}
        </>
      )}
      {!ok && <p className="ch-note">O texto não cabe inteiro aqui. Por segurança, só dá para não permitir ou ver no terminal.</p>}
      {why && (
        <label className="ch-why">{plan ? 'O que deve mudar?' : 'Por quê? (opcional; o agente recebe este texto)'}
          <textarea ref={field} rows={2} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </label>
      )}
      <div className="ch-acts">
        {ok && !why && <Decide kind="primary" armed={armed} disabled={busy} aria-describedby={hint} onClick={() => send({ decision: 'allow' })}>{plan ? 'Aprovar o plano' : 'Permitir uma vez'}</Decide>}
        {ok && !why && !plan && r.canAllowSession === true && r.sessionText && <Decide armed={armed} disabled={busy} aria-describedby={hint} onClick={() => send({ decision: 'allow_session' })}>{proseText(r.sessionText)}</Decide>}
        {why
          ? <Decide kind="danger" armed={armed} disabled={busy} onClick={deny}>{plan ? 'Pedir mudanças' : 'Não permitir'}</Decide>
          : <Decide armed={armed} disabled={busy} onClick={() => { setWhy(true); requestAnimationFrame(() => { field.current?.focus({ preventScroll: true }); field.current?.closest('.ch-req')?.scrollIntoView({ block: 'end' }); }); }}>{plan ? 'Pedir mudanças' : 'Não permitir'}</Decide>}
        {why && <button type="button" className="btn quiet" onClick={() => setWhy(false)}>Voltar</button>}
        <button type="button" className="btn quiet" onClick={onTerminal}>Ver no terminal</button>
      </div>
      {ok && <span id={hint} className="sr">Pelo teclado, use a barra de espaço.</span>}
    </>
  );
}
const BLANK = { picked: [], otherOn: false, other: '' };
function Question({ r, armed, busy, send, onTerminal }) {
  const [draft, setDraft] = useState({}), name = useId();
  const set = (i, patch) => setDraft((d) => ({ ...d, [i]: { ...BLANK, ...d[i], ...patch } }));
  const body = buildAnswers(r.questions, draft);
  return (
    <>
      {(r.questions ?? []).map((q, i) => {
        const d = draft[i] ?? BLANK, type = q.multiSelect ? 'checkbox' : 'radio';
        const pick = (k) => set(i, q.multiSelect ? { picked: d.picked.includes(k) ? d.picked.filter((x) => x !== k) : [...d.picked, k] } : { picked: [k], otherOn: false });
        return (
          <fieldset key={i} className="ch-q">
            <legend>{q.header && <span className="ch-q-h">{proseText(q.header)}</span>}{proseText(q.question)}{q.multiSelect && <span className="ch-note"> (pode marcar mais de uma)</span>}</legend>
            {(q.options ?? []).map((o, k) => (
              <label key={k} className="ch-opt"><input type={type} name={`${name}-${i}`} checked={d.picked.includes(k)} onChange={() => pick(k)} /><span><b>{proseText(o.label)}</b>{o.description && <small>{proseText(o.description)}</small>}</span></label>
            ))}
            <label className="ch-opt"><input type={type} name={`${name}-${i}`} checked={d.otherOn} onChange={(e) => set(i, q.multiSelect ? { otherOn: e.target.checked } : { otherOn: true, picked: [] })} /><span><b>Outra resposta</b></span></label>
            {d.otherOn && <input type="text" className="ch-other" maxLength={2000} value={d.other} aria-label={`Sua resposta para: ${q.question}`} placeholder="Escreva a sua resposta" onKeyDown={noEnter} onChange={(e) => set(i, { other: e.target.value })} />}
          </fieldset>
        );
      })}
      <div className="ch-acts">
        <Decide kind="primary" armed={armed} disabled={busy || !body} onClick={() => send({ answers: body })}>Responder</Decide>
        <button type="button" className="btn quiet" onClick={onTerminal}>Ver no terminal</button>
      </div>
    </>
  );
}
/** Pedido do agente. Nunca rouba o foco (quem está digitando continua digitando); o leitor de tela fica sabendo pelo aviso do ChatPane. */
export default function RequestCard({ r, busy, onAnswer, onTerminal }) {
  const id = useId(), [armed, setArmed] = useState(false), [error, setError] = useState('');
  useEffect(() => { const t = setTimeout(() => setArmed(true), ARM_MS); return () => clearTimeout(t); }, []);
  const send = async (body) => { setError(''); const e = await onAnswer(r.id, body); if (e) setError(e); };
  const sent = r.status !== 'open', kind = ['permission', 'plan', 'question'].includes(r.kind) ? r.kind : 'unknown';
  const common = { r, armed, busy, send, onTerminal };
  return (
    <section className="ch-req" aria-labelledby={id} data-request={r.id}>
      <h3 id={id}><StatusGlyph state={sent ? 'working' : 'waiting'} size={14} />{TITLE[kind]}</h3>
      {sent && <p className="ch-note" role="status">Resposta enviada. Esperando o agente continuar…</p>}
      {!sent && kind === 'question' && <Question {...common} />}
      {!sent && (kind === 'permission' || kind === 'plan') && <Permission {...common} />}
      {!sent && kind === 'unknown' && <><p>Esta resposta só pode ser dada no terminal.</p><div className="ch-acts"><button type="button" className="btn" onClick={onTerminal}>Ver no terminal</button></div></>}
      {error && <p className="ch-fail" role="alert">{error}</p>}
    </section>
  );
}
