import React, { useLayoutEffect, useRef, useState } from 'react';
import { messageError } from '../../chat-view.js';
import { Icon } from '../ui.jsx';

// Logo depois de enviar, o botão redondo vira "Parar" no MESMO lugar: um clique duplo no enviar interromperia o agente que acabou de começar. Nesse intervalo o Parar não age.
const STOP_GUARD_MS = 1500;

/**
 * Campo de mensagem, no formato dos chats de IA: o texto em cima e, embaixo, uma barra com o que vai junto (`tools`, à esquerda) e o botão redondo de enviar ou parar.
 * Enter envia, Shift+Enter quebra linha (e o Enter que confirma um acento ou ideograma não envia). Cresce com o texto, até um limite.
 */
export default function Composer({ id, value, onChange, onSend, onStop = null, stopping = false, disabled = false, busy = false, label, placeholder, autoFocus = false, sendLabel = 'Enviar', tools = null }) {
  const ref = useRef(null), sentAt = useRef(0), [error, setError] = useState('');
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, 240)}px`; }, [value]);
  const typed = !!value.trim();
  const submit = () => {
    if (disabled || busy || !typed) return;
    const e = messageError(value); setError(e ?? '');
    if (!e) { sentAt.current = Date.now(); onSend(value); ref.current?.focus(); } // o botão pode sumir (agente ocupado): o foco volta ao campo
  };
  const onKey = (e) => { if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return; e.preventDefault(); if (!e.repeat) submit(); };
  const sendTitle = onStop ? 'Pôr na fila: a mensagem vai assim que o agente puder ler (Enter)' : `${sendLabel} (Enter). Shift+Enter quebra a linha`;
  return (
    <div className="ch-compose">
      {error && <p id={`${id}-e`} className="ch-fail" role="alert">{error}</p>}
      <div className={`ch-box${disabled ? ' off' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); ref.current?.focus(); } }}>
        <textarea ref={ref} id={id} className="ch-input" rows={1} value={value} disabled={disabled} placeholder={placeholder} aria-label={label} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} autoFocus={autoFocus}
          onChange={(e) => { onChange(e.target.value); if (error) setError(''); }} onKeyDown={onKey} />
        <div className="ch-bar">
          <div className="ch-bar-l">{tools}</div>
          {onStop && <button type="button" className="ch-round stop" onClick={() => { if (Date.now() - sentAt.current > STOP_GUARD_MS) onStop(); }} disabled={stopping} aria-label={stopping ? 'Parando…' : 'Parar'} title="Interrompe o que o agente está fazendo agora"><Icon name="stop" size={13} /></button>}
          {(!onStop || typed) && <button type="button" className={`ch-round${typed ? ' on' : ''}`} onClick={submit} disabled={disabled || busy || !typed} aria-label={onStop ? 'Pôr na fila' : busy ? `${sendLabel}…` : sendLabel} title={sendTitle}><Icon name="send" size={14} /></button>}
        </div>
      </div>
    </div>
  );
}
