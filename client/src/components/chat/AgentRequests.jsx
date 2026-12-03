import React, { useState } from 'react';
import { api } from '../../api.js';
import { useStore } from '../../store.jsx';
import { needsConfigAck } from '../../session-history.js';
import { permById, waitingFor } from '../../workspace-menu.js';
import { AiIcon } from '../ProviderLogo.jsx';
import Literal from './Literal.jsx';

const ROLE = { builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' };
/** O que esta conversa pediu e espera a decisão da pessoa: abrir terminais com agentes (open_agents) e enviar tarefas a agentes já abertos. A IA só pede; aprovar é sempre um clique aqui. */
export default function AgentRequests({ sessionId }) {
  const { maestro, setMaestro, workspaces, terminals, loadTerminals, notify } = useStore();
  const mine = (terminals?.sessions ?? []).find((s) => s.id === sessionId);
  const [busy, setBusy] = useState(''), [fail, setFail] = useState('');
  const { openings, tasks } = waitingFor(maestro, sessionId);
  if (!openings.length && !tasks.length) return null;
  const run = async (id, path, body) => {
    if (busy) return; setBusy(id); setFail('');
    try { setMaestro(await api.post(path, body)); await loadTerminals(); } catch (e) {
      if (needsConfigAck(e) && !body?.acknowledgeProjectConfig && window.confirm(`${e.message}\n\nAbrir os terminais mesmo assim?`)) { setBusy(''); return run(id, path, { acknowledgeProjectConfig: true }); }
      setFail(e.message); notify(e.message, 'error');
    } finally { setBusy(''); }
    return undefined;
  };
  return <>
    {openings.map((o) => {
      const perm = mine?.permission === 'bypass' ? workspaces.find((w) => w.id === o.workspaceId)?.permission : mine?.permission, n = o.agents.length, wait = busy === o.id || o.status === 'opening';
      return (
        <section key={o.id} className="ch-req ch-agents" aria-label="Pedido para abrir terminais">
          <h4>{n === 1 ? 'Abrir um terminal com um agente?' : `Abrir ${n} terminais com agentes?`}</h4>
          <ul>{o.agents.map((a, i) => (
            <li key={i}><AiIcon id={a.provider} size={16} /><div><b>{a.title || ROLE[a.role] || a.role}</b><small>{[a.title && ROLE[a.role], a.providerLabel, a.modelLabel, a.effortLabel && `esforço ${String(a.effortLabel).toLowerCase()}`].filter(Boolean).join(' · ')}</small>{a.typeLabel && <small className="ch-type">{a.typeLabel}: {a.tableNote}{a.agentName ? ` · com o agente ${a.agentName}` : ''}</small>}{a.teamNote && <small className="ch-type">{a.teamNote}</small>}{a.permNote && <small className="ch-type">{a.permNote}</small>}<p><Literal text={a.task} /></p></div></li>
          ))}</ul>
          <p className="ch-note">{perm === 'bypass' || maestro?.autonomous ? 'Com acesso total: estes agentes não vão pedir permissão para nada.' : o.agents.some((a) => a.permNote) ? `Permissões desta conversa: ${permById(perm).label}. Atenção: há agente de outra IA, com as permissões dela (veja acima).` : `Permissões: ${permById(perm).label}, as mesmas desta conversa. Eles podem alterar arquivos e rodar comandos dentro desse limite.`}</p>
          {(o.note || fail) && <p className="ch-fail" role="alert">{fail || o.note}</p>}
          <div className="ch-acts">
            <button type="button" className="btn primary" disabled={wait} onClick={() => run(o.id, `/api/maestro/openings/${o.id}/approve`)}>{wait ? 'Abrindo…' : n === 1 ? 'Abrir terminal' : `Abrir os ${n}`}</button>
            <button type="button" className="btn" disabled={wait} onClick={() => run(o.id, `/api/maestro/openings/${o.id}/reject`)}>Não abrir</button>
          </div>
        </section>
      );
    })}
    {tasks.map((t) => (
      <section key={t.id} className="ch-req ch-agents" aria-label="Pedido para enviar uma tarefa">
        <h4>{t.join ? `Colocar ${t.toTitle} no time como ${ROLE[t.join] || t.join} e enviar esta tarefa?` : `Enviar esta tarefa a ${t.toTitle}?`}</h4>
        <p className="ch-task"><Literal text={t.text} /></p>
        {t.note && <p className="ch-note">{t.note}</p>}
        <div className="ch-acts">
          <button type="button" className="btn primary" disabled={busy === t.id} onClick={() => run(t.id, `/api/maestro/tasks/${t.id}/approve`)}>{t.join ? 'Permitir' : 'Enviar'}</button>
          <button type="button" className="btn" disabled={busy === t.id} onClick={() => run(t.id, `/api/maestro/tasks/${t.id}/reject`)}>{t.join ? 'Negar' : 'Não enviar'}</button>
        </div>
      </section>
    ))}
  </>;
}
