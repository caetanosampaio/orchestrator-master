import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api.js';
import { Btn } from '../ui.jsx';
import { Row, Card } from './SettingsUi.jsx';
import { installedText, changesText, targetVersion, confirmLines, jobView, commitHint } from '../../update-view.js';
import { BirgonaLoader } from '../Birgona.jsx';

/**
 * Atualização: a versão em uso, o que o código local tem de novo e o botão que faz o mesmo que `npm run enviar`.
 * Nunca dispara sozinho: o botão abre a confirmação, e só "Atualizar agora" envia { confirm: true }. O servidor escolhe repositório, script e argumentos.
 */
export function UpdateSection() {
  const [st, setSt] = useState(null), [err, setErr] = useState(''), [asking, setAsking] = useState(false), [big, setBig] = useState(false), [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const load = useCallback(async () => {
    try { const d = await api.get('/api/update'); if (alive.current) { setSt(d); setErr(''); } } catch (e) { if (alive.current) setErr(e.message || 'Não foi possível ler o estado da atualização.'); }
  }, []);
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [load]);
  const running = st?.job?.state === 'running';
  useEffect(() => { if (!running) return undefined; const t = setInterval(load, 2500); return () => clearInterval(t); }, [running, load]);

  const start = async () => {
    setBusy(true); setErr('');
    try { await api.post('/api/update', { confirm: true, big }); setAsking(false); setBig(false); } catch (e) { setErr(e.message || 'Não foi possível iniciar a atualização.'); }
    finally { setBusy(false); load(); }
  };

  if (!st) return err ? <p className="oc-note err" role="alert">{err}</p> : <div className="set-loading"><BirgonaLoader text="Lendo a versão…" /></div>;
  const job = jobView(st.job), hint = commitHint(st.job), next = targetVersion(st, big), cur = st.running?.version ?? '?';
  return (
    <div className="upd">
      <Card>
        <Row title="Versão" hint="A que está rodando agora.">
          <span className="upd-ver">{cur}</span>
        </Row>
        <Row title="Instalada" hint={installedText(st.running)} />
        {st.running?.dist
          ? <Row title="Atualizações" hint={st.supported ? 'O FORGE procura versões novas sozinho e avisa quando uma estiver pronta para instalar. Os seus dados continuam no computador.' : 'Neste sistema a atualização é manual: baixe a versão nova no site e instale por cima. Os seus dados continuam no computador.'} />
          : st.repo?.found
          ? <Row title="Código local" hint={changesText(st.local)}><span className="dim small upd-path" title={st.repo.path}>{st.repo.path}</span></Row>
          : <Row title="Código local" hint={st.repo?.reason ?? 'Repositório local não encontrado.'} />}
        {st.repo?.found && (
          <Row title="Atualizar" hint={st.blocked ?? 'Faz o mesmo que npm run enviar: monta o código desta máquina e instala no FORGE normal e no FORGE DEV.'}>
            {!asking && <Btn kind="primary" type="button" disabled={!st.canStart || busy} onClick={() => setAsking(true)}>Atualizar</Btn>}
          </Row>
        )}
      </Card>

      {asking && st.canStart && (
        <section className="upd-confirm" role="alertdialog" aria-labelledby="upd-confirm-t" aria-describedby="upd-confirm-d">
          <b id="upd-confirm-t">Atualizar para {next ?? cur}?</b>
          <ul id="upd-confirm-d">{confirmLines(st).map((l) => <li key={l}>{l}</li>)}</ul>
          {st.next?.changed && (
            <label className="upd-big"><input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /><span>Versão grande ({st.next.big})</span></label>
          )}
          <div className="upd-acts">
            <Btn kind="primary" type="button" onClick={start} disabled={busy} data-autofocus="">{busy ? 'Iniciando…' : 'Atualizar agora'}</Btn>
            <Btn kind="quiet" type="button" onClick={() => { setAsking(false); setBig(false); }} disabled={busy}>Cancelar</Btn>
          </div>
        </section>
      )}

      {err && <p className="oc-note err" role="alert">{err}</p>}
      {job.tone && (
        <section className={`upd-job ${job.tone}`} aria-live="polite">
          <p className={job.tone === 'err' ? 'oc-note err' : job.tone === 'ok' ? 'oc-note ok' : 'oc-note'}>{job.text}</p>
          {hint && <p className="dim small">{hint}</p>}
          {st.job.lines?.length > 0 && <pre className="upd-log" aria-label="Andamento">{st.job.lines.slice(-8).join('\n')}</pre>}
        </section>
      )}
    </div>
  );
}
