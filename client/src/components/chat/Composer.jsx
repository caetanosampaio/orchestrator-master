import React, { useLayoutEffect, useRef, useState } from 'react';
import { attachmentsError, composeAttachmentMessage, extractAttachments } from '../../chat-attachments.js';
import { messageError } from '../../chat-view.js';
import { Icon } from '../ui.jsx';

// Logo depois de enviar, o botão redondo vira "Parar" no MESMO lugar: um clique duplo no enviar interromperia o agente que acabou de começar. Nesse intervalo o Parar não age.
const STOP_GUARD_MS = 1500;

/**
 * Campo de mensagem, no formato dos chats de IA: anexos e texto em cima e, embaixo, uma barra com anexar, ferramentas (`tools`), microfone e enviar/parar.
 * Enter envia, Shift+Enter quebra linha (e o Enter que confirma um acento ou ideograma não envia). Cresce com o texto, até um limite.
 */
export default function Composer({
  id, value, onChange, onSend, onStop = null, stopping = false, disabled = false, busy = false,
  label, placeholder, autoFocus = false, sendLabel = 'Enviar', tools = null,
  attachments = [], onAttach = null, onRemoveAttachment = null,
  voice = null, onToggleVoice = null,
}) {
  const ref = useRef(null), fileRef = useRef(null), sentAt = useRef(0), [error, setError] = useState('');
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, 240)}px`; }, [value]);
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const typed = !!value.trim(), canSend = typed || hasAttachments;
  const platform = typeof window !== 'undefined' ? window.forgeDesktop?.platform : undefined;
  const submit = () => {
    if (disabled || busy || !canSend) return;
    const payload = hasAttachments ? composeAttachmentMessage(value, attachments, platform) : value;
    const e = hasAttachments ? messageError(payload) : messageError(value);
    setError(e ?? '');
    if (!e) { sentAt.current = Date.now(); onSend(payload); ref.current?.focus(); } // o botão pode sumir (agente ocupado): o foco volta ao campo
  };
  const onPickFiles = (e) => {
    const files = e.target.files;
    if (!files?.length || !onAttach) { e.target.value = ''; return; }
    const desk = typeof window !== 'undefined' ? window.forgeDesktop : null;
    const res = extractAttachments(files, desk);
    e.target.value = '';
    if (res.items.length) onAttach(res.items);
    const msg = attachmentsError({ missingPathCount: res.missingPathCount, hasDesktop: res.hasDesktop, addedCount: res.items.length });
    if (msg) setError(msg);
    else if (res.items.length) setError('');
    ref.current?.focus();
  };
  const onKey = (e) => { if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return; e.preventDefault(); if (!e.repeat) submit(); };
  const sendTitle = onStop ? 'Pôr na fila: a mensagem vai assim que o agente puder ler (Enter)' : `${sendLabel} (Enter). Shift+Enter quebra a linha`;
  return (
    <div className="ch-compose">
      {error && <p id={`${id}-e`} className="ch-fail" role="alert">{error}</p>}
      <div className={`ch-box${disabled ? ' off' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); ref.current?.focus(); } }}>
        {hasAttachments && (
          <ul className="ch-files" aria-label="Arquivos anexados">
            {attachments.map((att) => (
              <li key={att.path} className="ch-file" title={att.path}>
                <Icon name={att.kind === 'image' ? 'image' : 'paperclip'} size={12} />
                <span className="ch-file-name">{att.name}</span>
                {onRemoveAttachment && (
                  <button type="button" className="ch-file-x" onClick={() => onRemoveAttachment(att.path)} aria-label={`Remover anexo ${att.name}`} title={`Remover ${att.name}`}>
                    <Icon name="close" size={11} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <textarea ref={ref} id={id} className="ch-input" rows={1} value={value} disabled={disabled} placeholder={placeholder} aria-label={label} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} autoFocus={autoFocus}
          onChange={(e) => { onChange(e.target.value); if (error) setError(''); }} onKeyDown={onKey} />
        <div className="ch-bar">
          <div className="ch-bar-l">
            {onAttach && (
              <>
                <input ref={fileRef} type="file" multiple className="sr" tabIndex={-1} aria-hidden="true" onChange={onPickFiles} />
                <button type="button" className="ch-tool-btn" onClick={() => fileRef.current?.click()} disabled={disabled} aria-label="Anexar documentos e fotos" title="Anexar documentos e fotos">
                  <Icon name="plus" size={14} />
                </button>
                {tools && <span className="ch-sep" aria-hidden="true" />}
              </>
            )}
            {tools}
          </div>
          {onToggleVoice && (
            <button type="button" className={`ch-tool-btn ch-mic${voice?.active ? ' on' : ''}${voice?.speaking ? ' speaking' : ''}`} onClick={onToggleVoice} disabled={disabled}
              aria-pressed={!!voice?.active} aria-label={voice?.active ? 'Desligar modo de voz' : 'Ligar modo de voz'} title={voice?.active ? 'Desligar modo de voz' : 'Modo de voz (captura local do microfone)'}>
              <Icon name="mic" size={14} />
            </button>
          )}
          {onStop && <button type="button" className="ch-round stop" onClick={() => { if (Date.now() - sentAt.current > STOP_GUARD_MS) onStop(); }} disabled={stopping} aria-label={stopping ? 'Parando…' : 'Parar'} title="Interrompe o que o agente está fazendo agora"><Icon name="stop" size={13} /></button>}
          {(!onStop || canSend) && <button type="button" className={`ch-round${canSend ? ' on' : ''}`} onClick={submit} disabled={disabled || busy || !canSend} aria-label={onStop ? 'Pôr na fila' : busy ? `${sendLabel}…` : sendLabel} title={sendTitle}><Icon name="send" size={14} /></button>}
        </div>
      </div>
    </div>
  );
}
