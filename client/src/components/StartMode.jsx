import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { logoSvg } from '../forge-logo.mjs';
import { ModeCards } from './chat/ViewChoice.jsx';

const LOGO = logoSvg({ variant: 'mark', ink: 'currentColor', stroke: 3 });
/** Primeira tela dentro do FORGE, uma vez só: como os workspaces abrem, Chat ou Terminal. Nada vem pré-marcado; dá para decidir em cada workspace, e tudo muda depois em Configurações. */
export default function StartMode() {
  const { terminals } = useStore(), [prefs, setPref] = usePrefs();
  const [busy, setBusy] = useState(null), box = useRef(null);
  const ai = (terminals?.providers ?? []).find((p) => p.id === prefs.provider);
  useEffect(() => { box.current?.focus(); }, []);
  const pick = (v) => { if (busy) return; setBusy(v); setPref('view', v); };
  const onKey = (e) => { // diálogo: o Tab não sai dele
    if (e.key !== 'Tab') return; const items = [...box.current.querySelectorAll('button')], a = items[0], z = items.at(-1);
    if (e.shiftKey && (document.activeElement === a || document.activeElement === box.current)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  return (
    <div className="fx-start" role="dialog" aria-modal="true" aria-labelledby="sm-t" ref={box} tabIndex={-1} onKeyDown={onKey}>
      <section className="vc">
        <span className="fx-start-logo" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGO }} />
        <h2 id="sm-t">Como você quer trabalhar no Forge?</h2>
        <p className="vc-lead">Os workspaces vão abrir assim{ai ? <>, com <b>{ai.label}</b> como agente padrão</> : ''}. Nas duas formas dá para abrir terminais, conversas e times quando quiser.</p>
        <ModeCards busy={busy} onPick={pick} ai={ai?.id} aiLabel={ai?.label} />
        <button type="button" className="ch-link" onClick={() => pick('ask')}>Prefiro decidir em cada workspace</button>
        <p className="vc-foot">Para mudar depois: Configurações, em Preferências gerais, ou o botão direito em um workspace.</p>
      </section>
    </div>
  );
}
