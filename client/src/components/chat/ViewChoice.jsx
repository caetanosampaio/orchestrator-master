import React, { useId, useState } from 'react';
import { Birgona } from '../Birgona.jsx';
import { Icon } from '../ui.jsx';
import { ChatArt, TermArt } from './ModeArt.jsx';

const MODES = [
  { id: 'chat', icon: 'chat', title: 'Chat', Art: ChatArt, desc: 'Converse em linguagem comum: o agente faz, você acompanha e decide.',
    points: ['Aprova cada passo com um clique', 'Vê o que mudou em cada arquivo', 'Pede terminais e times na conversa'] },
  { id: 'terminal', icon: 'terminal', title: 'Terminal', Art: TermArt, desc: 'A linha de comando completa, para quem já tem experiência.',
    points: ['A CLI original de cada agente', 'Vários agentes lado a lado', 'Tokens e custo de cada terminal'] },
];

/** Os dois cartões, de mesmo peso e sem pré-marcação: na escolha do workspace e na tela inicial. `ai` = o agente padrão, que aparece nas miniaturas. */
export function ModeCards({ busy, onPick, ai, aiLabel }) {
  const uid = useId(), [chat, term] = MODES;
  const a11y = (m) => ({ 'aria-labelledby': `${uid}-${m.id}-t`, 'aria-describedby': `${uid}-${m.id}-d` });
  const inner = (m) => (
    <>
      <m.Art ai={ai} aiLabel={aiLabel} />
      <span className="vc-t" id={`${uid}-${m.id}-t`}><Icon name={m.icon} size={18} /><b>{m.title}</b></span>
      <span id={`${uid}-${m.id}-d`} className="vc-dd">
        <span className="vc-d">{m.desc}</span>
        <span className="vc-pts">{m.points.map((p) => <span key={p}><Icon name="check" size={13} />{p}</span>)}</span>
      </span>
      <span className="vc-go" aria-hidden="true">{busy === m.id ? 'Preparando…' : <>Usar o {m.title}<Icon name="chevronRight" size={13} /></>}</span>
    </>
  );
  return (
    <div className="vc-cards">
      <button type="button" className="vc-card" disabled={!!busy} {...a11y(chat)} onClick={() => onPick('chat')}>{inner(chat)}</button>
      <button type="button" className="vc-card" disabled={!!busy} {...a11y(term)} onClick={() => onPick('terminal')}>{inner(term)}</button>
    </div>
  );
}

/** A escolha do workspace, no meio da tela: dois cartões de mesmo peso, nenhum pré-marcado. Escolher grava e o workspace inteiro passa a funcionar assim; muda depois pelo menu dele. */
export default function ViewChoice({ name, onPick, children }) {
  const [busy, setBusy] = useState(null);
  const pick = async (id) => { if (busy) return; setBusy(id); try { await onPick(id); } finally { setBusy(null); } };
  return (
    <section className="vc" aria-labelledby="vc-t">
      <Birgona size={56} className="vc-fig" />
      <h2 id="vc-t">Como você quer trabalhar em {name}?</h2>
      <p className="vc-lead">A escolha vale para este workspace. As duas formas têm os mesmos agentes, times e permissões.</p>
      <ModeCards busy={busy} onPick={pick} />
      <p className="vc-foot">{busy ? 'Preparando o workspace…' : 'Para trocar depois, clique com o botão direito no workspace.'}</p>
      {children}
    </section>
  );
}
