import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { Btn } from './ui.jsx';
import { maestroSummary, timelineRows, collapsedLine, unseenFailed, TASK_LABEL } from '../maestro-view.js';

const SESSION_START = Date.now(); // falha anterior a esta abertura do app é histórico: fica só na linha do tempo
const SEEN_KEY = 'forge.maestro.failedSeen', SEEN_MAX = 200;
const readSeenFails = () => { try { const v = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); } catch { return new Set(); } };
const saveSeenFails = (set) => { try { window.localStorage.setItem(SEEN_KEY, JSON.stringify([...set].slice(-SEEN_MAX))); } catch { /* sem armazenamento: só vale nesta sessão */ } };

/**
 * Painel contextual do Maestro, na barra de terminais: um botão compacto (LED + contadores) que abre um painel recolhível com as decisões pendentes, a linha do tempo e o modo autônomo.
 * Aprovações NUNCA ficam escondidas: o botão ganha o contador âmbar e o painel abre sozinho quando chega uma tarefa nova que espera você (uma vez por tarefa). O modo autônomo ligado
 * fica sempre sinalizado no próprio botão. As configurações (ligar/desligar o autônomo) ficam em Configurações > Orquestração.
 */
export default function MaestroPopover({ onOpenSettings }) {
  const { maestro, setMaestro, notify, terminals } = useStore();
  const nameOf = (id) => (terminals?.sessions ?? []).find((s) => s.id === id)?.title ?? 'um terminal'; // de qual terminal veio o pedido (vários terminais livres podem pedir)
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [tl, setTl] = useState(false);
  const box = useRef(null), seen = useRef(null);
  const [seenFails, setSeenFails] = useState(readSeenFails); // falhas já vistas (guardadas no aparelho): abrir o painel marca; elas seguem na linha do tempo
  const tasks = maestro?.tasks ?? [];
  const asks = (maestro?.openings ?? []).filter((o) => o.status === 'pending'), pending = tasks.filter((t) => t.status === 'pending' && !t.authorized), sum = maestroSummary(tasks), rows = useMemo(() => timelineRows(tasks, 20), [tasks]);

  // abre sozinho quando surge uma tarefa pendente que ainda não foi mostrada (a 1ª leitura só registra as já existentes)
  useEffect(() => {
    // pedido de terminais vindo de um terminal em visão terminal também abre o painel (na visão chat ele já aparece como cartão na conversa)
    const ids = new Set([...pending.map((t) => t.id), ...asks.filter((o) => (terminals?.sessions ?? []).find((s) => s.id === o.from)?.view !== 'chat').map((o) => o.id)]);
    if (seen.current === null) { seen.current = ids; return; }
    if ([...ids].some((id) => !seen.current.has(id))) setOpen(true);
    seen.current = new Set([...seen.current, ...ids]);
  }, [pending.map((t) => t.id).join(','), asks.map((o) => o.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // painel aberto = as falhas atuais foram vistas
    if (!open) return;
    const fresh = unseenFailed(tasks, seenFails, SESSION_START); if (!fresh.length) return;
    const next = new Set([...seenFails, ...fresh.map((t) => t.id)]); setSeenFails(next); saveSeenFails(next);
  }, [open, tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  if (!maestro) return null;
  const run = async (fn) => { setBusy(true); try { setMaestro(await fn()); } catch (e) { notify(e.message, 'error'); } finally { setBusy(false); } };
  const newFails = unseenFailed(tasks, seenFails, SESSION_START), tone = newFails.length ? 'err' : pending.length ? 'warn' : maestro.autonomous ? 'auto' : 'idle';
  return (
    <div className="mpo" ref={box}>
      <button type="button" className={`mpo-btn tone-${tone}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true" aria-controls="mpo-panel"
        title={`Maestro: ${collapsedLine(tasks, maestro.autonomous)}${maestro.autonomous ? ' · autônomo ligado' : ''}`}>
        <i className="mpo-led" aria-hidden="true" /><span>Maestro</span>
        {pending.length + asks.length > 0 && <b className="mpo-n warn" aria-label={`${pending.length + asks.length} aguardando você`}>{pending.length + asks.length}</b>}
        {newFails.length > 0 && <b className="mpo-n err" aria-label={`${newFails.length} com falha`}>{newFails.length}</b>}
        {maestro.autonomous && <span className="mpo-auto" title="Maestro autônomo ligado: tarefas são entregues sem aprovação"><span className="tbx-l">autônomo</span><span className="tbx-s" aria-hidden="true">auto</span></span>}
      </button>
      {open && (
        <section id="mpo-panel" className="mpo-panel" aria-label="Maestro">
          <header className="mpo-h"><b>Maestro</b><span className="dim small">{collapsedLine(tasks, maestro.autonomous)}</span>
            <Btn kind="quiet" onClick={() => { setOpen(false); onOpenSettings?.('orquestracao'); }} title="Ligar ou desligar o modo autônomo">Configurar</Btn>
          </header>
          <p className={`small mpo-mode${maestro.autonomous ? ' on' : ' dim'}`} role="status">{maestro.autonomous ? 'Modo autônomo ligado: as tarefas são entregues sem aprovação.' : 'Modo autônomo desligado: cada tarefa espera a sua aprovação.'}</p>
          {tasks.some((t) => t.reportPending) && <p className="small dim" role="status">Há relatório esperando o maestro ficar livre.</p>}
          {asks.length > 0 && <ul className="mp-list" aria-label="Pedidos para abrir terminais">{asks.map((o) => (
            <li key={o.id} className="mp-item">
              <div className="mp-txt"><b>Abrir {o.agents.length} {o.agents.length === 1 ? 'terminal' : 'terminais'}</b><span className="dim small"> · pedido por {nameOf(o.from)}</span>{o.note && <span className="dim small"> · {o.note}</span>}{o.agents.map((a, i) => <div key={i} className="mp-task">{[a.providerLabel, a.modelLabel, a.effortLabel && `esforço ${String(a.effortLabel).toLowerCase()}`].filter(Boolean).join(' · ')} ({a.role}){a.typeLabel ? ` · ${a.typeLabel}: ${a.tableNote}` : ''}{a.agentName ? ` · com o agente ${a.agentName}` : ''}{a.teamNote ? ` · ${a.teamNote}` : ''}{a.permNote ? ` · ${a.permNote}` : ''}{a.account?.account ? ` · conta ${a.account.account}` : ''}: {a.task}{a.account?.needs && <span className="small" style={{ color: "var(--warn-text)" }}> (há mais de uma conta desta IA: ligue "Dividir entre contas" no menu do workspace, senão a abertura é recusada)</span>}{a.account?.atLimit && <span className="small" style={{ color: "var(--warn-text)" }}> (todas as contas desta IA estão no limite agora)</span>}{a.reuse && <span className="dim small"> (reaproveita o terminal parado {a.reuse.title || a.reuse.id}, sem abrir outro{a.reuse.differs ? `; ele é de outra IA (${a.reuse.provider}), não de ${a.provider}` : ''})</span>}</div>)}{o.closes?.length > 0 && <div className="mp-task dim small">Sem vaga: fecha {o.closes.length === 1 ? 'o terminal parado' : 'os terminais parados'} sem uso: {o.closes.map((x) => x.title || x.id).join(', ')}.</div>}</div>
              <div className="mp-act"><Btn kind="primary" disabled={busy} onClick={() => run(async () => { try { return await api.post(`/api/maestro/openings/${o.id}/approve`); } catch (e) { if (e.code === 'project_config_unreviewed' && window.confirm(`${e.message}\n\nAbrir mesmo assim?`)) return api.post(`/api/maestro/openings/${o.id}/approve`, { acknowledgeProjectConfig: true }); throw e; } })}>Aprovar e abrir</Btn><Btn disabled={busy} onClick={() => run(() => api.post(`/api/maestro/openings/${o.id}/reject`))}>Recusar</Btn></div>
            </li>))}</ul>}
          {pending.length > 0 && <ul className="mp-list" aria-label="Tarefas aguardando aprovação">{pending.map((t) => (
            <li key={t.id} className="mp-item" title="Confira o terminal de destino antes de aprovar: o Enter enviado com a tarefa também confirma qualquer pergunta que ele esteja mostrando.">
              <div className="mp-txt"><b>{t.join ? `Colocar ${t.toTitle} no time (${{ builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' }[t.join]}) e enviar` : `Para ${t.toTitle}`}</b>{t.note && <span className="dim small"> · {t.note}</span>}<div className="mp-task">{t.text}</div></div>
              <div className="mp-act"><Btn kind="primary" disabled={busy} onClick={() => run(() => api.post(`/api/maestro/tasks/${t.id}/approve`))}>{t.join ? 'Permitir' : 'Aprovar e enviar'}</Btn><Btn disabled={busy} onClick={() => run(() => api.post(`/api/maestro/tasks/${t.id}/reject`))}>Recusar</Btn></div>
            </li>))}</ul>}
          <button type="button" className="mpo-fold" onClick={() => setTl(!tl)} aria-expanded={tl} aria-controls="mpo-tl">{tl ? '▾' : '▸'} Linha do tempo <span className="dim">{rows.length}</span></button>
          {tl && <ol id="mpo-tl" className="mp-tl" aria-label="Linha do tempo do Maestro">
            {rows.length === 0 ? <li className="dim small">Nenhum evento ainda.</li> : rows.map((r) => (
              <li key={r.id} className={r.status === 'failed' ? 'bad' : ''} title={r.text}><time className="mono dim">{r.at ? new Date(r.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}</time><span className={`mp-st mp-st-${r.status}`}>{TASK_LABEL[r.status] || r.status}</span><b>{r.toTitle}</b><span className="mp-clip">{r.text}</span></li>))}
          </ol>}
        </section>
      )}
    </div>
  );
}
