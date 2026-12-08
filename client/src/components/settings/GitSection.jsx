import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Btn } from '../ui.jsx';
import { Row, Card } from './SettingsUi.jsx';
import { BirgonaLoader } from '../Birgona.jsx';

/** Configurações > Git: se o Git está instalado e com que nome e e-mail os commits são assinados. A conta do GitHub fica no botão da barra lateral. */
export function GitSection() {
  const [st, setSt] = useState(null), [err, setErr] = useState(''), [ok, setOk] = useState(''), [name, setName] = useState(''), [email, setEmail] = useState('');
  const load = useCallback(async () => {
    try { const d = await api.get('/api/github'); setSt(d); setName(d.git.name ?? ''); setEmail(d.git.email ?? ''); setErr(''); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async (e) => { e.preventDefault(); setOk(''); setErr(''); try { await api.post('/api/github/identity', { name, email }); setOk('Salvo.'); load(); } catch (x) { setErr(x.message); } };
  const install = async () => { setErr(''); try { await api.post('/api/github/install-git'); setOk('Siga a janela da Apple e depois clique em Verificar de novo.'); } catch (x) { setErr(x.message); } };

  if (!st) return err ? <p className="oc-note err" role="alert">{err}</p> : <div className="set-loading"><BirgonaLoader text="Verificando o Git…" /></div>;
  return (
    <>
      <Card>
        <Row title="Git" hint={st.git.installed ? `Instalado (versão ${st.git.version}).` : 'Não encontrado. O FORGE funciona sem ele, mas as cópias separadas por agente e o envio ao GitHub ficam desligados.'}>
          {!st.git.installed && (st.platform === 'darwin'
            ? <Btn kind="primary" type="button" onClick={install}>Instalar</Btn>
            : <a className="btn primary" href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Baixar o Git</a>)}
          <Btn kind="quiet" type="button" onClick={load}>Verificar de novo</Btn>
        </Row>
      </Card>
      {st.git.installed && (
        <form onSubmit={save}>
          <Card>
            <Row title="Nome nos commits" hint="Aparece no histórico do projeto."><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Nome nos commits" /></Row>
            <Row title="E-mail nos commits" hint="Vale para o computador todo."><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} aria-label="E-mail nos commits" /></Row>
            <Row title=""><Btn kind="primary" type="submit" disabled={!name.trim() || !email.trim()}>Salvar</Btn></Row>
          </Card>
        </form>
      )}
      {ok && <p className="oc-note ok" role="status">{ok}</p>}
      {err && <p className="oc-note err" role="alert">{err}</p>}
    </>
  );
}
