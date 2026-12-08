import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { useSquads } from '../use-squads.js';
import { aiShortName } from '../provider-catalog.js';
import { accountsOf } from '../accounts-view.js';
import { defaultAi, modeOf, menuTeams, nextIndex, permById, permsOfWorkspace, placeMenu, withoutPerm } from '../workspace-menu.js';
import { shortPath } from '../forge-shell.js';
import ProviderLogo, { AiIcon } from './ProviderLogo.jsx';
import { Icon } from './ui.jsx';

const TITLES = { add: 'Adicionar terminal', teams: 'Abrir um time', perms: 'Permissões da IA', ai: 'IA padrão', balance: 'Dividir entre contas', close: 'Encerrar terminais', term: 'Terminal' };
/** "a conversa" ou "o terminal": o chat e o terminal são a mesma sessão, só muda como ela aparece. */
const kindOf = (s) => (s?.view === 'chat' ? 'conversa' : 'terminal');

/** Uma linha do menu. `sub` abre um painel; `checked` (booleano) = opção que se marca. */
function Item({ icon, label, hint, text, tag, sub, checked, danger, disabled, onClick, data }) {
  const radio = typeof checked === 'boolean';
  return (
    <button type="button" className={`wm-i${danger ? ' danger' : ''}`} role={radio ? 'menuitemradio' : 'menuitem'} aria-checked={radio ? checked : undefined} aria-haspopup={sub ? 'menu' : undefined} aria-disabled={disabled ? true : undefined} data-sub={sub || undefined} data-key={data}
      tabIndex={-1} onClick={() => { if (!disabled) onClick(); }}>
      <span className="wm-ico">{icon}</span>
      <span className="wm-t"><span>{label}{tag && <em>{tag}</em>}</span>{text && <small>{text}</small>}</span>
      {hint && <span className="wm-h">{hint}</span>}
      {sub && <Icon name="chevronRight" size={12} />}
      {checked === true && <Icon name="check" size={14} />}
    </button>
  );
}

/**
 * Menu do workspace: botão direito no cartão, botão "⋯" ou Shift+F10. Os submenus abrem no MESMO painel (com Voltar), o que funciona igual no mouse, no teclado e em tela estreita.
 * `menu.sessionId` + `panel: 'term'` (botão direito num terminal: na barra lateral, na aba ou no cabeçalho): as ações daquele terminal só.
 * Aqui nada abre terminal nem grava sozinho: `onRun` pede ao Cockpit, `onPatch` grava os ajustes e `onDialog` abre a janela certa (opções, edição, exclusão, acesso total).
 */
