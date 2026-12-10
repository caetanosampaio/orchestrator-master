import React from 'react';

/** Conteúdo de uma subtela do painel: a ação opcional (ex.: "+") no topo e o corpo. O título e o Voltar ficam no BotPanel. */
export default function Section({ action = null, children, id }) {
  return (
    <section className="bt-sub-body" id={id}>
      {action && <div className="bt-sub-act">{action}</div>}
      {children}
    </section>
  );
}
