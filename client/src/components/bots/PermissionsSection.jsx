import React, { useState } from 'react';
import { permissionPatch, permissionLabel } from '../../bots-view.js';
import Dialog from '../Dialog.jsx';
import Section from './Section.jsx';

const OPTS = [
  { id: 'ask', title: 'Pergunta antes', text: 'Pede a sua aprovação antes de agir fora da conversa: enviar mensagens, comprar, publicar.' },
  { id: 'full', title: 'Acesso completo', text: 'Age sem perguntar, dentro das permissões abaixo.' },
];

/** Permissões do bot. "Acesso completo" só vale depois de um diálogo que explica o risco (PATCH com acknowledgeFull). Voltar para "Pergunta antes" não pede nada. */
export default function PermissionsSection({ bot, onPatch }) {
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const cur = bot.permission === 'full' ? 'full' : 'ask';
  const apply = async (mode) => {
    setBusy(true); setErr('');
    try { await onPatch(permissionPatch(mode)); setAsk(false); } catch (e) { setErr(e?.message || 'Não foi possível salvar a permissão.'); } finally { setBusy(false); }
  };
  const choose = (id) => { if (id === cur || busy) return; if (id === 'full') { setErr(''); setAsk(true); } else apply('ask'); };
  return (
    <Section id="bt-perm" title="Permissões" summary={permissionLabel(cur)}>
      <div className="bt-opts" role="radiogroup" aria-label="Permissão do agente">
        {OPTS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={cur === o.id} className={`bt-opt${cur === o.id ? ' on' : ''}`} disabled={busy} onClick={() => choose(o.id)}>
            <span className="bt-radio" aria-hidden="true" /><span><b>{o.title}</b><small>{o.text}</small></span>
          </button>
        ))}
      </div>
      {err && !ask && <p className="bt-err" role="alert">{err}</p>}
      {ask && (
        <Dialog title="Dar acesso completo?" size="sm" id="bt-full" onClose={() => { if (!busy) setAsk(false); }}>
          <p className="bt-warn">Com o acesso completo, <b>{bot.name}</b> passa a agir <b>sem perguntar antes</b>. Isso inclui:</p>
          <ul className="bt-warn-list">
            <li>enviar mensagens em seu nome;</li>
            <li>navegar e usar contas em que você estiver logado;</li>
            <li>criar, alterar e apagar arquivos nas pastas liberadas para ele.</li>
          </ul>
          <p className="bt-warn">Só libere se você confia nas instruções do agente. Você pode voltar para “Pergunta antes” quando quiser.</p>
          {err && <p className="bt-err" role="alert">{err}</p>}
          <div className="bt-actions">
            <button type="button" className="btn ghost" onClick={() => setAsk(false)} disabled={busy} data-autofocus>Cancelar</button>
            <button type="button" className="btn danger" onClick={() => apply('full')} disabled={busy}>{busy ? 'Salvando…' : 'Dar acesso completo'}</button>
          </div>
        </Dialog>
      )}
    </Section>
  );
}
