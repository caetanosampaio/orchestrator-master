import React, { useEffect } from 'react';
import { fmtTokens, SPEND_WINDOW_MS } from '../smith.js';
import { smithActions } from '../use-smith.js';

const MAX_ROWS = 4;

/** A barra de progresso do ferreiro: um traço fino e liso. `label` descreve o que ela mede. */
export function SmithBar({ value, label }) {
  const pct = Math.round(value * 100);
  return <div className="gm-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${value * 100}%` }} /></div>;
}

/**
 * O painel do clique no ferreiro (barra lateral): o nível, o total de tokens, o caminho até o próximo nível e os workspaces que mais estão gastando AGORA (os últimos 5 min,
 * medidos terminal a terminal), ao vivo. Enquanto aberto, relê o total a cada 5 s. Só o Claude Code informa tokens por terminal: workspace trabalhando só com outras IAs
 * aparece como "sem medição", nunca com um zero enganoso. `names` = Map(workspaceId -> nome).
 */
export default function SmithPanel({ g, names, onOpen }) {
  useEffect(() => { smithActions.refresh(); const t = setInterval(() => { if (!document.hidden) smithActions.refresh(); }, 5000); return () => clearInterval(t); }, []);
  const level = g.index + 1, rows = g.spend.filter((r) => names.has(r.id)).slice(0, MAX_ROWS), top = Math.max(1, ...rows.map((r) => r.recent)), busy = rows.some((r) => r.recent > 0 || r.working);
  return (
    <div id="fx-smith-info" className="fx-smith-pop" role="dialog" aria-label="Ferreiro: nível e tokens">
      <header className="sp-head"><span>{g.stage.label}</span><em>Nível {level}</em></header>
      <div className="sp-total"><b>{fmtTokens(g.total)}</b><span>tokens gastos</span></div>
      {g.next ? <div className="sp-next">
        <SmithBar value={g.progress} label={`Progresso até o nível ${level + 1} (${g.next.label})`} />
        <p><span>{Math.round(g.progress * 100)}%</span><span>faltam {fmtTokens(g.toNext)} para o nível {level + 1}</span></p>
      </div> : <p className="sp-max">Nível máximo</p>}
      <section className="sp-ws" aria-label="Workspaces que mais gastam">
        <h4><span>{busy ? 'Gastando agora' : 'Quem mais gastou'}</span>{busy && <em>últimos {Math.round(SPEND_WINDOW_MS / 60_000)} min</em>}</h4>
        {rows.length === 0 ? <p className="sp-empty">Nenhum terminal gastou tokens ainda.</p> : (
          <ul>
            {rows.map((r) => (
              <li key={r.id} className={r.working ? 'on' : ''}>
                <span className="sp-name" title={names.get(r.id)}><i aria-hidden="true" />{names.get(r.id)}{r.working && <span className="sr"> (trabalhando agora)</span>}</span>
                <span className="sp-val">{r.recent > 0 ? <b>+{fmtTokens(r.recent)}</b> : null}{r.measured ? <small title="Total dos terminais abertos deste workspace">{fmtTokens(r.total)}</small> : <small title="Esta IA não informa tokens por terminal">sem medição</small>}</span>
                <span className="sp-share" aria-hidden="true"><i style={{ width: `${(r.recent / top) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <button type="button" className="sp-more" onClick={onOpen}>Ver detalhes</button>
    </div>
  );
}
