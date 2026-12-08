import GitHubButton from './GitHubButton.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { nav } from '../api.js';
import { useStore } from '../store.jsx';
import { environments, friendlyNames, wsTone, wsAlert, paneState, pendingPanes } from '../env-view.js';
import { Icon } from './ui.jsx';
import ProviderLogo from './ProviderLogo.jsx';
import StatusGlyph from './StatusGlyph.jsx';
import { elapsed, shortPath } from '../forge-shell.js';
import { flowsActivity } from '../flows-view.js';
import { withoutFlowTerminals } from '../flow-terminals.js';
import { logoSvg } from '../forge-logo.mjs';
import SmithSprite from './SmithSprite.jsx';
import SmithPanel from './SmithPanel.jsx';
import { useLevelUp } from './SmithLevelUp.jsx';
import { useSmith, smithActions } from '../use-smith.js';
import { shownIndex, STAGES } from '../smith.js';
import '../smith.css';
import { AsciiBackdrop } from './AsciiScene.jsx';
import { useAuth } from '../auth-view.js';

const BRAND = logoSvg({ variant: 'mark', ink: 'currentColor', stroke: 3 }); // SVG fixo gerado do código (nenhum dado externo entra nele)

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TONE_LABEL = { idle: 'sem atividade', work: 'executando', wait: 'aguardando você', done: 'concluído', err: 'com falha', cancel: 'cancelada' };
const STATE_LABEL = { working: 'executando', idle: 'ocioso', done: 'concluído', waiting: 'aguardando você', exited: 'encerrado', failed: 'falhou' };
/** Inicial do workspace: o que aparece no trilho de ícones (barra recolhida). */
const initial = (name) => (String(name ?? '').trim().match(/[\p{L}\p{N}]/u)?.[0] ?? '·').toUpperCase();
const MAX_TERMS = 5; // terminais listados por workspace; o resto vira "+N"
function describe(e) {
  const parts = [];
  if (e.running) parts.push(plural(e.running, 'terminal ativo', 'terminais ativos') + (e.working ? ` (${e.working} executando)` : ''));
  if (e.waiting) parts.push(plural(e.waiting, 'agente aguardando você', 'agentes aguardando você'));
  if (e.exited) parts.push(plural(e.exited, 'encerrado', 'encerrados'));
  if (e.failed) parts.push(plural(e.failed, 'terminou com falha', 'terminaram com falha'));
  if (e.pendingTasks) parts.push(plural(e.pendingTasks, 'tarefa do maestro aguardando você', 'tarefas do maestro aguardando você'));
  return parts.join(', ') || 'sem terminais';
}

/**
 * Ícone de estado do workspace (ou da missão), agregado dos terminais: o glifo animado do shell (StatusGlyph).
 * `agent` fica na assinatura por compatibilidade (Início e Missões passam o provider que lidera); o glifo não muda de cor por agente.
 */
export function WsIcon({ tone }) { // eslint-disable-line no-unused-vars -- `agent` é aceito e ignorado
  return <span className={`wsi wsi-${tone}`} aria-hidden="true"><StatusGlyph state={tone} size={13} /></span>;
}
/** Um terminal dentro do cartão do workspace: glifo de estado, logo do agente, título, modelo e há quanto tempo roda. Clicar abre o terminal em destaque no Cockpit. */
function TermRow({ s, state, now, onOpen, onMenu }) { // onMenu: botão direito = as ações DESTE terminal (não as do workspace)
  const meta = [s.model, elapsed(s.startedAt, now)].filter(Boolean).join(' · ');
  return (
    <li>
      <button type="button" className={`fx-term st-${state}`} onClick={() => onOpen(s)} onContextMenu={onMenu ? (e) => { e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); onMenu(s.workspaceId, { x: e.clientX || r.left + 24, y: e.clientY || r.top + 20, opener: e.currentTarget, panel: 'term', sessionId: s.id }); } : undefined} title={`${s.title}: ${STATE_LABEL[state] ?? state}${s.branch ? `\nBranch ${s.branch}` : ''}`} aria-label={`Terminal ${s.title}, ${STATE_LABEL[state] ?? state}`}>
        <StatusGlyph state={state} size={12} />
        <ProviderLogo id={s.provider || 'claude'} size={12} />
        <span className="fx-term-t">{s.title}</span>
        {meta && <span className="fx-term-m">{meta}</span>}
      </button>
    </li>
  );
}

