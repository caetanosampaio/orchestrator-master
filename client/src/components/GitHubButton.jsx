import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import Dialog from './Dialog.jsx';
import { Btn } from './ui.jsx';

const MARK = 'M8 0a8 8 0 0 0-2.5 15.6c.4.07.55-.17.55-.38v-1.5c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.23 1.87.87 2.33.67.07-.52.28-.88.5-1.08-1.77-.2-3.64-.89-3.64-3.96 0-.87.31-1.59.83-2.15-.09-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.82 1.28.82 2.15 0 3.08-1.87 3.76-3.65 3.96.29.25.54.74.54 1.5v2.22c0 .21.15.46.55.38A8 8 0 0 0 8 0Z';
const Mark = ({ size = 15 }) => <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d={MARK} /></svg>;

/** Botão do GitHub no rodapé da barra lateral: mostra a conta conectada e abre o painel para conectar ou desconectar. */
export default function GitHubButton({ onOpenSettings }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="fx-ibtn" onClick={() => setOpen(true)} aria-label="GitHub: conectar a sua conta" title="GitHub"><Mark /></button>
      {/* no body: a barra lateral é animada com transform, que prenderia a janela dentro dela */}
      {open && createPortal(<GitHubDialog onClose={() => setOpen(false)} onOpenSettings={onOpenSettings} />, document.body)}
    </>
  );
}

function GitHubDialog({ onClose, onOpenSettings }) {
  const activeWorkspace = useStore().state?.activeWorkspace ?? null;
  const [st, setSt] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [leaving, setLeaving] = useState(false);
  const wsId = activeWorkspace?.id;
  const load = useCallback(async () => { try { setSt(await api.get(`/api/github${wsId ? `?workspace=${encodeURIComponent(wsId)}` : ''}`)); setErr(''); } catch (e) { setErr(e.message); } }, [wsId]);
  useEffect(() => { load(); }, [load]);
  const waiting = st?.login?.state === 'waiting';
  useEffect(() => { if (!waiting) return undefined; const t = setInterval(load, 2000); return () => clearInterval(t); }, [waiting, load]);
  const act = async (url) => { setBusy(true); setErr(''); try { await api.post(url); } catch (e) { setErr(e.message); } finally { setBusy(false); setLeaving(false); load(); } };

  return (
    <Dialog title="GitHub" onClose={onClose} id="gh-dialog">
      <div className="gh">
        {!st && !err && <p className="dim" role="status">Verificando…</p>}
        {st && !st.git.installed && <><p>Primeiro falta o <b>Git</b> neste computador.</p><Btn kind="primary" type="button" onClick={() => { onClose(); onOpenSettings?.('git'); }}>Ver como instalar</Btn></>}
        {st?.git.installed && !st.cli.installed && <><p>Para conectar, instale o <b>GitHub CLI</b>, o programa oficial do GitHub. Depois volte aqui.</p><a className="btn primary" href="https://cli.github.com" target="_blank" rel="noreferrer">Baixar o GitHub CLI</a><Btn kind="quiet" type="button" onClick={load}>Verificar de novo</Btn></>}
        {st?.git.installed && st.cli.installed && st.account && (
          <>
            <p className="gh-ok"><Mark size={18} /> <span>Conectado como <b>{st.account.login}</b></span></p>
            <p className="dim small">Os agentes dos terminais usam esta conta para enviar código ao GitHub.</p>
            {activeWorkspace && <p className="small">{st.repo ? <>Neste workspace, o envio vai para <b>{st.repo}</b>.</> : 'Este workspace ainda não está ligado a um repositório do GitHub. Peça a um agente: “crie um repositório privado no GitHub para este projeto”.'}</p>}
            {leaving
              ? <><p className="small">Desconectar vale para o computador todo, não só para o FORGE.</p><Btn type="button" disabled={busy} onClick={() => act('/api/github/disconnect')}>Desconectar mesmo</Btn><Btn kind="quiet" type="button" onClick={() => setLeaving(false)}>Cancelar</Btn></>
              : <Btn kind="quiet" type="button" onClick={() => setLeaving(true)}>Desconectar</Btn>}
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
    </Dialog>
  );
}
