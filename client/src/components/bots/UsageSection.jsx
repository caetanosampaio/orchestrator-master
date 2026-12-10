import React, { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { formatTokens, usageRows, usageBars, usageEmpty } from '../../bots-view.js';
import { effortName, modelName } from '../../chat-view.js';
import { aiShortName } from '../../provider-catalog.js';
import Section from './Section.jsx';

/** Uso do agente: tokens de entrada e saída (como o terminal mostra, sem cache), execuções e a tabela por IA, modelo e esforço. O resumo vem no bot; o detalhe, de /api/bots/:id/usage. */
export default function UsageSection({ bot }) {
  const [full, setFull] = useState(null), [err, setErr] = useState('');
  const sum = bot.usage ?? null, key = `${sum?.inputTokens}|${sum?.outputTokens}|${sum?.runs}`;
  useEffect(() => {
    let off = false;
    api.get(`/api/bots/${bot.id}/usage`).then((d) => { if (!off) { setFull(d?.usage ?? null); setErr(''); } }).catch((e) => { if (!off) setErr(e?.message || 'Não foi possível carregar o uso.'); });
    return () => { off = true; };
  }, [bot.id, key]);
  const u = full ?? sum, rows = usageBars(usageRows(full));
  return (
    <Section id="bt-use">
      {usageEmpty(u) ? <p className="bt-note-s">Ainda sem uso.</p> : (
        <>
          <dl className="bt-stats">
            <div><dt>Entrada</dt><dd>{formatTokens(u.inputTokens)}</dd></div>
            <div><dt>Saída</dt><dd>{formatTokens(u.outputTokens)}</dd></div>
            <div><dt>Execuções</dt><dd>{u.runs || 0}</dd></div>
          </dl>
          {rows.length > 0 && (
            <ul className="bt-bars" aria-label="Uso por IA, modelo e esforço">
              {rows.map((r, i) => (
                <li key={i}>
                  <span className="bt-bars-h"><b>{[aiShortName(r.provider), r.model ? modelName(r.model) : 'Padrão'].join(' ')}{r.effort ? ` · ${effortName(r.effort)}` : ''}</b><small>{formatTokens(r.total)} · {r.runs} {r.runs === 1 ? 'execução' : 'execuções'}</small></span>
                  <span className="bt-bar-track" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(r.share, 0.02)})` }} /></span>
                  <small className="bt-bars-n">Entrada {formatTokens(r.input)} · Saída {formatTokens(r.output)}</small>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {err && <p className="bt-err" role="alert">{err}</p>}
    </Section>
  );
}