export default function WorkspaceMenu({ menu, onClose, onRun, onPatch, onView, onDialog, onOpen, onSessions, onTeams }) {
  const { workspaces, terminals, maestro, notify, accounts } = useStore();
  const [prefs] = usePrefs(), sq = useSquads();
  const ws = workspaces.find((w) => w.id === menu.wsId);
  const [panel, setPanel] = useState(menu.panel ?? 'root'), from = useRef(null);
  const box = useRef(null), closeRef = useRef(onClose); closeRef.current = onClose;
  const [pos, setPos] = useState(null);
  const providers = terminals?.providers ?? [], ais = providers.filter((p) => p.available);
  const sessions = (terminals?.sessions ?? []).filter((s) => s.status === 'running'), mine = sessions.filter((s) => s.workspaceId === menu.wsId);
  const room = (terminals?.maxSessions ?? 8) - sessions.length;
  const one = menu.sessionId ? (terminals?.sessions ?? []).find((s) => s.id === menu.sessionId && s.workspaceId === menu.wsId) ?? null : null;
  const teams = useMemo(() => menuTeams({ squads: sq.squads, presets: sq.presets, providers, room }), [sq.squads, sq.presets, providers, room]);
  const perm = permById(ws?.permission), ai = defaultAi(ws, providers, prefs.provider);

  useLayoutEffect(() => {
    if (!box.current) return;
    setPos(placeMenu({ x: menu.x, y: menu.y, w: box.current.offsetWidth, h: box.current.offsetHeight, vw: window.innerWidth, vh: window.innerHeight }));
  }, [menu.x, menu.y, panel, sq.ready, teams, ais.length]);
  useEffect(() => {
    if (!pos) return; // antes de medir o menu está invisível e não recebe foco
    const items = [...(box.current?.querySelectorAll('.wm-i') ?? [])];
    const came = panel === 'root' ? items.find((b) => b.dataset.key === from.current) : items.find((b) => b.getAttribute('aria-checked') === 'true'); // ao voltar, o item de onde saiu; numa lista, o marcado
    (came ?? items[0])?.focus();
  }, [panel, !!pos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const opener = document.activeElement, shut = () => closeRef.current();
    const down = (e) => { if (!box.current?.contains(e.target)) shut(); };
    document.addEventListener('mousedown', down, true); window.addEventListener('resize', shut); window.addEventListener('blur', shut);
    return () => {
      document.removeEventListener('mousedown', down, true); window.removeEventListener('resize', shut); window.removeEventListener('blur', shut);
      if (menu.opener && document.contains(menu.opener)) menu.opener.focus(); else if (opener && document.contains(opener)) opener.focus?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!ws || (panel === 'term' && !one)) closeRef.current(); }, [ws, panel, one]); // o terminal saiu por outro caminho: o menu dele fecha
  if (!ws) return null;

  const name = ws.displayName || ws.name;
  const go = (p) => { from.current = p; setPanel(p); };
  const back = () => (panel !== 'root' ? setPanel('root') : onClose());
  const then = (fn) => () => { onClose(); fn(); };
  const onKey = (e) => {
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' && panel !== 'root')) { e.preventDefault(); e.stopPropagation(); back(); return; }
    if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    const items = [...box.current.querySelectorAll('.wm-i')], i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowRight') { if (document.activeElement?.dataset?.sub) { e.preventDefault(); document.activeElement.click(); } return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation(); items[nextIndex(i, items.length, e.key)]?.focus();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(ws.path); notify('Caminho da pasta copiado.'); } catch { notify('Não foi possível copiar o caminho.', 'error'); } };
  const pickPerm = (p) => { if (p.id === 'bypass' && ws.permission !== 'bypass') onDialog({ type: 'bypass', wsId: ws.id }); else onPatch(ws, { permission: p.id }); };
  // Dividir entre contas: só para a IA instalada que tem MAIS de uma conta; o servidor distribui os terminais novos sem conta pedida (account-balance.js)
  const multi = ais.filter((p) => accountsOf(accounts, p.id).length > 1), balanced = Array.isArray(ws.balanceAccounts) ? ws.balanceAccounts : [];
  const toggleBalance = (id) => onPatch(ws, { balanceAccounts: balanced.includes(id) ? balanced.filter((x) => x !== id) : [...balanced, id] });
  const full = room <= 0, chatAi = ais.find((p) => p.id === ai && p.capabilities?.chat === true)?.id ?? ais.find((p) => p.capabilities?.chat === true)?.id;

  const team = (t) => (
    <Item key={t.squad.id} icon={<Icon name="agents" size={14} />} label={t.squad.name} text={t.problem || t.summary} disabled={!!t.problem} onClick={then(() => onRun(ws, { kind: 'team', squad: t.squad }))}
      hint={<span className="wm-pips" aria-hidden="true">{[...new Set(t.squad.slots.map((s) => s.provider))].map((id) => <ProviderLogo key={id} id={id} size={13} />)}</span>} />
  );
  return (
    <div className="wm" ref={box} role="menu" aria-label={panel === 'root' ? `Opções de ${name}` : `${panel === 'term' ? one?.title : TITLES[panel]}, ${name}`} style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: 'hidden' }} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {panel === 'root' ? (
        <div className="wm-head" role="presentation"><b>{name}</b><small>{shortPath(ws.path)}</small></div>
      ) : (
        <button type="button" className="wm-head wm-back" tabIndex={-1} onClick={back} aria-label={`Voltar às opções de ${name}`}><Icon name="chevronLeft" size={12} /><b>{panel === 'term' ? one?.title : TITLES[panel]}</b></button>
      )}

      <div className="wm-body" role="presentation">
      {panel === 'root' && <>
        <Item data="add" icon={<Icon name="plus" size={14} />} label="Adicionar terminal" hint={full ? 'sem vagas' : undefined} sub onClick={() => go('add')} />
        <Item data="teams" icon={<Icon name="agents" size={14} />} label="Abrir um time" sub onClick={() => go('teams')} />
        <i className="wm-sep" role="separator" />
        <div className="wm-modes" role="group" aria-label="Como este workspace funciona">
          {[['chat', 'Chat'], ['terminal', 'Terminal']].map(([id, label]) => <Item key={id} icon={<Icon name={id} size={14} />} label={label} checked={modeOf(ws, prefs.view) === id} onClick={then(() => { if (ws.view !== id) onView(ws, id); })} />)}
        </div>
        <Item data="perms" icon={<Icon name="gate" size={14} />} label="Permissões da IA" hint={perm.label} sub onClick={() => go('perms')} />
        {multi.length > 0 && <Item data="balance" icon={<Icon name="refresh" size={14} />} label="Dividir entre contas" hint={multi.some((p) => balanced.includes(p.id)) ? 'ligado' : 'desligado'} sub onClick={() => go('balance')} />}
        <Item data="ai" icon={<AiIcon id={ai} size={14} />} label="IA padrão" hint={aiShortName(ai, providers.find((p) => p.id === ai)?.label)} sub onClick={() => go('ai')} />
        <i className="wm-sep" role="separator" />
        <Item icon={<Icon name="folderOpen" size={14} />} label="Abrir" onClick={then(() => onOpen(ws))} />
        <Item icon={<Icon name="clock" size={14} />} label="Sessões anteriores" onClick={then(() => onSessions(ws))} />
        <Item icon={<Icon name="copy" size={14} />} label="Copiar o caminho da pasta" onClick={then(copy)} />
        <Item icon={<Icon name="pencil" size={14} />} label="Editar workspace" onClick={then(() => onDialog({ type: 'edit', wsId: ws.id }))} />
        <i className="wm-sep" role="separator" />
        {/* um só: encerra direto (com confirmação); vários: escolhe qual, ou todos */}
        {mine.length === 1 && <Item icon={<Icon name="stop" size={14} />} label={`Encerrar ${kindOf(mine[0]) === 'conversa' ? 'a conversa' : 'o terminal'}`} text={mine[0].title} onClick={then(() => onDialog({ type: 'close', wsId: ws.id, sessionId: mine[0].id }))} />}
        {mine.length > 1 && <Item data="close" icon={<Icon name="stop" size={14} />} label="Encerrar terminais" hint={String(mine.length)} sub onClick={() => go('close')} />}
        <Item icon={<Icon name="trash" size={14} />} label="Excluir workspace" danger onClick={then(() => onDialog({ type: 'delete', wsId: ws.id }))} />
      </>}

      {panel === 'add' && <>
        {full && <p className="wm-note">Limite de terminais atingido. Encerre um para abrir outro.</p>}
        {ais.some((p) => p.capabilities?.chat === true) && <><Item icon={<Icon name="chat" size={14} />} label="Nova conversa" text="No chat, em linguagem comum" disabled={full} onClick={then(() => onRun(ws, { kind: 'terminal', provider: chatAi, role: 'assistant', view: 'chat' }))} /><div className="wm-lbl" role="presentation">Terminal</div></>}
        {ais.map((p) => <Item key={p.id} icon={<AiIcon id={p.id} size={14} />} label={aiShortName(p.id, p.label)} disabled={full} hint={p.id === ai ? 'padrão' : p.capabilities?.mcp === false ? 'terminal livre' : undefined} onClick={then(() => onRun(ws, { kind: 'terminal', provider: p.id, view: 'terminal' }))} />)}
        {ais.length === 0 && <p className="wm-note">Nenhuma IA instalada foi encontrada.</p>}
        {ais.length > 0 && <><i className="wm-sep" role="separator" /><Item icon={<Icon name="sliders" size={14} />} label="Com opções" text="Função, modelo, esforço, permissões e quantidade" disabled={full} onClick={then(() => onDialog({ type: 'terminal', wsId: ws.id }))} /></>}
      </>}

      {panel === 'teams' && <>
        {!sq.ready && <p className="wm-note">Carregando os times…</p>}
        {teams.mine.length > 0 && <div className="wm-lbl" role="presentation">Seus times</div>}{teams.mine.map(team)}
        {teams.ready.length > 0 && <div className="wm-lbl" role="presentation">Prontos do FORGE</div>}{teams.ready.map(team)}
        <i className="wm-sep" role="separator" />
        <Item icon={<Icon name="sliders" size={14} />} label="Criar e editar times" onClick={then(onTeams)} />
      </>}

      {panel === 'perms' && <>
        {permsOfWorkspace(providers).map((p) => {
          const off = p.id === 'bypass' && terminals?.bypassAvailable === false && ws.permission !== 'bypass', miss = withoutPerm(providers, p.id);
          return <Item key={p.id} icon={<Icon name={p.danger ? 'alert' : 'gate'} size={14} />} label={p.label} tag={p.term} danger={p.danger} disabled={off} checked={perm.id === p.id}
            text={off ? 'Só pode ser ligado pelo aplicativo do FORGE.' : miss.length && miss.length < ais.length ? `${p.text} Não vale para ${miss.map((x) => aiShortName(x.id, x.label)).join(', ')}.` : p.text} onClick={then(() => { if (perm.id !== p.id) pickPerm(p); })} />;
        })}
        {maestro?.autonomous === true && <p className="wm-note">O Maestro autônomo está ligado: por enquanto, todos abrem com acesso total.</p>}
        <p className="wm-note">Vale para os próximos terminais deste workspace. Os que já estão abertos não mudam.</p>
      </>}

      {panel === 'close' && <>
        {mine.map((s) => <Item key={s.id} icon={<AiIcon id={s.provider || 'claude'} size={14} />} label={s.title} text={[kindOf(s) === 'conversa' ? 'Conversa' : 'Terminal', s.model].filter(Boolean).join(' · ')} onClick={then(() => onDialog({ type: 'close', wsId: ws.id, sessionId: s.id }))} />)}
        {mine.length === 0 && <p className="wm-note">Nenhum terminal aberto.</p>}
        {mine.length > 1 && <><i className="wm-sep" role="separator" /><Item icon={<Icon name="stop" size={14} />} label={`Encerrar todos (${mine.length})`} danger onClick={then(() => onDialog({ type: 'close', wsId: ws.id }))} /></>}
      </>}

      {panel === 'term' && one && <>
        <Item icon={<Icon name={one.status === 'running' ? 'stop' : 'trash'} size={14} />} label={`${one.status === 'running' ? 'Encerrar' : 'Remover'} ${kindOf(one) === 'conversa' ? 'esta conversa' : 'este terminal'}`} text={one.status === 'running' ? 'Os outros terminais continuam abertos' : 'Já parou: sai da lista'} danger onClick={then(() => onDialog({ type: 'close', wsId: ws.id, sessionId: one.id }))} />
        <i className="wm-sep" role="separator" />
        <Item data="ws" icon={<Icon name="more" size={14} />} label={`Opções de ${name}`} onClick={() => setPanel('root')} />
      </>}

      {panel === 'balance' && <>
        <p className="wm-note">Os próximos terminais desta IA se dividem entre as contas (sem sobrecarregar nenhuma). A conta escolhida na hora de abrir sempre vale.</p>
        {multi.map((p) => <Item key={p.id} icon={<AiIcon id={p.id} size={14} />} label={aiShortName(p.id, p.label)} checked={balanced.includes(p.id)} text={`${accountsOf(accounts, p.id).length} contas`} onClick={then(() => toggleBalance(p.id))} />)}
      </>}

      {panel === 'ai' && ais.map((p) => <Item key={p.id} icon={<AiIcon id={p.id} size={14} />} label={aiShortName(p.id, p.label)} checked={p.id === ai} text={modeOf(ws, prefs.view) === 'chat' && p.capabilities?.chat !== true ? 'Ainda sem chat: abre como terminal' : undefined} onClick={then(() => onPatch(ws, { provider: p.id }))} />)}
      </div>
    </div>
  );
}
