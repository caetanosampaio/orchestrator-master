import React from 'react';

/** Bloco do painel do bot (Permissões, Pastas, Rotinas, Uso): título, resumo à direita, ação opcional e o conteúdo. */
export default function Section({ title, summary = null, action = null, children, id }) {
  return (
    <section className="bt-sec" aria-labelledby={`${id}-h`}>
      <header><h3 id={`${id}-h`}>{title}</h3>{summary && <span className="bt-sec-sum">{summary}</span>}<span className="grow" />{action}</header>
      {children}
    </section>
  );
}