/** Onde o menu abre quando vem de um botão: logo abaixo dele. */
const under = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { x: r.left, y: r.bottom + 4, opener: e.currentTarget }; };

/** Um workspace = um cartão: estado + nome + contagem, a pasta embaixo e os terminais dele aninhados. O aberto fica destacado (como o projeto ativo do Orca). */
function EnvCard({ env, terms, now, menuOpen, onPick, onMenu, onOpenTerm }) {
  const tone = wsTone(env), alert = wsAlert(tone, env.finished);
  const full = `${env.name}: ${TONE_LABEL[tone]}; ${describe(env)}${env.active ? ' (aberto)' : ''}`;
  const shown = terms.slice(0, MAX_TERMS), more = terms.length - shown.length;
  return (
    <li className={`fx-ws${env.active ? ' on' : ''}${terms.length ? ' has-terms' : ''}${menuOpen ? ' menu' : ''}`} onContextMenu={(e) => { if (!onMenu) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); onMenu(env.id, { x: e.clientX || r.left + 24, y: e.clientY || r.top + 28, opener: e.currentTarget.querySelector('.fx-ws-head') }); }}>
      <div className="fx-ws-row">
          <button type="button" className={`fx-ws-head tone-${tone}`} onClick={() => onPick(env)} aria-current={env.active ? 'true' : undefined} aria-label={full} title={env.renamed ? `${env.path}\nNome original: ${env.original}` : env.path}>
            <span className="fx-ws-ini" aria-hidden="true">{initial(env.name)}<StatusGlyph state={tone} size={13} /></span>
            <span className="fx-ws-name">{env.name}</span>
            {env.waiting + env.pendingTasks > 0 && <span className="fx-chip warn" title={describe(env)}>{env.waiting + env.pendingTasks} aguardando</span>}
            {alert && <span className={`fx-new${tone === 'err' ? ' err' : ''}`} title={tone === 'err' ? TONE_LABEL.err : 'A equipe terminou tudo: o aviso some quando você entrar neste workspace'} />}
          </button>
          {onMenu && <span className="fx-ws-acts">
            <button type="button" className="fx-ibtn sm" onClick={(e) => onMenu(env.id, { ...under(e), panel: 'add' })} aria-haspopup="menu" aria-label={`Adicionar um terminal em ${env.name}`} title="Adicionar um terminal"><Icon name="plus" size={13} /></button>
            <button type="button" className="fx-ibtn sm" onClick={(e) => onMenu(env.id, under(e))} aria-haspopup="menu" aria-label={`Opções de ${env.name}`} title="Opções (ou botão direito)"><Icon name="more" size={13} /></button>
          </span>}
        </div>
      <div className="fx-ws-sub" title={env.path}>
        <span>{shortPath(env.path)}</span>
      </div>
      {shown.length > 0 && (
        <ul className="fx-terms" aria-label={`Terminais de ${env.name}`}>
          {shown.map((t) => <TermRow key={t.s.id} s={t.s} state={t.state} now={now} onOpen={onOpenTerm} onMenu={onMenu} />)}
          {more > 0 && <li><button type="button" className="fx-term more" onClick={() => onPick(env)}>+{more} {more === 1 ? 'terminal' : 'terminais'}</button></li>}
        </ul>
      )}
    </li>
  );
}

/** Item da navegação principal (Início, Missões, Terminais, Sessões). Exportado: a barra da página Missões usa o mesmo desenho. */
export function NavItem({ icon, label, on, onClick, badge = null, title }) {
  return (
    <button type="button" className={`fx-nav-i${on ? ' on' : ''}`} onClick={onClick} aria-current={on ? 'page' : undefined} title={title ?? label} aria-label={label}>
      <span className="fx-nav-ico">{icon}</span><span className="fx-nav-l">{label}</span>{badge}
    </button>
  );
}
export const HomeIcon = () => <Icon name="home" size={15} />;

/**
 * Barra lateral do FORGE no formato do Orca: a marca e o botão de recolher no topo (área de arrastar a janela no app desktop), a busca (⌘K), a navegação principal
 * (Início, Missões, Terminais, Sessões) e os WORKSPACES em cartões, cada um com os seus terminais aninhados (glifo de estado em tempo real, agente, modelo e tempo).
 * Embaixo, as Configurações e "Arquivos" (abrir, trocar ou adicionar workspace). Em telas estreitas vira uma gaveta modal. Tudo vem de /api/state e /api/terminals.
 */
