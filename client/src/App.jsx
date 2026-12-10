import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AsciiBackdrop } from './components/AsciiScene.jsx';
import Sidebar from './components/Sidebar.jsx';
import StatusBar from './components/StatusBar.jsx';
import DesktopTitleBar, { desktopInfo } from './components/DesktopTitleBar.jsx';
import Home from './pages/Home.jsx';
import Cockpit from './pages/Cockpit.jsx';
import Missions from './pages/Missions.jsx';
import Automations from './pages/Automations.jsx';
import Settings from './pages/Settings.jsx';
import Setup from './pages/Setup.jsx';
import AiPrepare from './components/AiPrepare.jsx';
import WorkspaceDialog from './components/WorkspaceDialog.jsx';
import SessionsDialog from './components/SessionsDialog.jsx';
import { useStore } from './store.jsx';
import { startSmith, useSmithLive } from './use-smith.js';
import { nav, auth } from './api.js';
import Login from './pages/Login.jsx';
import { AuthContext, useAuth, SESSION_CHECK_MS, gateView, nextGateState, normalizeStatus } from './auth-view.js';
import { useFlows } from './use-flows.js';
import { createTerminalStream } from './terminal-stream.js';
import { flowTerminalIds } from './flow-terminals.js';
import { useLiveAutoOpen } from './use-live.js';
import { usePrefs, useUi } from './hooks.js';
import PrereqModal from './components/PrereqModal.jsx';
import WorkspaceActions from './components/WorkspaceActions.jsx';
import StartMode from './components/StartMode.jsx';
import { needsStart } from './workspace-menu.js';
import { Icon, PersistenceNote } from './components/ui.jsx';

const NARROW = '(max-width: 900px)';

