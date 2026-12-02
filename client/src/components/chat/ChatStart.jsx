import React, { useId, useState } from 'react';
import { effortName, modelName } from '../../chat-view.js';
import { getDraft, setDraft } from '../../use-chat.js';
import ProviderLogo from '../ProviderLogo.jsx';
import { Icon } from '../ui.jsx';
import Composer from './Composer.jsx';

/** Pontos de partida: preenchem o campo (nunca enviam sozinhos), para a pessoa ajustar e mandar. */
/** Modelo e esforço escolhidos por workspace, enquanto o FORGE está aberto ('' = padrão da CLI). */
const picks = new Map();

const IDEAS = [
  { icon: 'book', text: 'Explique como este projeto está organizado' },
  { icon: 'search', text: 'Encontre e corrija um bug: ' },
  { icon: 'checkCircle', text: 'Escreva testes para o que mudou por último' },
  { icon: 'pencil', text: 'Crie uma página nova: ' },
];

/**
 * Começo de um workspace em modo chat, sem sessões, como nos chats de IA: a saudação e as sugestões no meio, e o campo fixo embaixo.
 * `onStart(texto)` devolve true quando a conversa abriu; senão o texto fica no campo.
 */
export default function ChatStart({ wsId, name, busy, room, aiId = null, aiLabel, permLabel = '', full = false, autonomous = false, noChat = '', alt = null, options = null, onStart, onManageTeams, onOptions, children }) {
  const key = `start:${wsId}`, id = useId();
  const [text, setText] = useState(() => getDraft(key));
  const write = (t) => { setDraft(key, t); setText(t); };
  const [useAlt, setUseAlt] = useState(false), ai = noChat && useAlt && alt ? alt : null;
  const [pick, setPickState] = useState(() => picks.get(wsId) ?? { model: '', effort: '' });
  const setPick = (p) => { const next = { ...pick, ...p }; picks.set(wsId, next); setPickState(next); };
  const opts = ai ? null : options; // as listas são da IA padrão; com a alternativa, vale o padrão dela
  const chosen = { model: opts?.models?.some((m) => m.id === pick.model) ? pick.model : '', effort: opts?.efforts?.some((e) => e.id === pick.effort) ? pick.effort : '' };
  const send = async (t) => { if (await onStart(t, ai?.id, chosen)) write(''); };
  const idea = (t) => { const cur = getDraft(key).trim(); t = cur ? `${cur} ${t}` : t; write(t); requestAnimationFrame(() => { const el = document.getElementById(id); if (el) { el.focus(); el.setSelectionRange(t.length, t.length); } }); };
  const who = ai ?? (aiLabel ? { id: aiId, label: aiLabel } : null); // o aviso de acesso total vale para qualquer IA: o autônomo liga em toda sessão nova
  return (
    <div className="ch-start">
      <div className="ch-hero">
        <h3>O que você quer fazer em {name}?</h3>
        <p>Escreva como falaria com uma pessoa. O agente trabalha no projeto e mostra aqui cada passo{full ? '.' : ', pedindo a sua permissão quando precisar.'}</p>
        <div className="ch-ideas">
          {IDEAS.map((x) => <button key={x.text} type="button" className="ch-idea" disabled={room <= 0} onClick={() => idea(x.text)}><Icon name={x.icon} size={14} /><span>{x.text.replace(/: $/, '')}</span></button>)}
        </div>
        {children}
      </div>
      <div className="ch-dock">
        {noChat && !ai && <p className="ch-nochat" role="status">{noChat}, a sua IA padrão, ainda não tem chat no FORGE: a sessão abre como terminal. {alt && <button type="button" className="ch-link" onClick={() => setUseAlt(true)}>Conversar com {alt.label}</button>}</p>}
        <Composer id={id} value={text} onChange={write} onSend={send} busy={busy} disabled={room <= 0} label={`O que você quer fazer em ${name}?`} sendLabel={busy ? 'Abrindo' : 'Começar'} autoFocus
          placeholder={room <= 0 ? 'Limite de sessões atingido. Encerre uma para começar outra.' : 'Peça qualquer coisa: criar, corrigir, explicar…'}
          tools={<>{who && <span className="ch-who">{who.id && <ProviderLogo id={who.id} size={13} />}{who.label}{permLabel && !ai && <small>· {permLabel}</small>}</span>}
          {opts && <>
            {opts.models.length > 0 && <label className="ch-pick" title="Modelo desta conversa. Padrão = o que a CLI usa sem escolha."><span className="sr">Modelo</span><select value={chosen.model} onChange={(e) => setPick({ model: e.target.value })}><option value="">Modelo padrão</option>{opts.models.map((m) => <option key={m.id} value={m.id}>{modelName(m.id, opts)}</option>)}</select><Icon name="chevronDown" size={11} /></label>}
            {opts.efforts.length > 0 && <label className="ch-pick" title="Quanto o agente pensa antes de agir: mais esforço, respostas mais cuidadosas e mais lentas (e mais uso da conta)."><span className="sr">Esforço</span><select value={chosen.effort} onChange={(e) => setPick({ effort: e.target.value })}><option value="">Esforço padrão</option>{opts.efforts.map((x) => <option key={x.id} value={x.id}>Esforço {effortName(x.id, opts).toLowerCase()}</option>)}</select><Icon name="chevronDown" size={11} /></label>}
          </>}</>} />
        <div className="ch-meta">
          {full ? <span className="ch-full"><span className="fx-chip warn">acesso total</span><span>O agente age sem pedir a sua permissão.</span>{autonomous ? <a className="ch-link" href="#/settings/orquestracao">Mudar</a> : <button type="button" className="ch-link" onClick={onOptions}>Mudar</button>}</span> : <span className="ch-kbd">Enter envia · Shift+Enter quebra a linha</span>}
          <span className="ch-meta-r">
            <button type="button" className="ch-link" onClick={onManageTeams}>Usar um time</button>
            <button type="button" className="ch-link" onClick={onOptions}>Permissões e opções</button>
          </span>
        </div>
      </div>
    </div>
  );
}