/** O ferreiro na barra lateral, acima do rodapé: uma faixa de borda a borda, com ele à esquerda (na roupa do nível escolhido) e o nível atual acima da cabeça, animado conforme o que acontece no Cockpit — martela enquanto há tokens sendo gastos,
 * fica em pé quando eles param, comemora quando um trabalho termina, cochila se nada acontece, e mostra "!" quando um agente espera você
 * (os estados em smith.js > liveMood; o desenho em pixel-smith.js). O clique faz ele comemorar e abre o painel (SmithPanel: nível, tokens e os workspaces gastando agora);
 * Esc ou clique fora fecha. Quando sobe de nível, a luz cai sobre ele com o número (SmithLevelUp), uma vez só: o nível já mostrado fica no servidor. */
const SIDE_SCALE = 1.5;
function SideSmith({ onOpen, workspaces }) {
  const g = useSmith();
  const [open, setOpen] = useState(false), [poke, setPoke] = useState(0);
  const wrap = useRef(null), btn = useRef(null);
  useEffect(() => { if (!poke) return undefined; const t = setTimeout(() => setPoke(0), 1300); return () => clearTimeout(t); }, [poke]); // a comemoração do clique
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); };
  }, [open]);
  const names = useMemo(() => friendlyNames(Array.isArray(workspaces) ? workspaces : []), [workspaces]);
  const lu = useLevelUp(STAGES, SIDE_SCALE, (u) => smithActions.markSeen(u.to));
  useEffect(() => { // sem dependências: confere a cada atualização (com a janela escondida espera ela voltar, para a luz não tocar sem ninguém ver)
    if (lu.up || !g.loaded || g.scanning || document.hidden || g.seenStage === null || g.index <= g.seenStage) return;
    setOpen(false); setPoke(0); lu.start(g.seenStage, g.index);
  });
  if (!g.loaded) return null;
  const level = (lu.up && !lu.hit ? lu.up.from : g.index) + 1, stage = lu.up && !lu.hit ? shownIndex(g.chosen, lu.up.from) : g.shown;
  return (
    <div className="fx-smith-wrap" ref={wrap}>
      {open && <SmithPanel g={g} names={names} onOpen={() => { setOpen(false); onOpen?.(); }} />}
      <button ref={btn} type="button" className="fx-smith" onClick={() => { setOpen((v) => !v); setPoke(Date.now()); }} aria-expanded={open} aria-controls={open ? 'fx-smith-info' : undefined}
        aria-label={`Ferreiro: nível ${level}, ${g.stage.label}${g.waiting > 0 ? `; ${g.waiting === 1 ? 'um agente espera' : `${g.waiting} agentes esperam`} você` : ''}. Mostrar progresso`}>
        <span className="fx-smith-lv" style={lu.up ? { opacity: 0 } : undefined} aria-hidden="true">Nível <b>{level}</b></span>
        <span className="smith-stage"><SmithSprite key={poke || 'live'} stage={stage} mood={poke || lu.up ? 'cheer' : g.mood} burst={g.burst} alert={g.waiting > 0 && !lu.up} scale={SIDE_SCALE} />{lu.node}</span>
      </button>
    </div>
  );
}

