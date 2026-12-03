import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { Icon } from './ui.jsx';
import { Btn } from './ui.jsx';

const MARK = 'M8 0a8 8 0 0 0-2.5 15.6c.4.07.55-.17.55-.38v-1.5c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.23 1.87.87 2.33.67.07-.52.28-.88.5-1.08-1.77-.2-3.64-.89-3.64-3.96 0-.87.31-1.59.83-2.15-.09-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.82 1.28.82 2.15 0 3.08-1.87 3.76-3.65 3.96.29.25.54.74.54 1.5v2.22c0 .21.15.46.55.38A8 8 0 0 0 8 0Z';
const Mark = ({ size = 15 }) => <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d={MARK} /></svg>;

/** "agora", "há 12 min", "há 3 h", "ontem", "há 5 dias" ou a data. */
function ago(iso) {
  const t = new Date(iso).getTime(); if (Number.isNaN(t)) return '';
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  const days = Math.round(min / 1440);
  return days === 1 ? 'ontem' : days < 30 ? `há ${days} dias` : new Date(t).toLocaleDateString('pt-BR');
}
/** "feat(site): texto" vira a etiqueta "feat" e o texto. */
const split = (subject) => { const m = /^(feat|fix|chore|docs|ci|test|refactor|style|perf|build)(?:\([^)]*\))?!?:\s*(.+)$/i.exec(subject); return m ? { tag: m[1].toLowerCase(), text: m[2] } : { tag: null, text: subject }; };

/** O projeto do workspace aberto: repositório, branch, o que está pendente e os últimos commits. */
function Project({ name, repo, project }) {
  if (!project) return <p className="gh-note">A pasta de <b>{name}</b> ainda não tem histórico do Git. Peça a um agente: “inicie o Git neste projeto”.</p>;
  const [owner, short] = repo ? repo.split('/') : [null, name];
  const dirty = project.changed + project.added;
  const sync = project.ahead > 0 ? `${project.ahead} a enviar` : project.ahead === 0 ? (dirty ? 'há mudanças sem commit' : 'tudo enviado') : 'branch só neste computador';
  const stats = [[project.changed, 'modificados'], [project.added, 'novos'], [project.ahead ?? '–', 'a enviar']];
  return (
    <>
      <section className="gh-repo" aria-label={`Projeto ${name}`}>
        {owner && <span className="gh-owner">{owner} /</span>}
        <b title={repo ?? name}>{short}</b>
        <p>
          {project.branch && <span className="gh-branch"><Icon name="branch" size={11} />{project.branch}</span>}
          <span className={`gh-sync${project.ahead === 0 && !dirty ? ' ok' : ' pend'}`}><i />{sync}</span>
        </p>
      </section>
      {!repo && <p className="gh-note">Ainda não está ligado a um repositório do GitHub. Peça a um agente: “crie um repositório privado no GitHub para este projeto”.</p>}
      <ul className="gh-stats">{stats.map(([n, label]) => <li key={label} className={n > 0 ? 'pend' : ''}><b>{n}</b><span>{label}</span></li>)}</ul>
      <h3 className="gh-h">Últimos commits</h3>
      {project.commits.length ? (
        <ol className="gh-commits">{project.commits.map((c) => { const { tag, text } = split(c.subject); return (
          <li key={c.hash} title={`${c.subject}\n${c.author}`}>
            <span className="gh-msg">{text}</span>
            <span className="gh-meta">{tag && <em className={`gh-tag ${tag}`}>{tag}</em>}<span>{ago(c.at)}</span><code>{c.hash}</code></span>
          </li>
        ); })}</ol>
      ) : <p className="gh-note">Nenhum commit ainda.</p>}
    </>
  );
}

/** Botão do GitHub no rodapé da barra lateral: o painel sobe logo acima do ícone (conta, projeto do workspace, conectar ou desconectar). */
export default function GitHubButton({ onOpenSettings }) {
  const [at, setAt] = useState(null); // posição do painel; null = fechado
  const button = useRef(null);
  const close = useCallback(() => { setAt(null); button.current?.focus(); }, []);
  // mesmo tamanho e lugar do painel do ferreiro: a largura da barra lateral, com 8 px de cada lado
  const place = () => { const r = button.current.getBoundingClientRect(), side = button.current.closest('.fx-side')?.getBoundingClientRect(); return { left: (side?.left ?? r.left - 8) + 8, width: Math.max(240, (side?.width ?? 272) - 16), bottom: window.innerHeight - r.top + 8 }; };
  return (
    <>
      <button ref={button} type="button" className={`fx-ibtn${at ? ' on' : ''}`} onClick={() => setAt(at ? null : place())} aria-haspopup="dialog" aria-expanded={!!at} aria-label="GitHub: conta e projeto" title="GitHub"><Mark /></button>
      {/* no body: a barra lateral é animada com transform, que prenderia o painel dentro dela */}
      {at && createPortal(<GitHubPanel at={at} button={button} onClose={close} onDismiss={() => setAt(null)} onOpenSettings={onOpenSettings} />, document.body)}
    </>
  );
}

