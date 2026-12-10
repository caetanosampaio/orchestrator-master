import React, { useState } from 'react';
import { Icon } from '../ui.jsx';

/** Bloco do painel do bot (Permissões, Pastas, Rotinas, Uso): cabeçalho recolhível (título, resumo, seta), ação opcional e o conteúdo, que recolhe e expande com altura animada. */
export default function Section({ title, summary = null, action = null, children, id, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`bt-sec${open ? ' open' : ''}`} aria-labelledby={`${id}-h`}>
      <header>
        <h3 id={`${id}-h`}>
          <button type="button" className="bt-sec-t" aria-expanded={open} aria-controls={`${id}-b`} onClick={() => setOpen((o) => !o)}>
            <Icon name="chevronDown" size={16} /><span>{title}</span>{summary && <span className="bt-sec-sum" key={summary}>{summary}</span>}
          </button>
        </h3>
        <span className="grow" />{action}
      </header>
      <div className="bt-sec-body" id={`${id}-b`} inert={open ? undefined : ''}><div>{children}</div></div>
    </section>
  );
}
