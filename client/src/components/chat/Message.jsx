import React, { memo } from 'react';
import { errorInfo, proseText } from '../../chat-view.js';
import StatusGlyph from '../StatusGlyph.jsx';
import { Icon } from '../ui.jsx';
import Markdown from './Markdown.jsx';

const USER_STATUS = { sent: 'Entregue ao agente…', sending: 'Enviando…', queued: 'Na fila: vai assim que o agente puder ler', unconfirmed: 'Enviada, sem confirmação do agente' };

function User({ it, actions }) {
  const failed = it.status === 'failed', note = failed ? `Não foi enviada: ${it.error}` : USER_STATUS[it.status];
  return (
    <div className={`ch-user${it.source === 'maestro' || it.source === 'report' ? ' maestro' : ''}${it.status === 'queued' || it.status === 'sending' ? ' wait' : ''}`}>
      {it.source === 'report' ? <span className="ch-from">Relatório de {it.from}</span> : it.source === 'maestro' ? <span className="ch-from">Pedido do Maestro</span> : <span className="sr">Você: </span>}
      <p>{proseText(it.text)}</p>
      {it.truncated && <p className="ch-note">A mensagem é longa e aparece cortada aqui.</p>}
      {note && (
        <div className={`ch-user-s${failed ? ' err' : ''}`} role={failed ? 'alert' : undefined}>
          <span>{note}</span>
          {it.status === 'queued' && !it.clientId && <button type="button" className="ch-link" onClick={() => actions.cancel(it.id)}>Cancelar</button>}
          {it.status === 'unconfirmed' && !it.clientId && <button type="button" className="ch-link" title="Tira a mensagem da fila. Se o texto ficou parado no campo do terminal, ele continua lá." onClick={() => actions.cancel(it.id)}>Descartar</button>}
          {failed && <><button type="button" className="ch-link" onClick={() => actions.retry(it.clientId)}>Tentar de novo</button><button type="button" className="ch-link" onClick={() => actions.discard(it.clientId)}>Descartar</button></>}
        </div>
      )}
    </div>
  );
}
function ErrorItem({ it, onTerminal }) {
  const e = errorInfo(it.code);
  return (
    <div className="ch-err">
      <Icon name="alertCircle" size={16} />
      <div>
        <b>{e.title}</b><p>{e.hint}</p>{it.text && <p className="ch-note">{proseText(it.text)}</p>}
        <div className="ch-links">{e.link && <a className="ch-link" href={`#/settings/${e.link}`}>Abrir as contas</a>}<button type="button" className="ch-link" onClick={onTerminal}>Ver no terminal</button></div>
      </div>
    </div>
  );
}
/** Um item da conversa que não é ferramenta: mensagem, texto da IA, aviso ou erro. */
export default memo(function Message({ it, actions, onTerminal }) {
  if (it.kind === 'user') return <User it={it} actions={actions} />;
  if (it.kind === 'text') return <div className="ch-ai"><span className="sr">Agente: </span><Markdown text={it.text} truncated={it.truncated === true} /></div>;
  if (it.kind === 'notice') return <p className="ch-notice"><StatusGlyph state="exited" size={12} />{proseText(it.text)}</p>;
  if (it.kind === 'error') return <ErrorItem it={it} onTerminal={onTerminal} />;
  return null;
});
