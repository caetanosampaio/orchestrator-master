import React, { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { formatTokens, usageRows, usageEmpty } from '../../bots-view.js';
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
  const u = full ?? sum, rows = usageRows(full);
  return (
    <Section id="bt-use" title="Uso" summary={usageEmpty(u) ? null : `${formatTokens((u.inputTokens || 0) + (u.outputTokens || 0))} tokens`}>
      {usageEmpty(u) ? <p className="bt-note-s">Ainda sem uso.</p> : (
        <>
          <dl className="bt-stats">
            <div><dt>Entrada</dt><dd>{formatTokens(u.inputTokens)}</dd></div>
            <div><dt>Saída</dt><dd>{formatTokens(u.outputTokens)}</dd></div>
            <div><dt>Execuções</dt><dd>{u.runs || 0}</dd></div>
          </dl>
          {rows.length > 0 && (
            <table className="bt-table">
              <caption className="sr">Uso por IA, modelo e esforço</caption>
              <thead><tr><th scope="col">IA e modelo</th><th scope="col">Entrada</th><th scope="col">Saída</th><th scope="col">Exec.</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i}><th scope="row"><b>{[aiShortName(r.provider), r.model ? modelName(r.model) : 'Padrão'].join(' ')}</b>{r.effort && <small>{effortName(r.effort)}</small>}</th><td>{formatTokens(r.input)}</td><td>{formatTokens(r.output)}</td><td>{r.runs}</td></tr>
              ))}</tbody>
            </table>
          )}
        </>
      )}
      {err && <p className="bt-err" role="alert">{err}</p>}
    </Section>
  );
}