export default function Sidebar({ rail = false, modal = false, onClose, onOpenWorkspaces, onOpenSessions = null, onOpenSettings = null, view = 'cockpit', onView = () => {}, onOpenTerminal = null, onWorkspaceMenu = null, menuId = null, flows = null, flowsSeenAt = 0, hiddenIds = null, onCollapse = null, desktop = false }) {
  const { workspaces, state, terminals, maestro, workingIds, openWorkspaceIds, act, unseenWs } = useStore();
  const box = useRef(null), searchRef = useRef(null), railRef = useRef(rail);
  railRef.current = rail;
  const onCollapseRef = useRef(onCollapse); onCollapseRef.current = onCollapse;
  const user = useAuth()?.user ?? null;
  const who = user?.name || user?.email || 'Sua conta';
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const sessions = useMemo(() => withoutFlowTerminals(terminals?.sessions, hiddenIds), [terminals?.sessions, hiddenIds]); // terminais de missões aparecem na página Missões, não aninhados nos workspaces
  const activeId = state?.activeWorkspace?.id ?? null;
  const envs = useMemo(() => environments({ workspaces, sessions, activeId, workingIds, maestroTasks: maestro?.tasks ?? [], finished: unseenWs }), [workspaces, sessions, activeId, workingIds, maestro, unseenWs]);
  const pending = useMemo(() => pendingPanes(maestro?.tasks ?? []), [maestro]);
  const termsOf = useMemo(() => {
    const by = new Map();
    for (const s of sessions) { if (!s.workspaceId) continue; if (!by.has(s.workspaceId)) by.set(s.workspaceId, []); by.get(s.workspaceId).push({ s, state: paneState(s, workingIds, pending) }); }
    for (const list of by.values()) list.sort((a, b) => (a.s.status === 'running' ? 0 : 1) - (b.s.status === 'running' ? 0 : 1)); // vivos primeiro
    return by;
  }, [sessions, workingIds, pending]);
  const q = query.trim().toLowerCase();
  const shown = q ? envs.filter((e) => e.name.toLowerCase().includes(q) || String(e.path).toLowerCase().includes(q) || (termsOf.get(e.id) ?? []).some((t) => String(t.s.title).toLowerCase().includes(q))) : envs;
  const working = sessions.filter((s) => s.status === 'running' && paneState(s, workingIds, pending) === 'working').length;
  const activeName = envs.find((e) => e.active)?.name ?? null;
  const fa = useMemo(() => flowsActivity(flows, { seenAt: view === 'missions' ? Infinity : flowsSeenAt }), [flows, flowsSeenAt, view]); // estado das Missões em tempo real, em qualquer página

  // ⌘K / Ctrl+K: foca a busca (de qualquer lugar fora de um campo de texto)
  useEffect(() => {
    const key = (e) => {
      if (!((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'k' && !e.target?.closest?.('.xterm'))) return;
      e.preventDefault();
      const go = () => { searchRef.current?.focus(); searchRef.current?.select(); };
      if (railRef.current) { onCollapseRef.current?.(); setTimeout(go, 260); } else go(); // no trilho, a busca abre a barra antes
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!modal) return undefined;
    box.current?.querySelector('button')?.focus();
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const items = [...box.current.querySelectorAll('a[href], button:not(:disabled), input')];
      if (!items.length) return;
      const a = items[0], z = items.at(-1);
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [modal, onClose]);

  const pick = async (env) => {
    if (!env.active) await act(async () => { if (!openWorkspaceIds.includes(env.id)) await nav.openWorkspace(env.id); return nav.activateWorkspace(env.id); });
    onView('cockpit');
    if (modal) onClose();
  };
  const openTerm = async (s) => {
    const env = envs.find((e) => e.id === s.workspaceId);
    if (env && !env.active) await act(async () => { if (!openWorkspaceIds.includes(env.id)) await nav.openWorkspace(env.id); return nav.activateWorkspace(env.id); });
    onView('cockpit'); onOpenTerminal?.(s);
    if (modal) onClose();
  };

  return (
    <aside id="nav-drawer" ref={box} className={`fx-side${modal ? ' modal' : ''}${rail ? ' rail' : ''}`} {...(modal ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Navegação e workspaces' } : { 'aria-label': 'Navegação e workspaces' })}>
      <AsciiBackdrop className="fx-side-bg" scene="sword" themeOnly="ascii" cx={0.5} cy={0.74} h={2.6} smoke={0} />
      <div className={`fx-side-top${desktop ? ' desktop' : ''}`}>
        {/* seletor do topo: a marca + o workspace aberto; abre a janela de workspaces (abrir, trocar ou adicionar) */}
        <button type="button" className="fx-org" onClick={onOpenWorkspaces} aria-label={`Forge${activeName ? `, workspace aberto: ${activeName}` : ''}. Abrir, trocar ou adicionar workspace`} title={activeName ? `${activeName}: trocar ou adicionar workspace` : 'Abrir ou adicionar workspace'}>
          <span className="fx-brand"><span className="fx-brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: BRAND }} />Forge</span>
          <span className="fx-org-sub">{activeName ?? 'Nenhum workspace aberto'}</span>
          <span className="fx-org-chev" aria-hidden="true"><Icon name="chevronsUpDown" size={14} /></span>
        </button>
        {modal
          ? <button type="button" className="fx-ibtn" onClick={onClose} aria-label="Fechar a navegação"><Icon name="close" size={15} /></button>
          : onCollapse && (rail
            ? <button type="button" className="fx-ibtn fx-side-tog" onClick={onCollapse} aria-label="Expandir a barra lateral" title="Expandir a barra lateral"><Icon name="panel" size={15} /></button>
            : <button type="button" className="fx-ibtn fx-side-tog" onClick={onCollapse} aria-label="Recolher a barra lateral" title="Recolher a barra lateral"><Icon name="panel" size={15} /></button>)}
      </div>

      <label className="fx-search" title={rail ? 'Buscar (⌘K)' : undefined} onMouseDown={rail ? (e) => { e.preventDefault(); onCollapse?.(); setTimeout(() => searchRef.current?.focus(), 260); } : undefined}>
        <Icon name="search" size={14} /><span className="sr">Buscar workspaces e terminais</span>
        <input ref={searchRef} tabIndex={rail ? -1 : undefined} type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery(''); } }} placeholder="Buscar" autoComplete="off" spellCheck="false" />
        {!query && <kbd aria-hidden="true">⌘K</kbd>}
      </label>

      <nav className="fx-nav" aria-label="Páginas do FORGE">
        <NavItem icon={<HomeIcon />} label="Início" on={view === 'home'} onClick={() => { onView('home'); if (modal) onClose(); }} title="Início: atividade de tokens e workspaces recentes" />
        <NavItem icon={<Icon name="briefcase" size={15} />} label="Missões" on={view === 'missions'} onClick={() => { onView('missions'); if (modal) onClose(); }}
          title={fa.title || 'Missões'} badge={fa.state ? <span className={`fx-nav-run is-${fa.state}`} role="status" aria-label={fa.title}><StatusGlyph state={fa.state} size={12} />{fa.count > 1 && <b>{fa.count}</b>}</span> : null} />
        <NavItem icon={<Icon name="terminal" size={15} />} label="Terminais" on={view === 'cockpit'} onClick={() => { onView('cockpit'); if (modal) onClose(); }} title={working ? `${working} terminal(is) trabalhando` : 'Terminais do workspace aberto'}
          badge={working > 0 ? <span className="fx-nav-run" role="status" aria-label={`${working} ${working === 1 ? 'terminal trabalhando' : 'terminais trabalhando'}`}><StatusGlyph state="working" size={12} /><b>{working}</b></span> : null} />
        <NavItem icon={<Icon name="clock" size={15} />} label="Sessões" onClick={() => { onOpenSessions?.(); }} title="Histórico de sessões do workspace aberto, para retomar" />
      </nav>

      <div className="fx-sec-h">
        <span>Workspaces</span>{envs.length > 0 && <span className="fx-n">{envs.length}</span>}
        <span className="grow" />
        <button type="button" className="fx-ibtn sm" onClick={onOpenWorkspaces} aria-label="Abrir ou adicionar workspace" title="Abrir ou adicionar workspace"><Icon name="plus" size={14} /></button>
      </div>

      <nav className="fx-wslist" aria-label="Workspaces">
        {envs.length === 0
          ? <div className="fx-empty-side"><p>Nenhum workspace ainda.</p><button type="button" className="fx-link" onClick={onOpenWorkspaces}>Adicionar um workspace</button></div>
          : shown.length === 0 ? <p className="fx-empty-side">Nada encontrado para “{query}”.</p>
          : <ul>{shown.map((e) => <EnvCard key={e.id} env={e} terms={termsOf.get(e.id) ?? []} now={now} menuOpen={menuId === e.id} onPick={pick} onMenu={onWorkspaceMenu} onOpenTerm={openTerm} />)}</ul>}
      </nav>

      <SideSmith onOpen={() => onOpenSettings?.('ferreiro')} workspaces={workspaces} />
      <div className="fx-side-foot">
        <button type="button" className="fx-acct" onClick={() => onOpenSettings?.('perfil')} aria-label={`Sua conta: ${who}. Abrir o perfil`} title={user?.email ? `${who}
${user.email}` : who}>
          <span className="fx-acct-av" aria-hidden="true">{initial(who)}</span>
          <span className="fx-acct-n">{who}</span>
        </button>
        <button type="button" className={`fx-ibtn${view === 'settings' ? ' on' : ''}`} onClick={() => onOpenSettings?.()} aria-label="Configurações" title="Configurações"><Icon name="gear" size={15} /></button>
        <button type="button" className="fx-ibtn" onClick={onOpenWorkspaces} aria-label="Arquivos: abrir, trocar ou adicionar workspace" title="Arquivos: abrir, trocar ou adicionar workspace"><Icon name="folderOpen" size={15} /></button>
        <GitHubButton onOpenSettings={onOpenSettings} />
        <button type="button" className="fx-ibtn" onClick={() => onOpenSessions?.()} aria-label="Sessões: histórico de sessões do workspace aberto" title="Sessões: histórico, para retomar"><Icon name="clock" size={15} /></button>
      </div>
    </aside>
  );
}