function GitHubPanel({ at, button, onClose, onDismiss, onOpenSettings }) {
  const box = useRef(null);
  useEffect(() => {
    box.current?.focus();
    const away = (e) => { if (!box.current?.contains(e.target) && !button.current?.contains(e.target)) onDismiss(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', key, true); window.addEventListener('resize', onDismiss);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key, true); window.removeEventListener('resize', onDismiss); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const activeWorkspace = useStore().state?.activeWorkspace ?? null;
  const [st, setSt] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [leaving, setLeaving] = useState(false);
  const wsId = activeWorkspace?.id;
  const load = useCallback(async () => { try { setSt(await api.get(`/api/github${wsId ? `?workspace=${encodeURIComponent(wsId)}` : ''}`)); setErr(''); } catch (e) { setErr(e.message); } }, [wsId]);
  useEffect(() => { load(); }, [load]);
  const waiting = st?.login?.state === 'waiting';
  useEffect(() => { if (!waiting) return undefined; const t = setInterval(load, 2000); return () => clearInterval(t); }, [waiting, load]);
  const act = async (url) => { setBusy(true); setErr(''); try { await api.post(url); } catch (e) { setErr(e.message); } finally { setBusy(false); setLeaving(false); load(); } };

  return (
    <section ref={box} className="gh-pop" role="dialog" aria-label="GitHub" tabIndex={-1} style={{ left: at.left, width: at.width, bottom: at.bottom, maxHeight: `calc(100vh - ${at.bottom + 12}px)` }}>
      <header className="gh-pop-h">
        <span className="gh-avatar"><Mark size={16} /></span>
        <span className="gh-who"><b>{st?.account?.login ?? 'GitHub'}</b><em className={st?.account ? 'ok' : ''}>{st?.account ? 'conectado' : st ? 'não conectado' : 'verificando…'}</em></span><button type="button" className="fx-ibtn sm" onClick={onClose} aria-label="Fechar"><Icon name="close" size={13} /></button></header>
      <div className="gh">
        {!st && !err && <p className="dim" role="status">Verificando…</p>}
        {st && !st.git.installed && <><p>Primeiro falta o <b>Git</b> neste computador.</p><Btn kind="primary" type="button" onClick={() => { onClose(); onOpenSettings?.('git'); }}>Ver como instalar</Btn></>}
        {st?.git.installed && !st.cli.installed && <><p>Para conectar, instale o <b>GitHub CLI</b>, o programa oficial do GitHub. Depois volte aqui.</p><a className="btn primary" href="https://cli.github.com" target="_blank" rel="noreferrer">Baixar o GitHub CLI</a><Btn kind="quiet" type="button" onClick={load}>Verificar de novo</Btn></>}
        {st?.git.installed && st.cli.installed && st.account && (
          <>
            {activeWorkspace ? <Project name={activeWorkspace.name} repo={st.repo} project={st.project} /> : <p className="gh-note">Abra um workspace para ver os commits e os arquivos dele.</p>}
            {leaving
              ? <div className="gh-leave"><p className="gh-note">Desconectar vale para o computador todo, não só para o FORGE.</p><div><button type="button" className="gh-link danger" disabled={busy} onClick={() => act('/api/github/disconnect')}>Desconectar mesmo</button><button type="button" className="gh-link" onClick={() => setLeaving(false)}>Cancelar</button></div></div>
              : (
                <footer className="gh-foot">
                  {st.repo && <a className="gh-link" href={`https://github.com/${st.repo}`} target="_blank" rel="noreferrer">Abrir no GitHub</a>}
                  <button type="button" className="gh-link" onClick={load}>Atualizar</button>
                  <button type="button" className="gh-link quiet" onClick={() => setLeaving(true)}>Desconectar</button>
                </footer>
              )}
          </>
        )}
        {st?.git.installed && st.cli.installed && !st.account && (waiting ? (
          <>
            <p>1. Copie este código:</p>
            <p className="gh-code" aria-live="polite">{st.login.code ?? '…'}</p>
            <p>2. Abra o GitHub, cole o código e autorize.</p>
            <a className="btn primary" href={st.login.url} target="_blank" rel="noreferrer">Abrir o GitHub</a>
            <Btn kind="quiet" type="button" onClick={() => act('/api/github/cancel')}>Cancelar</Btn>
            <p className="dim small" role="status">Esperando a sua confirmação no site…</p>
          </>
        ) : (
          <>
            <p>Conecte a sua conta para os agentes enviarem código aos seus repositórios.</p>
            <p className="dim small">Você entra no site do GitHub; o FORGE não vê a sua senha. Os agentes dos terminais passam a poder agir na sua conta.</p>
            <Btn kind="primary" type="button" disabled={busy} onClick={() => act('/api/github/connect')}>Conectar ao GitHub</Btn>
          </>
        ))}
        {(err || st?.login?.state === 'error') && <p className="oc-note err" role="alert">{err || st.login.error}</p>}
      </div>
    </section>
  );
}