/** `matchMedia` reativo: a lista de ambientes é um trilho em telas largas e uma gaveta modal nas estreitas. */
function useNarrow() {
  const [v, setV] = useState(() => !!window.matchMedia?.(NARROW).matches);
  useEffect(() => {
    const m = window.matchMedia?.(NARROW); if (!m) return undefined;
    const on = () => setV(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return v;
}

/**
 * Portão do login: consulta GET /api/auth/status ao montar. `refresh()` relê e devolve o status normalizado (ou null se falhou).
 * Logado, confere de novo de tempos em tempos e ao voltar à janela: um `signedIn:false` do servidor (sessão revogada) volta ao login;
 * falha de rede momentânea não derruba quem já está dentro (nextGateState).
 */
function useAuthGate() {
  const [g, setG] = useState({ status: null, failed: false, loading: true });
  const seq = useRef(0);
  const refresh = useCallback(async (opts) => {
    const n = ++seq.current; // só a resposta da consulta mais recente vale
    if (opts?.quiet !== true) setG((p) => (p.loading ? p : { ...p, loading: true })); // a consulta em segundo plano (30 s, foco) não re-renderiza o app só para marcar 'carregando'
    try {
      const s = await auth.status();
      if (n === seq.current) setG((p) => ({ ...nextGateState(p, { status: s }), loading: false }));
      return normalizeStatus(s);
    } catch (error) {
      if (n === seq.current) setG((p) => ({ ...nextGateState(p, { error }), loading: false }));
      return null;
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const view = gateView(g);
  useEffect(() => {
    if (view !== 'signedIn') return undefined;
    const check = () => { if (!document.hidden) refresh({ quiet: true }); };
    const t = setInterval(check, SESSION_CHECK_MS);
    document.addEventListener('visibilitychange', check); window.addEventListener('focus', check);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [view, refresh]);
  return { ...g, view, refresh };
}

/**
 * O app EXIGE login: sem sessão só a tela de login aparece, e o resto do app (polling de missões, terminais, ferreiro) nem monta.
 * Login indisponível (não configurado ou servidor fora) = a mesma tela com o aviso e "Tentar de novo"; o app continua bloqueado.
 */
export default function App() {
  const gate = useAuthGate();
  const [prefs] = usePrefs();
  // "Animações reduzidas" também vale na tela de login (o app logado repete isto, sem mudança de comportamento)
  useEffect(() => { document.documentElement.dataset.motion = prefs.motion; }, [prefs.motion]);
  const { refresh } = gate;
  const signOut = useCallback(async () => { try { await auth.signOut(); } finally { await refresh(); } }, [refresh]); // o erro do "sair" sobe para quem chamou, depois de reler o status
  const user = gate.view === 'signedIn' ? normalizeStatus(gate.status).user : null;
  const ctx = useMemo(() => ({ user, signOut, refresh }), [user?.id, user?.email, user?.name, user?.avatar, user?.provider, signOut, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const app = useMemo(() => <ForgeApp />, []); // o app logado não tem props: as consultas do portão (a cada 30 s e no foco) não o re-renderizam
  if (gate.view === 'loading') return <div className="lg-boot" role="status" aria-label="Carregando o FORGE" />;
  if (gate.view === 'unavailable') {
    const s = gate.status ? normalizeStatus(gate.status) : null;
    const detail = s && !s.configured ? 'O serviço de contas ainda não está configurado nesta instalação.' : 'Não foi possível falar com o serviço de login.';
    return <Login unavailable={{ detail }} onRetry={refresh} retrying={gate.loading} />;
  }
  if (gate.view === 'signedOut') return <Login onSignedIn={refresh} />;
  return <AuthContext.Provider value={ctx}>{app}</AuthContext.Provider>;
}

function ForgeApp() {
  const [navOpen, setNavOpen] = useState(false);
  // conveniências por navegador (o servidor não precisa saber): painel Live aberto e barra lateral recolhida
  const [liveOpen, setLiveOpen] = useState(() => { try { return localStorage.getItem('forge.live.open') !== '0'; } catch { return true; } });
  const [sideHidden, setSideHidden] = useState(() => { try { return localStorage.getItem('forge.side.hidden') === '1'; } catch { return false; } });
  const [liveHidden, setLiveHidden] = useState(() => { try { return localStorage.getItem('forge.live.open') === '0'; } catch { return false; } }); // o usuário ocultou o painel: não abre mais sozinho até ele abrir de novo
  const [liveHint, setLiveHint] = useState(null); // 'build' = o painel abriu sozinho por causa de uma missão (abre na aba Construção); some assim que o usuário abre/fecha o painel
  const toggleLive = useCallback(() => { setLiveHint(null); setLiveOpen((o) => { try { localStorage.setItem('forge.live.open', o ? '0' : '1'); } catch { /* local */ } return !o; }); setLiveHidden((h) => !h); }, []);
  const toggleSide = useCallback(() => { setSideHidden((h) => { try { localStorage.setItem('forge.side.hidden', h ? '0' : '1'); } catch { /* local */ } return !h; }); setTimeout(() => window.dispatchEvent(new Event('resize')), 220); }, []);
  const [focusReq, setFocusReq] = useState(null); // terminal clicado na sidebar: o Cockpit o amplia assim que ele é do workspace aberto
  const [wsMenu, setWsMenu] = useState(null), [cockpitReq, setCockpitReq] = useState(null); // menu e janelas do workspace; o que o menu pede ao Cockpit (abrir terminal ou time)
  const onWorkspaceMenu = useCallback((wsId, at) => setWsMenu({ wsId, ...at, at: Date.now() }), []);
  const onWorkspaceDialog = useCallback((d) => { setNavOpen(false); setDialog(d); }, []); // { type, wsId } = janela de um workspace (WorkspaceActions)
  const desktop = desktopInfo()?.platform === 'darwin';
  const [dialog, setDialog] = useState(null); // 'workspaces' | 'sessions' | { type, wsId } (janela de um workspace) | null (as Configurações são uma página: view 'settings')
  const [settingsTab, setSettingsTab] = useState(() => /^#\/settings\/([a-z-]+)/.exec(location.hash)?.[1] ?? 'perfil'), [settingsKey, setSettingsKey] = useState(0); // #/settings/<seção> abre direto na seção (ex.: #/settings/ferreiro) // a chave refaz a página para ela abrir na aba pedida
  const [ui] = useUi();
  const narrow = useNarrow();
  const menuRef = useRef(null);
  const [prefs, setPref] = usePrefs();
  const auth = useAuth();
  const { error, toast, state, openWorkspaceIds, act, workspaces, terminals, workingIds, setHiddenTerminals, workEnds, notify } = useStore();
  const [view, setView] = useState(() => (location.hash.startsWith('#/settings') ? 'settings' : location.hash.startsWith('#/missions') ? 'missions' : location.hash.startsWith('#/cockpit') ? 'cockpit' : location.hash.startsWith('#/automations') ? 'automations' : 'home')); // página: 'home' (Início, a de abertura: #/ ou #/home) | 'cockpit' (terminais) | 'missions' (central de missões) | 'settings' (Configurações; #/settings: link antigo)
  const backTo = useRef(view === 'settings' ? 'home' : view); // de onde as Configurações foram abertas: o "Voltar" retorna para lá
  const cockpitFrom = useRef(view === 'cockpit' ? 'cockpit' : 'home'); // última página do Cockpit (Início ou Terminais): o "Voltar ao Cockpit" das Missões retorna para lá
  useEffect(() => { if (view === 'home' || view === 'cockpit') cockpitFrom.current = view; }, [view]);
  // Missões v2 (flows): um único polling serve a página Missões e o indicador da barra lateral (visível em qualquer página). `flowsSeenAt` = quando você viu Missões pela última vez: run que termina depois disso aparece como "concluída/falhou" na sidebar até você abrir a página.
  const flowsData = useFlows({ intervalMs: 2500 });
  useEffect(() => { startSmith(); }, []); // o ferreiro: sobe de nível com os tokens de todas as IAs (com o histórico) e reage ao trabalho ao vivo
  useSmithLive({ sessions: terminals?.sessions, workingIds, workEnds, notify }); // martela enquanto há trabalho, fica em pé quando para, comemora no fim e avisa quando sobe de nível
  const [flowsSeenAt, setFlowsSeenAt] = useState(() => Date.now());
  useEffect(() => { if (view === 'missions') setFlowsSeenAt(Date.now()); }, [view, flowsData.flows]);
  const flowTermIds = useMemo(() => flowTerminalIds(flowsData.flows), [flowsData.flows]); // terminais das missões: só aparecem na página Missões
  useEffect(() => { setHiddenTerminals?.(flowTermIds); }, [flowTermIds, setHiddenTerminals]); // e não contam no "terminou" (!) dos workspaces da barra lateral
  // Painel Live abre sozinho quando a equipe do workspace aberto começa a trabalhar (preferência liveAutoOpen). Só setLiveOpen: NÃO grava forge.live.open, não usa focus() nem rola a página.
  const autoOpenLive = useCallback(({ mission }) => { setLiveHint(mission ? 'build' : null); setLiveOpen(true); }, []);
  useLiveAutoOpen({ wsId: state?.activeWorkspace?.id ?? null, flows: flowsData.flows, sessions: terminals?.sessions, workingIds, liveOpen, open: autoOpenLive, hidden: liveHidden });
  const termStream = useMemo(() => createTerminalStream(), []); // UMA conexão SSE de terminais para o Cockpit e para o dock da página Missões (o servidor limita as conexões)
  useEffect(() => () => termStream.close(), [termStream]);
  const goView = useCallback((v) => { setView(v); setNavOpen(false); history.replaceState(null, '', v === 'missions' ? '#/missions' : v === 'automations' ? '#/automations' : v === 'settings' ? '#/settings' : v === 'cockpit' ? '#/cockpit' : location.pathname + location.search); }, []); // Início = sem hash (é o padrão)
  /** "Terminais" de uma missão: abre e ativa o workspace dela e volta ao Cockpit. */
  const openCockpit = useCallback(async (workspaceId) => {
    if (workspaceId) await act(async () => { if (!(openWorkspaceIds ?? []).includes(workspaceId)) await nav.openWorkspace(workspaceId); return nav.activateWorkspace(workspaceId); });
    goView('cockpit');
  }, [act, openWorkspaceIds, goView]);

  // "Animações reduzidas" (preferência) liga o mesmo modo que prefers-reduced-motion: o CSS lê data-motion
  useEffect(() => { document.documentElement.dataset.motion = prefs.motion; }, [prefs.motion]);
  useEffect(() => { if (!narrow) setNavOpen(false); }, [narrow]);
  // de volta ao Cockpit: o layout reaparece, então os terminais se reajustam ao espaço (o mesmo evento que usam ao maximizar)
  useEffect(() => { if (view !== 'cockpit') return undefined; const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 60); return () => clearTimeout(t); }, [view]);
  const closeNav = useCallback(() => { setNavOpen(false); setTimeout(() => menuRef.current?.focus(), 0); }, []);
  const openSettings = useCallback((tab) => { setNavOpen(false); setSettingsTab(typeof tab === 'string' ? tab : 'perfil'); setSettingsKey((k) => k + 1); if (view !== 'settings') backTo.current = view; goView('settings'); }, [view, goView]); // o botão da engrenagem chama com o evento: só texto vale como aba
  // #/rota vinda de fora (menu da bandeja / barra de menus do app desktop): troca de página sem recarregar
  useEffect(() => {
    const on = () => { const h = location.hash; if (h.startsWith('#/settings')) openSettings(/^#\/settings\/([a-z-]+)/.exec(h)?.[1]); else if (h.startsWith('#/missions')) goView('missions'); else if (h.startsWith('#/automations')) goView('automations'); else if (h.startsWith('#/cockpit')) goView('cockpit'); else if (h === '#/home') goView('home'); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [goView, openSettings]);
  const openWorkspaces = useCallback(() => { setNavOpen(false); setDialog('workspaces'); }, []);
  const closeDialog = useCallback(() => setDialog(null), []);
  const closeSettings = useCallback(() => goView(backTo.current === 'settings' ? 'cockpit' : backTo.current), [goView]);
  const backToCockpit = useCallback(() => goView(cockpitFrom.current), [goView]); // Missões é uma página à parte: o botão do topo da lista volta ao centro do FORGE

  const openSessions = useCallback(() => { setNavOpen(false); setDialog('sessions'); }, []);
  const side = { onOpenWorkspaces: openWorkspaces, onOpenSessions: openSessions, onOpenSettings: openSettings, view, onView: goView, flows: flowsData.flows, flowsSeenAt, hiddenIds: flowTermIds, onOpenTerminal: (t) => setFocusReq({ id: t.id, at: Date.now() }), onWorkspaceMenu, menuId: wsMenu?.wsId ?? null, desktop };
  const settings = view === 'settings';
  const showSetup = prefs.setupDone !== true && ui.status.state !== 'loading';
  const authId = auth?.user?.id ?? null;
  const showPrepare = !showSetup && ui.status.state !== 'loading' && !!authId && prefs.aiPrepUser !== authId; // 1º login desta conta do FORGE: prepara as IAs (nas contas novas, o AccountsPanel mostra a mesma tela)
  const start = !showSetup && !showPrepare && ui.status.state !== 'loading' && needsStart(prefs); // tela inicial (Chat ou Terminal): o resto fica inerte por trás (foco e leitor de tela)
  const missions = view === 'missions'; // Missões tem a própria barra lateral (lista de missões + "Voltar ao Cockpit"), também como gaveta nas telas estreitas
  const showSide = !settings && !missions && !narrow && !sideHidden;
  const menu = narrow ? () => setNavOpen(true) : sideHidden ? toggleSide : null; // telas estreitas: gaveta; barra recolhida: reabre
  return (
    <div className={`oc-app fx-app${desktop ? ' is-desktop' : ''}${settings ? ' in-settings' : ''}`}>
      <button type="button" className="skip" onClick={() => document.getElementById('main')?.focus()}>Pular para o conteúdo</button>
      {settings && <DesktopTitleBar />}
      <div className="fx-body" inert={start ? '' : undefined}>
        {showSide && <Sidebar {...side} onCollapse={toggleSide} />}
        {narrow && navOpen && !settings && !missions && <><div className="oc-scrim fx-scrim" onClick={closeNav} aria-hidden="true" /><Sidebar modal onClose={closeNav} {...side} /></>}
        <div className="fx-main">
          {menu && view !== 'cockpit' && !settings && !missions && <button type="button" ref={menuRef} className="fx-ibtn fx-reopen" onClick={menu} aria-label={narrow ? 'Abrir a navegação' : 'Mostrar a barra lateral'} title={narrow ? 'Navegação' : 'Mostrar a barra lateral'}><Icon name={narrow ? 'menu' : 'panel'} size={15} /></button>}
          {error && <div className="banner err" role="alert">{error}</div>}
          {(ui.status.state === 'offline' || ui.status.state === 'error') && <div className="banner err" role="status" data-testid="ui-sync-note">{ui.status.message}</div>}
          {state?.persistence && !state.persistence.ok && (
            <div className="banner err" role="alert">
              O banco não está sendo gravado em disco (erro {state.persistence.error}): o estado só existe em memória. <PersistenceNote incident={state.persistenceIncident} />
            </div>
          )}
          <main id="main" tabIndex={-1} className="oc-content fx-content">
            {/* O Cockpit fica SEMPRE montado (só escondido nas outras páginas): os terminais não são recriados ao voltar, então rolagem e texto digitado se mantêm.
                Escondido, o contêiner mede 0 e o terminal não se reajusta (TerminalGrid só ajusta acima de 40px): nenhum redimensionamento vai ao servidor. */}
            <div className="oc-view fx-view" hidden={view !== 'cockpit'}><Cockpit stream={termStream} hiddenIds={flowTermIds} flows={flowsData.flows} liveHint={liveHint} liveVisible={view === 'cockpit'} onOpenWorkspaces={openWorkspaces} onOpenSettings={openSettings} onOpenSessions={openSessions} liveOpen={liveOpen} onToggleLive={toggleLive} narrow={narrow || sideHidden} onMenu={menu} menuIcon={narrow ? 'menu' : 'panel'} focusRequest={focusReq} onFocusHandled={() => setFocusReq(null)} request={cockpitReq} onRequestHandled={() => setCockpitReq(null)} onWorkspaceMenu={onWorkspaceMenu} onWorkspaceDialog={onWorkspaceDialog} /></div>
            {view === 'home' && <div className="fx-view fx-page"><AsciiBackdrop className="fx-ascii-bg" scene="forge" themeOnly="ascii" cx={0.8} h={4.6} /><Home onOpenWorkspaces={openWorkspaces} onOpenWorkspace={openCockpit} /></div>}
            {view === 'missions' && <div className="fx-view fx-page"><AsciiBackdrop className="fx-ascii-bg" scene="sword" themeOnly="ascii" cx={0.8} cy={0.73} h={2.8} smoke={0.08} /><Missions onOpenCockpit={openCockpit} data={flowsData} stream={termStream} onBack={backToCockpit} backLabel={cockpitFrom.current === 'cockpit' ? 'Terminais' : 'Início'} narrow={narrow}
              side={{ onView: goView, onOpenSessions: openSessions, onOpenSettings: openSettings, onOpenWorkspaces: openWorkspaces, desktop }} /></div>}
            {view === 'automations' && <div className="fx-view fx-page"><Automations narrow={narrow} /></div>}
            {settings && <Settings key={settingsKey} initial={settingsTab} onClose={closeSettings} onOpenWorkspaces={openWorkspaces} />}
          </main>
        </div>
      </div>
      <StatusBar liveOpen={liveOpen} onToggleLive={view === 'cockpit' ? toggleLive : null} />
      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          <span className="toast-ico"><Icon name={toast.kind === 'error' ? 'xCircle' : 'checkCircle'} size={20} /></span>
          <span className="toast-text">{toast.text}</span>
        </div>
      )}
      {start && <StartMode />} {/* primeira tela dentro do FORGE: Chat ou Terminal (uma vez) */}
      {showSetup && <Setup onFinish={() => { if (authId) setPref('aiPrepUser', authId); goView(workspaces?.length ? 'cockpit' : 'home'); }} />}
      {showPrepare && <AiPrepare mode="first" onDone={() => setPref('aiPrepUser', authId)} />} {/* setup animado do 1º uso: só depois de ler as preferências do servidor (sem piscar para quem já usa) */}
      <WorkspaceActions menu={wsMenu} dialog={dialog?.type ? dialog : null} setMenu={setWsMenu} setDialog={onWorkspaceDialog} onRun={setCockpitReq} onGo={() => goView('cockpit')} onOpenSessions={openSessions} onOpenSettings={openSettings} />
      <PrereqModal suspended={!!dialog || view === 'settings' || showSetup} onOpenAccounts={() => openSettings('accounts')} /> {/* se afasta enquanto um diálogo (ex.: Configurações > Contas) está aberto */}
      {dialog === 'workspaces' && <WorkspaceDialog onClose={closeDialog} onPicked={view === 'home' ? () => goView('cockpit') : undefined} />} {/* aberto no Início: escolher ou criar um workspace segue para o Cockpit */}
      {dialog === 'sessions' && <SessionsDialog onClose={closeDialog} />}
    </div>
  );
}
