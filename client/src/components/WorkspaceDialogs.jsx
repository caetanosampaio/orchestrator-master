import React, { useEffect, useId, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { useSquads } from '../use-squads.js';
import { slotOptions } from '../squads.js';
import { aiShortName } from '../provider-catalog.js';
import { accountsOf, pickAccount } from '../accounts-view.js';
import { useChosenAccounts } from '../account-choice.js';
import { defaultAi, dialogRoles, freeRole, modeOf, permById, permsOf, permsOfWorkspace, withoutPerm } from '../workspace-menu.js';
import Dialog from './Dialog.jsx';
import { AiIcon } from './ProviderLogo.jsx';
import { Btn, Icon } from './ui.jsx';

const ACK = 'Entendi: a IA vai rodar comandos e alterar ou apagar arquivos neste computador sem pedir permissão.';

/** Cartões de escolha única (rádio de verdade por baixo). options: [{ id, label, text?, term?, icon?, danger?, disabled? }]. */
function Pick({ legend, options, value, onChange, cols = 1, note }) {
  const name = useId();
  return (
    <fieldset className="wd-pick"><legend>{legend}</legend>
      <div className={`wd-opts c${cols}`}>
        {options.map((o) => (
          <label key={o.id} className={`wd-opt${o.danger ? ' danger' : ''}${o.disabled ? ' off' : ''}`}>
            <input type="radio" name={name} value={o.id} checked={value === o.id} disabled={o.disabled} onChange={() => onChange(o.id)} />
            {o.icon}<span><b>{o.label}{o.term && <em>{o.term}</em>}</b>{o.text && <small>{o.text}</small>}</span>
          </label>
        ))}
      </div>
      {note && <p className="wd-note">{note}</p>}
    </fieldset>
  );
}
const permOptions = (list, { bypassAvailable, current }) => list.map((p) => ({ ...p, ...(p.id === 'bypass' && bypassAvailable === false && current !== 'bypass' ? { disabled: true, text: 'Só pode ser ligado pelo aplicativo do FORGE.' } : {}) }));

function Ack({ value, onChange }) {
  return <label className="wd-ack"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /><span>{ACK}</span></label>;
}

/** Terminal novo com todas as escolhas: IA, função, modelo, esforço, permissões e quantidade. Só monta o pedido; quem abre é o Cockpit (onRun). */
export function NewTerminalDialog({ ws, onClose, onRun }) {
  const { terminals, maestro, accounts, lastAccount } = useStore(), [prefs] = usePrefs(), sq = useSquads(), chosen = useChosenAccounts();
  const providers = terminals?.providers ?? [], ais = providers.filter((p) => p.available);
  const [ai, setAi] = useState(() => defaultAi(ws, providers, prefs.provider)), [acct, setAcct] = useState('');
  const prov = providers.find((p) => p.id === ai), perms = permsOf(prov);
  const [view, setView] = useState('terminal'), [role, setRole] = useState(() => freeRole(providers, defaultAi(ws, providers, prefs.provider))), [model, setModel] = useState(''), [effort, setEffort] = useState(''), [perm, setPerm] = useState(''), [n, setN] = useState(1), [ack, setAck] = useState(false);
  const inherited = permById(perms.some((p) => p.id === ws.permission) ? ws.permission : 'default');
  const cur = perm && perms.some((p) => p.id === perm) ? perm : inherited.id; // a IA escolhida pode não ter o modo que estava marcado
  const opts = slotOptions(sq.options, ai), readOnly = role === 'planner';
  const room = Math.max(0, (terminals?.maxSessions ?? 8) - (terminals?.sessions ?? []).filter((s) => s.status === 'running').length);
  const needsAck = !readOnly && cur === 'bypass', pick = (id) => { setAi(id); setAcct(''); setModel(''); setEffort(''); setAck(false); setRole((r) => (r === 'assistant' && freeRole(providers, id) !== 'assistant' ? 'builder' : r)); }; // a IA sem o Maestro não tem o papel Livre
  // Conta deste(s) terminal(is): só aparece com MAIS de uma conta da IA; a pré-selecionada é a marcada no rodapé ou a última usada
  // Com a divisão ligada neste workspace para esta IA, o padrão é "Dividir automaticamente" (sem conta: o servidor reparte); escolher uma conta específica sempre vale.
  const accs = accountsOf(accounts, ai), split = ws.balanceAccounts?.includes(ai) === true && accs.length > 1;
  const accId = acct === 'auto' && split ? '' : accs.some((a) => a.id === acct) ? acct : split ? '' : (pickAccount({ accounts, provider: ai, chosen: chosen[ai], lastUsed: lastAccount }) ?? '');
  const asChat = view === 'chat' && prov?.capabilities?.chat === true && !readOnly;
  const submit = (e) => {
    e.preventDefault(); if (room <= 0 || (needsAck && !ack)) return;
    onClose(); onRun(ws, { kind: 'terminal', provider: ai, role: role === 'assistant' ? freeRole(providers, ai) : role, model: model || null, effort: effort || null, permission: readOnly ? null : cur, view: asChat ? 'chat' : 'terminal', count: Math.min(n, room), ...(accs.length > 1 && accId ? { accountId: accId } : {}) });
  };
  return (
    <Dialog title="Novo terminal" onClose={onClose} id="wd-new">
      <form className="wd" onSubmit={submit}>
        <p className="wd-lead">Em <b>{ws.displayName || ws.name}</b></p>
        <Pick legend="IA" cols={2} value={ai} onChange={pick} options={ais.map((p) => ({ id: p.id, label: aiShortName(p.id, p.label), icon: <AiIcon id={p.id} size={16} />, text: p.capabilities?.mcp === false ? 'Terminal livre' : undefined }))} />
        {prov?.capabilities?.chat === true && !readOnly && <Pick legend="Abrir como" cols={2} value={view} onChange={(v) => { setView(v); setRole((r) => (v === 'chat' && r === 'builder' ? 'assistant' : r)); }} options={[{ id: 'terminal', label: 'Terminal', icon: <Icon name="terminal" size={16} /> }, { id: 'chat', label: 'Chat', icon: <Icon name="chat" size={16} /> }]} />}
        <div className="wd-row">
          <label>Função<select value={role} onChange={(e) => setRole(e.target.value)}>{dialogRoles(terminals?.roles, prov).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
          {opts?.models?.length > 0 && <label>Modelo<select value={model} onChange={(e) => setModel(e.target.value)}><option value="">Padrão</option>{opts.models.map((m) => <option key={m.id} value={m.id}>{m.label ?? m.id}</option>)}</select></label>}
          {opts?.efforts?.length > 0 && <label>Esforço<select value={effort} onChange={(e) => setEffort(e.target.value)}><option value="">Padrão</option>{opts.efforts.map((m) => <option key={m.id} value={m.id}>{m.label ?? m.id}</option>)}</select></label>}
          {accs.length > 1 && <label>Conta<select value={split && !accId ? 'auto' : accId} onChange={(e) => setAcct(e.target.value)}>{split ? <option value="auto">Dividir automaticamente</option> : !accId && <option value="">Escolher conta…</option>}{accs.map((a) => <option key={a.id} value={a.id}>{a.label}{a.plan ? ` · ${a.plan}` : ''}</option>)}</select></label>}
          <label>Quantidade<input type="number" min={1} max={Math.max(1, room)} value={n} onChange={(e) => setN(Math.max(1, Math.min(Math.max(1, room), Math.trunc(Number(e.target.value)) || 1)))} /></label>
        </div>
        {readOnly ? <p className="wd-note">Esta função é sempre somente leitura, sem acesso total.</p>
          : <Pick legend="Permissões" value={cur} onChange={(v) => { setPerm(v); setAck(false); }} options={permOptions(perms, { bypassAvailable: terminals?.bypassAvailable, current: null })} note={prov?.permissionsNote ?? null} />}
        {maestro?.autonomous === true && !readOnly && <p className="wd-note" role="status">O Maestro autônomo está ligado: enquanto estiver, todo terminal abre com acesso total, seja qual for o modo escolhido.</p>}
        {needsAck && <Ack value={ack} onChange={setAck} />}
        <div className="wd-acts">{room <= 0 && <span className="wd-err">Limite de terminais atingido.</span>}<Btn type="button" kind="quiet" onClick={onClose}>Cancelar</Btn><Btn type="submit" kind="primary" disabled={room <= 0 || ais.length === 0 || (needsAck && !ack) || (accs.length > 1 && !accId && !split)}>{n > 1 ? `Abrir ${Math.min(n, room)} terminais` : 'Abrir terminal'}</Btn></div>
      </form>
    </Dialog>
  );
}

/** Editar: nome, modo, IA e permissões padrão. O nome e os ajustes são duas rotas; o modo também troca as sessões abertas (onView). */
export function EditWorkspaceDialog({ ws, onClose, onPatch, onView, onDelete }) {
  const { terminals, maestro, act } = useStore(), [prefs] = usePrefs();
  const providers = terminals?.providers ?? [], ais = providers.filter((p) => p.available);
  const [name, setName] = useState(ws.displayName || ws.name), [view, setView] = useState(modeOf(ws, prefs.view) ?? ''), [ai, setAi] = useState(() => defaultAi(ws, providers, prefs.provider)), [perm, setPerm] = useState(permById(ws.permission).id), [ack, setAck] = useState(false), [busy, setBusy] = useState(false);
  const startAi = defaultAi(ws, providers, prefs.provider), turningOn = perm === 'bypass' && ws.permission !== 'bypass', miss = withoutPerm(providers, perm);
  const submit = async (e) => {
    e.preventDefault(); if (busy || (turningOn && !ack)) return; setBusy(true);
    const next = name.replace(/\s+/g, ' ').trim(), patch = { ...(perm !== permById(ws.permission).id ? { permission: perm, ...(turningOn ? { acknowledgeBypass: true } : {}) } : {}), ...(ai !== startAi ? { provider: ai } : {}) };
    try {
      if (next !== (ws.displayName || ws.name)) await act(() => api.post(`/api/workspaces/${ws.id}/rename`, { displayName: next }));
      if (Object.keys(patch).length && !(await onPatch(ws, patch))) return;
      if (view && view !== modeOf(ws, prefs.view)) await onView(ws, view);
      onClose();
    } finally { setBusy(false); }
  };
  return (
    <Dialog title="Editar workspace" onClose={onClose} id="wd-edit">
      <form className="wd" onSubmit={submit}>
        <label className="wd-f">Nome<input data-autofocus="" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={ws.name} /><small>{ws.path}</small></label>
        <Pick legend="Como este workspace funciona" cols={2} value={view} onChange={setView} options={[{ id: 'chat', label: 'Chat', text: 'Conversa em linguagem comum.', icon: <Icon name="chat" size={16} /> }, { id: 'terminal', label: 'Terminal', text: 'A linha de comando completa.', icon: <Icon name="terminal" size={16} /> }]} />
        <label className="wd-f">IA padrão<select value={ai} onChange={(e) => setAi(e.target.value)}>{ais.map((p) => <option key={p.id} value={p.id}>{aiShortName(p.id, p.label)}</option>)}</select></label>
        <Pick legend="Permissões da IA" value={perm} onChange={(v) => { setPerm(v); setAck(false); }} options={permOptions(permsOfWorkspace(providers), { bypassAvailable: terminals?.bypassAvailable, current: ws.permission })}
          note={`Vale para os próximos terminais.${miss.length && perm !== 'default' ? ` Não vale para ${miss.map((x) => aiShortName(x.id, x.label)).join(', ')}, que ${miss.length === 1 ? 'abre no padrão dela' : 'abrem no padrão delas'}.` : ''}`} />
        {maestro?.autonomous === true && <p className="wd-note" role="status">O Maestro autônomo está ligado: enquanto estiver, os terminais abrem com acesso total, seja qual for o modo escolhido.</p>}
        {turningOn && <Ack value={ack} onChange={setAck} />}
        <div className="wd-acts"><Btn type="button" kind="danger" onClick={onDelete}>Excluir</Btn><span className="grow" /><Btn type="button" kind="quiet" onClick={onClose}>Cancelar</Btn><Btn type="submit" kind="primary" disabled={busy || (turningOn && !ack)}>Salvar</Btn></div>
      </form>
    </Dialog>
  );
}

/** Ligar o acesso total do workspace: explica, pede a confirmação marcada e só então grava. */
export function BypassDialog({ ws, onClose, onPatch }) {
  const [ack, setAck] = useState(false), [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); if (!ack || busy) return; setBusy(true); const ok = await onPatch(ws, { permission: 'bypass', acknowledgeBypass: true }); setBusy(false); if (ok) onClose(); };
  return (
    <Dialog title="Ligar o acesso total?" onClose={onClose} id="wd-bypass">
      <form className="wd" onSubmit={submit}>
        <p className="wd-lead">Os próximos terminais de <b>{ws.displayName || ws.name}</b> vão abrir com <em>bypass permissions</em>: a IA não pergunta antes de editar, apagar ou executar.</p>
        <p className="wd-note">Use em projetos seus, de preferência com Git. Um texto malicioso dentro do projeto pode induzir a IA a fazer algo que você não pediu. Dá para desligar quando quiser; os terminais já abertos não mudam.</p>
        <Ack value={ack} onChange={setAck} />
        <div className="wd-acts"><span className="grow" /><Btn type="button" kind="quiet" onClick={onClose}>Cancelar</Btn><Btn type="submit" kind="danger" disabled={!ack || busy}>Ligar acesso total</Btn></div>
      </form>
    </Dialog>
  );
}

/** Encerrar os terminais (e, em `remove`, tirar o workspace do FORGE depois). A pasta do projeto nunca é tocada.
 *  `sessionId`: só aquele terminal ou conversa (o que o botão direito escolheu), aberto ou já parado; os outros do workspace não mudam. */
export function CloseOrDeleteDialog({ ws, remove, sessionId = null, onClose, onWorktrees }) {
  const { state, terminals, act, loadTerminals, notify } = useStore();
  const one = !remove && sessionId ? (terminals?.sessions ?? []).find((s) => s.id === sessionId && s.workspaceId === ws.id) ?? null : null;
  const live = one ? [one] : (terminals?.sessions ?? []).filter((s) => s.workspaceId === ws.id && s.status === 'running');
  useEffect(() => { if (sessionId && !remove && !one) onClose(); }, [sessionId, remove, one]); // eslint-disable-line react-hooks/exhaustive-deps -- o terminal saiu por outro caminho: nada a confirmar
  const trees = remove ? (state?.worktrees?.items ?? []).filter((w) => w.workspaceId === ws.id && w.state !== 'removed' && w.state !== 'failed').length : 0; // o servidor recusa com worktrees: avisa antes, sem encerrar nada à toa
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), name = ws.displayName || ws.name, n = live.length;
  const kind = one?.view === 'chat' ? 'a conversa' : 'o terminal', stopped = !!one && one.status !== 'running';
  const go = async () => {
    if (busy) return; setBusy(true); setError('');
    try {
      for (const s of live) await api.post(`/api/terminals/${s.id}/close`);
      if (remove) { await api.del(`/api/workspaces/${ws.id}`); notify(`“${name}” saiu do FORGE. A pasta continua no lugar.`); }
      onClose(); await act(async () => {});
    } catch (e) { setError(e.message); } finally { setBusy(false); loadTerminals(); }
  };
  return (
    <Dialog title={remove ? 'Excluir workspace?' : one ? `${stopped ? 'Remover' : 'Encerrar'} ${kind}?` : n === 1 ? 'Encerrar o terminal?' : 'Encerrar os terminais?'} onClose={onClose} id="wd-del">
      <div className="wd">
        <p className="wd-lead">{one ? <>{kind === 'a conversa' ? 'A conversa' : 'O terminal'} <b>{one.title}</b> de <b>{name}</b> {stopped ? 'sai da lista' : 'será encerrado'}; os outros continuam abertos.{!stopped && ' Se o agente estiver trabalhando, ele é interrompido.'}{one.worktreeId && ' O worktree dele é mantido.'}</> : remove ? <><b>{name}</b> sai da lista do FORGE. Os arquivos do projeto não são apagados.</> : <>{n === 1 ? 'O terminal' : `Os ${n} terminais`} de <b>{name}</b> {n === 1 ? 'será encerrado' : 'serão encerrados'}. Worktrees com trabalho são mantidos.</>}</p>
        {remove && <p className="wd-path">{ws.path}</p>}
        {remove && n > 0 && <p className="wd-note">{n === 1 ? 'Há 1 terminal aberto, que será encerrado antes.' : `Há ${n} terminais abertos, que serão encerrados antes.`}</p>}
        {trees > 0 && <p className="wd-note" role="status">{trees === 1 ? 'Há 1 cópia isolada (worktree)' : `Há ${trees} cópias isoladas (worktrees)`} deste workspace, que {trees === 1 ? 'pode' : 'podem'} ter trabalho não integrado. Integre ou limpe antes de excluir.</p>}
        {error && <p className="wd-err" role="alert">{error}</p>}
        <div className="wd-acts"><span className="grow" /><Btn kind="quiet" onClick={onClose} data-autofocus="">Cancelar</Btn>{trees > 0 ? <Btn kind="primary" onClick={() => { onClose(); onWorktrees(); }}>Ver worktrees</Btn> : <Btn kind="danger" disabled={busy} onClick={go}>{remove ? (n > 0 ? 'Encerrar e excluir' : 'Excluir do FORGE') : stopped ? 'Remover' : 'Encerrar'}</Btn>}</div>
      </div>
    </Dialog>
  );
}
