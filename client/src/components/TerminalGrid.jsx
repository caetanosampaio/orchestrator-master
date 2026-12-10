import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { usePrefs, useLayouts, useLayoutMode, useAutoRestore } from '../hooks.js';
import { orderSessions, mergeOrder, sameList, EMPTY as EMPTY_LAYOUT } from '../layout-state.js';
import { historyRows, resumeBody, needsConfigAck, restorePlan, batchSummary, lastShutdownRestore, lostFromShutdown, attemptKey } from '../session-history.js';
import { paneAccountTag, pickAccount } from '../accounts-view.js';
import { useLimits } from '../use-limits.js';
import { useChosenAccounts } from '../account-choice.js';
import { accountAtLimit, pickReplacement, limitWindow, fmtResetLong } from '../limits-view.js';
import { Btn, Icon } from './ui.jsx';
import { paneUsage, squadUsage } from '../usage-view.js';
import { createTerminalStream, isOld } from '../terminal-stream.js';
import ProviderLogo, { AiIcon } from './ProviderLogo.jsx';
import { aiShortName } from '../provider-catalog.js';
import StatusGlyph from './StatusGlyph.jsx';
import { elapsed, shortPath as shortCwd, dropText } from '../forge-shell.js';
import { paneState, pendingByPane, paneName, shortId, leads, shapeFor, focusPlacement, evenTracks, dragTracks, dividerAt } from '../env-view.js';
import MaestroPopover from './MaestroPopover.jsx';
import SquadGallery from './SquadGallery.jsx';
import { AsciiBackdrop } from './AsciiScene.jsx';
import { Birgona, BirgonaLoader } from './Birgona.jsx';
import { useSquads } from '../use-squads.js';
import { startPlan, slotOptions } from '../squads.js';
import { PRESETS } from '../team-view.js';
import { withoutFlowTerminals } from '../flow-terminals.js';
import { getPrefs } from '../prefs.js';
import { termOptions } from '../themes.js';
import { NO_CHAT_NOTE, chatTitle, newClientId, openedWithoutChat, viewOf } from '../chat-view.js';
import { postMessage, setDraft, setSessionView } from '../use-chat.js';
import ChatPane from './chat/ChatPane.jsx';
import { createLiveStore, parseLive } from '../chat-live.js';
import ChatStart from './chat/ChatStart.jsx';
import ViewChoice from './chat/ViewChoice.jsx';
import { applyWorkspaceView } from './WorkspaceActions.jsx';
import { defaultAi, freeRole, modeOf, needsMode, permById, permChip, permsOf } from '../workspace-menu.js';

// Presets de equipe (team-view.js): o mesmo fluxo abre 2, 4 ou 6 terminais do Claude Code em paralelo, cada um com o seu papel. Os ids gravados continuam duo/squad/full; só o rótulo do squad de quatro virou "Squad".
export const SQUADS = PRESETS.filter((p) => p.id !== 'builder');
const MAX_CHUNK = 60_000; // o servidor aceita até 64 KB por entrada
const FONT_FAMILY = "'Geist Mono Variable', 'Geist Mono', 'Cascadia Mono', Consolas, monospace";
const STATE_LABEL = { working: 'executando', idle: 'ocioso', done: 'concluído', waiting: 'aguardando', exited: 'encerrado', failed: 'falhou', boot: 'iniciando' };

/** Um pane = um terminal xterm ligado ao PTY do servidor: saída por SSE, entrada e tamanho por POST (nunca WebSocket: passa pela checagem de Host/Origin). */
const JOIN_CHOICES = [['builder', 'Construtor'], ['reviewer', 'Revisor'], ['scout', 'Batedor']];
/** Terminal livre num workspace com Maestro: um clique põe no time; quem entrou pode sair. */
function TeamSwitch({ session, sessions, notify, reload }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const hasLead = sessions.some((x) => x.id !== session.id && x.workspaceId === session.workspaceId && x.status === 'running' && x.role === 'maestro');
  const canJoin = session.role === 'assistant' && session.maestro === 'connected' && hasLead;
  if (!canJoin && !session.joined) return null;
  const set = async (role) => {
    setBusy(true);
    try { await api.post(`/api/terminals/${session.id}/team`, { role }); setOpen(false); await reload(); } catch (e) { notify(e.message, 'error'); } finally { setBusy(false); }
  };
  if (session.joined) return <button type="button" className="fx-chip fx-join" disabled={busy} onClick={() => set(null)} title="Volta a ser um terminal livre">Sair do time</button>;
  if (!open) return <button type="button" className="fx-chip fx-join" onClick={() => setOpen(true)} title="O Maestro passa a poder mandar tarefas a este terminal">Entrar no time</button>;
  return (
    <span className="fx-joinset" role="group" aria-label="Entrar no time como" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      {JOIN_CHOICES.map(([id, name]) => <button key={id} type="button" className="fx-chip fx-join" disabled={busy} onClick={() => set(id)}>{name}</button>)}
      <button type="button" className="fx-chip fx-join" onClick={() => setOpen(false)} aria-label="Cancelar">✕</button>
    </span>
  );
}

/**
 * Conta no limite: uma pílula no cabeçalho (ao lado do selo da conta) avisa e oferece continuar a MESMA conversa em outra conta do provider (servidor: POST /api/terminals/:id/switch-account).
 * A conta é a de mais folga (pickReplacement); com só duas, a outra. Sem outra conta fora do limite, só o aviso. Etapa de missão e planejador não trocam (o servidor recusa e o erro vai ao aviso geral).
 */
function AccountLimitSwitch({ session, limits, now, notify, reload }) {
  const [busy, setBusy] = useState(false);
  const prov = session.provider || 'claude';
  const mine = limits?.providers?.find((p) => p.provider === prov)?.accounts ?? [];
  const cur = mine.find((a) => a.id === session.accountId);
  if (session.status !== 'running' || session.role === 'planner' || mine.length < 2 || !accountAtLimit(cur)) return null;
  const next = pickReplacement(limits, prov, session.accountId), lw = limitWindow(cur), back = lw ? fmtResetLong(lw.resetsAt, now) : null;
  const go = async () => {
    setBusy(true);
    try {
      const url = `/api/terminals/${session.id}/switch-account`;
      try { await api.post(url, { accountId: next.id }); } catch (e) {
        if (e?.code !== 'project_config_unreviewed' || !window.confirm(`${e.message}\n\nContinuar mesmo assim?`)) throw e;
        await api.post(url, { accountId: next.id, acknowledgeProjectConfig: true });
      }
      notify(`Conversa continuando na conta ${next.label}.`);
    } catch (e) { notify(e.message, 'error'); } finally { setBusy(false); await reload(); }
  };
  const lwText = lw ? `${cur.label}: ${lw.label} esgotada${back ? `, volta em ${back}` : ''}.` : `${cur.label} está no limite.`;
  if (!next) return <span className="fx-swap static" role="status" title={`${lwText} As outras contas também estão no limite.`}>no limite</span>;
  return <button type="button" className="fx-swap" disabled={busy} onClick={go} aria-label={`${lwText} Continuar esta conversa na conta ${next.label}`} title={`${lwText}\nContinuar esta mesma conversa na conta ${next.label}, sem abrir outro terminal.`}><Icon name="refresh" size={11} /><span>{busy ? 'Trocando…' : next.label}</span></button>;
}

export function TerminalPane({ session, role, state, waiting, maximized, fontSize, stream, onClose, onMaximize, onFocus, onView = null, chatMode = false, visible = true, bare = false, switchOptions = null, onMenu = null, limits = null, limitsNow = Date.now() }) { // onMenu(e): botão direito no cabeçalho = as ações deste terminal; // onView: troca Chat | Terminal (só na grade; os terminais de missão não têm)
  const { noteInteraction, notify, accounts, maestro, terminals, loadTerminals } = useStore();
  const accTag = paneAccountTag(session, accounts); // só quando o provider do terminal tem mais de uma conta
  const hostRef = useRef(null), termRef = useRef(null), fitRef = useRef(null);
  const id = session.id, running = session.status === 'running';
  const live = useMemo(() => createLiveStore(), [id]), chatRef = useRef(false); // contador ao vivo do chat: a linha de status que o agente desenha nesta tela
  const runningRef = useRef(running); runningRef.current = running;
  const [conn, setConn] = useState(() => stream.status?.() ?? 'open');
  useEffect(() => stream.onStatus?.(setConn), [stream]); // 'reconnecting' aparece discreto no cabeçalho
  const [started, setStarted] = useState(false); // false até chegar a primeira saída: o Claude Code leva alguns segundos para iniciar (vários ao mesmo tempo, mais)
  // Autocorreção do tamanho: o PTY nasce com um tamanho padrão (e reabre assim depois de reiniciar o servidor); se o tamanho que o servidor informa diverge do que o xterm ocupa de verdade, reenvia o
  // do xterm sem precisar ampliar/restaurar o painel na mão. Só com o painel visível e depois da 1ª saída; uma tentativa por par de tamanhos (o servidor limita cols/rows: nunca vira laço).
  const syncTried = useRef('');
  useEffect(() => {
    const term = termRef.current, host = hostRef.current;
    if (!term || !host || !running || !started || host.clientWidth <= 40 || host.clientHeight <= 40) return undefined;
    if (term.cols === session.cols && term.rows === session.rows) return undefined;
    const key = `${term.cols}x${term.rows}>${session.cols}x${session.rows}`;
    if (syncTried.current === key) return undefined;
    const t = setTimeout(() => { syncTried.current = key; noteInteraction(id); api.post(`/api/terminals/${id}/resize`, { cols: term.cols, rows: term.rows }).catch(() => {}); }, 300);
    return () => clearTimeout(t);
  }, [session.cols, session.rows, running, started, id]); // eslint-disable-line react-hooks/exhaustive-deps -- noteInteraction é estável

  useEffect(() => {
    const host = hostRef.current; if (!host) return undefined;
    const term = new Terminal({ fontFamily: FONT_FAMILY, fontSize, lineHeight: 1.2, cursorBlink: true, scrollback: 5000, ...termOptions(getPrefs().theme), allowProposedApi: false });
    const fit = new FitAddon(); term.loadAddon(fit); term.open(host);
    termRef.current = term; fitRef.current = fit;
    const doFit = () => { try { if (host.clientWidth > 40 && host.clientHeight > 40) fit.fit(); } catch { /* sem layout ainda */ } };
    doFit();
    // a fonte web carrega sob demanda: se o xterm mediu a célula com a fonte reserva (no Mac não existem Cascadia/Consolas), as colunas/linhas ficam erradas e o texto desalinha.
    // Quando a Geist Mono chega, força a remedição (o xterm ignora a opção se o valor não muda, por isso o desvio por 'monospace') e reajusta.
    let gone = false;
    try {
      if (document.fonts && !document.fonts.check(`${fontSize}px 'Geist Mono Variable'`)) {
        document.fonts.load(`${fontSize}px 'Geist Mono Variable'`).then(() => { if (gone) return; term.options.fontFamily = 'monospace'; term.options.fontFamily = FONT_FAMILY; doFit(); }).catch(() => {});
      }
    } catch { /* sem a API de fontes: segue com a medição atual */ }

    // entrada: uma fila só, para as teclas chegarem na ordem em que foram digitadas
    let chain = Promise.resolve();
    // Recusa (409 "ainda iniciando", terminal encerrado, rede) não pode ser silenciosa: avisa, no máximo 1 vez a cada 3 s por terminal, e a fila segue na ordem
    let lastWarn = 0;
    const warn = (e) => {
      const now = Date.now(); if (now - lastWarn < 3000) return; lastWarn = now;
      const why = e?.status === 409 ? 'o terminal ainda está iniciando ou já foi encerrado' : e?.message || 'falha de conexão com o servidor';
      notify(`A tecla não foi enviada para "${session.title}": ${why}.`, 'error');
    };
    const send = (data) => { for (let i = 0; i < data.length; i += MAX_CHUNK) { const part = data.slice(i, i + MAX_CHUNK); chain = chain.then(() => api.post(`/api/terminals/${id}/input`, { data: part })).catch(warn); } };
    // tudo que o xterm escreve no PTY (teclas, colar, relatórios de foco e de mouse) é interação da interface: o redesenho que o Claude Code faz em resposta não é trabalho
    // Reconstruir a tela de um terminal que JÁ existia reproduz a saída antiga, e nela estão as PERGUNTAS que o Claude Code fez ao terminal na partida (identificação, posição do cursor,
    // foco). O xterm responderia a todas de novo, e essas respostas chegariam ao Claude Code VIVO como teclas (vários ESC seguidos abrem o seletor de mensagens: o cursor some e as letras
    // são ignoradas). Por isso, durante o replay de um terminal com mais de REPLAY_QUIET_MS de vida o xterm fica mudo. Terminal recém-criado continua respondendo: o Claude Code espera isso.
    let muted = false;
    const inputSub = term.onData((d) => { if (muted) return; noteInteraction(id); if (runningRef.current) send(d); });

    // Modo chat: a cada escrita (no máximo 4 vezes por segundo) lê as últimas linhas da tela e procura a linha de status do agente (tempo e tokens, chat-live.js).
    // Só lê a tela; no modo terminal não faz nada.
    let liveTimer = null;
    const readLive = () => {
      liveTimer = null; if (!chatRef.current) return;
      try { const b = term.buffer.active, lines = []; for (let y = Math.max(0, b.baseY + term.rows - 30); y < b.baseY + term.rows; y++) lines.push(b.getLine(y)?.translateToString(true) ?? ''); live.set(parseLive(lines)); } catch { live.set(null); }
    };
    const parsedSub = term.onWriteParsed(() => { if (chatRef.current && !liveTimer) liveTimer = setTimeout(readLive, 250); });

    // tamanho: o servidor limita cols/rows; só enviamos quando mudou, com pequeno atraso
    let timer = null, last = '';
    const pushSize = () => { const key = `${term.cols}x${term.rows}`; if (key === last || !runningRef.current) return; last = key; noteInteraction(id); api.post(`/api/terminals/${id}/resize`, { cols: term.cols, rows: term.rows }).catch(() => {}); };
    const sizeSub = term.onResize(() => { clearTimeout(timer); timer = setTimeout(pushSize, 150); });
    const ro = new ResizeObserver(() => doFit()); ro.observe(host);
    timer = setTimeout(pushSize, 200);

    // saída: UMA conexão compartilhada para todos os panes (o navegador limita ~6 por origem); a tela já impressa chega no onReset, então recarregar a página não perde nada
    const unsub = stream.subscribe(id, {
      onReset: (text) => { muted = isOld(session.startedAt); term.reset(); if (text) { term.write(text, () => { muted = false; }); setStarted(true); } else muted = false; },
      onData: (d) => { term.write(d); setStarted(true); },
      onExit: (c) => { term.write(`\r\n\x1b[2m[processo encerrado${c === null || c === undefined ? '' : `, código ${c}`}]\x1b[0m\r\n`); },
    });
    return () => { gone = true; clearTimeout(timer); clearTimeout(liveTimer); ro.disconnect(); unsub(); inputSub.dispose(); parsedSub.dispose(); sizeSub.dispose(); term.dispose(); termRef.current = null; fitRef.current = null; };
  }, [id, stream]); // eslint-disable-line react-hooks/exhaustive-deps -- o tamanho da fonte tem efeito próprio (abaixo): recriar o terminal perderia a tela

  // fonte (preferência): vale na hora, sem recriar o terminal
  useEffect(() => {
    const term = termRef.current; if (!term || term.options.fontSize === fontSize) return;
    term.options.fontSize = fontSize;
    try { fitRef.current?.fit(); } catch { /* sem layout */ }
  }, [fontSize]);

  // tema: vale na hora, sem recriar o terminal (a tela já impressa é repintada)
  const [{ theme }] = usePrefs();
  useEffect(() => { const term = termRef.current; if (term) Object.assign(term.options, termOptions(theme)); }, [theme]);

  // ao maximizar/restaurar o espaço muda: reajusta depois do layout
  useEffect(() => { const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 60); return () => clearTimeout(t); }, [maximized]);

  // Modo chat: a conversa cobre o corpo, e o xterm continua MONTADO e do mesmo tamanho por trás (é ele que responde às perguntas iniciais da CLI). Ao voltar, reajusta depois do layout.
  const asChat = !!onView && session.view === 'chat';
  chatRef.current = asChat;
  const [dropped, setDropped] = useState(null);
  const wasChat = useRef(asChat);
  useEffect(() => {
    if (asChat) { wasChat.current = true; return undefined; }
    const back = wasChat.current; wasChat.current = false; // voltou do chat: o foco vai para o terminal (o clique no alternador ficaria com ele e as teclas se perderiam)
    const t = setTimeout(() => { const host = hostRef.current; try { if (host && host.clientWidth > 40 && host.clientHeight > 40) fitRef.current?.fit(); } catch { /* sem layout ainda */ } window.dispatchEvent(new Event('resize')); if (back) termRef.current?.focus(); }, 60);
    return () => clearTimeout(t);
  }, [asChat]);

  // Soltar arquivos (do Finder/Explorer ou a miniatura da captura de tela) no terminal: o caminho vai para a entrada do agente. Só no app desktop
  // (o navegador não revela o caminho do arquivo); no navegador avisa em vez de falhar calado.
  const [dropping, setDropping] = useState(false);
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  const onDragOver = (e) => { if (!hasFiles(e) || !running) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (!dropping) setDropping(true); };
  const onDragLeave = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropping(false); };
  const onDrop = (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); setDropping(false);
    if (!running) return;
    const desk = window.forgeDesktop, paths = [...e.dataTransfer.files].map((f) => desk?.pathForFile?.(f) || '').filter(Boolean);
    if (!paths.length) { notify(desk ? 'Não foi possível ler o caminho do arquivo solto.' : 'Soltar arquivos num terminal funciona no app desktop do Forge (o navegador não revela o caminho).', 'error'); return; }
    noteInteraction(id);
    if (asChat) { setDropped((d) => ({ n: (d?.n ?? 0) + 1, text: dropText(paths, desk?.platform), paths })); return; } // no chat o caminho entra nos anexos do campo de mensagem
    api.post(`/api/terminals/${id}/input`, { data: dropText(paths, desk?.platform) }).then(() => termRef.current?.focus()).catch((err) => notify(`O arquivo não foi enviado para "${session.title}": ${err?.message || 'erro'}.`, 'error'));
  };
  const use = paneUsage(session.usage);
  const boot = running && !started; // ainda sem a primeira saída: o processo existe, mas o Claude Code não terminou de iniciar
  const shown = boot ? 'boot' : state;
  const label = boot ? STATE_LABEL.boot : state === 'exited' ? (session.exitCode === null || session.exitCode === undefined ? 'encerrado' : `encerrado (${session.exitCode})`) : state === 'failed' ? (Number.isInteger(session.exitCode) ? `falhou (${session.exitCode})` : 'erro do agente') : STATE_LABEL[state];
  const nm = paneName(session, role), hasUse = !!session.usage && Number.isFinite(session.usage.total);
  const sid = shortId(id), isLead = leads(session, maestro); // o ID curto é o que se diz ao Maestro ("manda para o 5e03")
  const wait = waiting?.[0], waitText = wait ? String(wait.text ?? wait.note ?? '').replace(/\s+/g, ' ').trim() : '';
  const waitTitle = waiting?.length ? `Aguardando a sua decisão: ${waiting.map((t) => t.text || t.note || t.id).join(' | ')}\nAprove ou recuse no painel do Maestro.` : '';
  return (
    <section className={`oc-pane fx-pane st-${state}${waiting?.length ? ' has-wait' : ''}${maximized ? ' max' : ''}`} aria-label={`${asChat ? 'Conversa' : 'Terminal'} ${session.title}, ${label}${waiting?.length ? ', aguardando a sua decisão' : ''}`} onMouseDownCapture={() => noteInteraction(id)} onFocusCapture={() => noteInteraction(id)} onBlurCapture={() => noteInteraction(id)} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      {dropping && <div className="fx-drop" aria-hidden="true"><span>Solte para enviar a {session.title}</span></div>}
      {!(asChat && bare) && <header className="oc-ph fx-ph" onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu(e); } : undefined} onDoubleClick={(e) => { if (!e.target.closest('button')) onMaximize(); }} title={asChat ? session.title : `${session.title}\n${session.cwd}${session.branch ? `\nBranch ${session.branch}` : ''}\nProcesso ${session.pid}`}>
        <span className={`fx-pstate st-${shown}`} role="status" aria-label={label}><StatusGlyph state={shown} size={13} /></span>
        <ProviderLogo id={session.provider || 'claude'} size={13} title={session.providerLabel || 'Claude Code'} />
        <b className="fx-ptitle">{nm.name}</b>
        {nm.role && !isLead && <span className="fx-chip">{nm.role}</span>}{/* quem age como Maestro mostra só a tag Maestro: um terminal Livre que vira Maestro não fica com as duas */}
        {isLead && <span className="fx-chip fx-lead" title="Este terminal é o Maestro: ele distribui tarefas aos outros">Maestro</span>}
        <button type="button" className="fx-chip fx-tid" title={`ID do terminal: ${id}
Clique para copiar`} aria-label={`Copiar o ID do terminal ${sid}`} onClick={() => navigator.clipboard?.writeText(id).then(() => notify(`ID ${id} copiado.`), () => notify('Não foi possível copiar o ID.', 'error'))}>{sid}</button>
        {running && !asChat && <TeamSwitch session={session} sessions={terminals?.sessions ?? []} notify={notify} reload={loadTerminals} />}
        <span className="fx-pmeta">{(asChat ? [label] : [label, session.model, elapsed(session.startedAt)]).filter(Boolean).join(' · ')}</span>
        {waiting?.length > 0 && <span className="fx-chip warn fx-pwait" role="status" title={waitTitle}>{waiting.length > 1 ? `${waiting.length} tarefas aguardando você` : waitText ? `Aguardando você: ${waitText}` : 'Aguardando você'}</span>}
        <span className="oc-pgrow" />
        {conn === 'reconnecting' && <span className="fx-pmeta warn" role="status" title="A conexão com os terminais caiu; tentando de novo automaticamente.">reconectando…</span>}
        {running && limits && <AccountLimitSwitch session={session} limits={limits} now={limitsNow} notify={notify} reload={loadTerminals} />}
        {accTag && <span className="fx-chip" title={`Conta: ${accTag}`}><span className="sr">Conta: </span>{accTag}</span>}
        {session.fullAccess === true && !asChat && <span className="fx-chip warn" title="Acesso total: este agente executa sem pedir confirmação de permissão">acesso total</span>}
        {session.worktreeId && !asChat && <span className="fx-chip" title={session.branch ? `Worktree próprio na branch ${session.branch}` : 'Roda num worktree próprio'}>{session.branch ? shortCwd(session.branch) : 'worktree'}</span>}
        {!asChat && permChip(session) && <span className="fx-chip" title={`Permissões com que este terminal abriu: ${permById(session.permission).text}`}>{permChip(session)}</span>}
        {/* o modo é do workspace; aqui só esta sessão troca de visão, sem reiniciar */}
        {onView && session.chat === 'full' && <button type="button" className="fx-ibtn sm" onClick={() => onView(asChat ? 'terminal' : 'chat')} aria-label={asChat ? 'Ver esta conversa no terminal' : chatMode ? 'Voltar ao chat' : 'Ver este terminal como chat'} title={asChat ? 'Ver no terminal' : chatMode ? 'Voltar ao chat' : 'Ver como chat'}><Icon name={asChat ? 'terminal' : 'chat'} size={13} /></button>}
        {hasUse && !asChat && <span className="fx-pmeta" title={use.title}><span className="sr">Consumo: </span>{use.tokens} tok<span aria-hidden="true"> · </span><span className="sr">custo </span>{use.cost}</span>}
        <span className="fx-pacts">
          {onFocus && <button type="button" className="fx-ibtn sm" onClick={onFocus} aria-label="Colocar este terminal em foco" title="Colocar em foco"><Icon name="fit" size={13} /></button>}
          <button type="button" className="fx-ibtn sm" onClick={onMaximize} aria-label={maximized ? 'Restaurar o terminal' : 'Ampliar o terminal'} title={maximized ? 'Restaurar (duplo clique no cabeçalho)' : 'Ampliar (duplo clique no cabeçalho)'}><Icon name={maximized ? 'restore' : 'fit'} size={13} /></button>
          {onClose && <button type="button" className="fx-ibtn sm close" onClick={onClose} aria-label={running ? 'Encerrar o terminal' : 'Remover o terminal'} title={running ? 'Encerrar' : 'Remover'}><Icon name="close" size={13} /></button>}
        </span>
      </header>}
      <div className={`oc-pbody${asChat ? ' is-chat' : ''}`} ref={hostRef}>{asChat && <ChatPane autonomous={maestro?.autonomous === true} session={session} stream={stream} visible={visible} onTerminal={() => onView('terminal')} dropped={dropped} options={switchOptions} live={live} />}{running && !started && !asChat && <div className="oc-boot fx-boot" role="status"><StatusGlyph state="boot" size={14} />Iniciando {session.providerLabel || 'o agente'}…</div>}</div>
    </section>
  );
}

/** Divisor arrastável entre duas trilhas (mouse, toque e setas do teclado; duplo clique restaura). */
function Gutter({ axis, index, tracks, onTracks, gridRef, style, label }) {
  const onDown = (e) => {
    e.preventDefault();
    const el = e.currentTarget, g = gridRef.current; if (!g) return;
    el.setPointerCapture?.(e.pointerId);
    const start = tracks, size = axis === 'x' ? g.clientWidth : g.clientHeight, total = start.reduce((s, x) => s + x, 0), p0 = axis === 'x' ? e.clientX : e.clientY;
    g.classList.add('dragging');
    const move = (ev) => onTracks(dragTracks(start, index, (((axis === 'x' ? ev.clientX : ev.clientY) - p0) / size) * total));
    const up = () => { g.classList.remove('dragging'); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const onKey = (e) => {
    const dec = axis === 'x' ? 'ArrowLeft' : 'ArrowUp', inc = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
    if (e.key !== dec && e.key !== inc) return;
    e.preventDefault(); onTracks(dragTracks(tracks, index, e.key === inc ? 0.1 : -0.1));
  };
  return <div className={`oc-gutter ${axis}`} style={style} role="separator" aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'} aria-label={label} tabIndex={0} onPointerDown={onDown} onKeyDown={onKey} onDoubleClick={() => onTracks(evenTracks(tracks.length))} title="Arraste para redimensionar (duplo clique restaura)" />;
}


/** Aba de um terminal na faixa de abas (como as abas de arquivo do Orca): glifo de estado, logo do agente e nome; a ativa é o terminal ampliado. */
function TermTab({ s, state, on, onPick, onClose, onMenu = null }) { // onMenu(e): botão direito = as ações deste terminal
  return (
    <div className={`fx-tab${on ? ' on' : ''} st-${state}`} role="presentation" onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu(e); } : undefined}>
      <button type="button" role="tab" aria-selected={on} className="fx-tab-b" onClick={onPick} title={`${s.title}${s.model ? ` · ${s.model}` : ''}`}>
        <StatusGlyph state={state} size={12} /><ProviderLogo id={s.provider || 'claude'} size={12} /><span>{s.title}</span>
      </button>
      <button type="button" className="fx-tab-x" onClick={onClose} aria-label={`${s.status === 'running' ? 'Encerrar' : 'Remover'} ${s.view === 'chat' ? 'a conversa' : 'o terminal'} ${s.title}`} title={s.status === 'running' ? 'Encerrar' : 'Remover'}><Icon name="close" size={11} /></button>
    </div>
  );
}

export default function TerminalGrid({ onOpenWorkspaces, onOpenSettings, onOpenSessions, stream: shared = null, liveOpen = false, onToggleLive = null, narrow = false, onMenu = null, menuIcon = 'menu', focusRequest = null, onFocusHandled = null, request = null, onRequestHandled = null, onWorkspaceMenu = null, onWorkspaceDialog = null, hiddenIds = null }) {
  const { state, workspaces, act, refresh, notify, terminals, maestro, setMaestro, workingIds, loadTerminals, accounts, lastAccount, loadAccounts } = useStore();
  const { limits, now: limitsNow } = useLimits(); // uma só consulta para a grade inteira (aviso de conta no limite em cada cabeçalho)
  const [prefs, setPref] = usePrefs();
  const [busy, setBusy] = useState(false);
  // Conta por provider ao abrir terminais: a escolhida no seletor (nesta sessão da tela), senão a última usada (servidor). Sem nenhuma das duas, o servidor escolhe a única ou responde account_required.
  const chosenAccount = useChosenAccounts(); // a conta dos próximos terminais é escolhida no rodapé (limites por conta)
  const accountFor = (p) => pickAccount({ accounts, provider: p, chosen: chosenAccount[p], lastUsed: lastAccount });
  const sq = useSquads(); // equipes salvas (/api/team-templates); a gestão delas mora em Configurações > Equipes
  const [launchingId, setLaunchingId] = useState(null);
  const [layouts, layoutActions, layoutsReady] = useLayouts(); // layout por workspace (ordem, ampliado, trilhas), no servidor
  const [stranded, setStranded] = useState([]); // sessões que a restauração automática NÃO conseguiu trazer de volta (falha ou sem vaga), com o motivo: o aviso fica na barra até voltarem
  const [restorable, setRestorable] = useState(null); // sessões deste workspace que estavam abertas e podem voltar
  const [autoRestore] = useAutoRestore(); // restaurar sozinho as sessões do último encerramento ao entrar no workspace (liga/desliga em Configurações > Histórico de sessões)
  const attempted = useRef(new Set()), autoBusy = useRef(false); // 'já tentei' por registro+instante: uma sessão não é reaberta em laço nem notificada duas vezes
  const [focusBy, setFocusBy] = useState({}); // workspaceId -> id do terminal em foco (modo Foco)
  const ws = state?.activeWorkspace;
  const own = useMemo(() => (shared ? null : createTerminalStream()), [shared]); // uma conexão SSE para todos os terminais (o Cockpit a compartilha com o painel Live)
  useEffect(() => () => own?.close(), [own]);
  const stream = shared ?? own;
  const waitingBy = useMemo(() => pendingByPane(maestro?.tasks), [maestro]);
  const pendingIds = useMemo(() => new Set(waitingBy.keys()), [waitingBy]);

  const roles = terminals?.roles ?? [], byRole = Object.fromEntries(roles.map((r) => [r.id, r]));
  const isolate = prefs.isolate;
  const providers = terminals?.providers ?? [];
  const provider = defaultAi(workspaces?.find((w) => w.id === ws?.id) ?? ws, providers, prefs.provider); // agente padrão ao abrir um terminal sem escolha da vaga (os times de Configurações trazem o agente de cada vaga)
  const sessions = useMemo(() => withoutFlowTerminals(terminals?.sessions, hiddenIds), [terminals?.sessions, hiddenIds]); // terminais de missões ficam na página Missões, fora desta grade
  // Sessões do workspace + tópico ativos. As demais seguem rodando e MONTADAS (ocultas): trocar de aba ou de tópico nunca encerra nem remonta terminal.
  const wsRec = workspaces?.find((w) => w.id === ws?.id) ?? ws; // os ajustes do workspace (modo, permissão, IA) vêm da lista, relida a cada gravação
  const wsView = viewOf({ view: modeOf(wsRec, prefs.view) }); // visão em que os PRÓXIMOS terminais deste workspace abrem
  const [galleryFor, setGalleryFor] = useState(null); // modo chat sem sessões: "Abrir uma equipe" mostra a galeria deste workspace
  const hadPanes = useRef(false);
  const warned = useRef(new Set()); // aviso "esta IA ainda não tem chat": uma vez por workspace e IA
  const topicId = null; // a interface não usa mais tópicos: o workspace mostra todos os terminais dele e os novos nascem sem tópico
  const where = ws?.displayName || ws?.name || '';
  const L = (ws && layouts[ws.id]) || EMPTY_LAYOUT;
  const mine = ws ? orderSessions(sessions.filter((s) => s.workspaceId === ws.id), L.order) : []; // ordem salva (id da sessão); o DOM não muda de ordem: a posição visual vem do CSS `order`
  const mineIdx = new Map(mine.map((s, i) => [s.id, i]));
  const live = sessions.filter((s) => s.status === 'running').length;
  const liveMine = mine.filter((s) => s.status === 'running').length;
  const room = (terminals?.maxSessions ?? 8) - live;
  const total = squadUsage(mine);
  const [mode] = useLayoutMode(ws?.id); // escolhido em Configurações > Visualização
  const maxId = L.maximized ? (mine.find((s) => s.recordId === L.maximized)?.id ?? null) : null;

  // layout da grade: trilhas por formato (1x1, 2x1, 2x2, 3x2…); ao mudar o número de terminais volta a divisões iguais
  const focusIdx = Math.max(0, mine.findIndex((x) => x.id === (ws && focusBy[ws.id])));
  const focusPlan = mode === 'focus' && !maxId ? focusPlacement(mine.length, focusIdx) : null;
  const shape = maxId || focusPlan ? shapeFor('auto', 1) : shapeFor(mode, mine.length);
  const key = `${shape.cols}x${shape.rows}`;
  const baseLayout = useMemo(() => ({ cols: evenTracks(shape.cols), rows: evenTracks(shape.rows) }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = L.grids[key]; // trilhas salvas POR WORKSPACE e por formato; só valem se baterem com o formato atual
  const cur = saved && saved.cols.length === shape.cols && saved.rows.length === shape.rows ? saved : baseLayout;
  const setAxis = (axis, tracks) => { if (ws) layoutActions.setGrid(ws.id, key, { ...cur, [axis]: tracks }); };

  // ordem dos terminais abertos deste workspace: salva só depois de ler a do servidor; mantém quem não está vivo agora (restauração) e acrescenta os novos
  const liveIds = mine.map((s) => s.recordId).filter(Boolean);
  useEffect(() => {
    if (!ws || !layoutsReady || !liveIds.length) return;
    const next = mergeOrder(L.order, liveIds);
    if (!sameList(next, L.order)) layoutActions.setOrder(ws.id, next);
  }, [ws?.id, layoutsReady, liveIds.join(','), L.order.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  // aviso no workspace vazio: há sessões que estavam abertas e podem voltar (usa o histórico que o servidor já mantém)
  useEffect(() => {
    if (!ws || mine.length > 0) { setRestorable(0); return undefined; }
    let alive = true;
    api.get('/api/terminals/history').then((d) => { if (alive) setRestorable(historyRows({ history: d?.sessions, workspaceId: ws.id }).restore.length); }).catch(() => { if (alive) setRestorable(0); });
    return () => { alive = false; };
  }, [ws?.id, mine.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Restauração automática: workspace aberto, sem nenhum terminal, e o servidor diz que há sessões do último encerramento retomáveis. Nunca confirma sozinha a configuração de projeto não revisada.
  useEffect(() => {
    if (!ws || !autoRestore || !layoutsReady || !terminals || mine.length > 0 || autoBusy.current) return undefined;
    let alive = true; const wsId = ws.id;
    (async () => {
      let d; try { d = await api.get('/api/terminals/history'); } catch { return; }
      if (!alive) return;
      const rows = historyRows({ history: d?.sessions, workspaceId: wsId });
      const fresh = lastShutdownRestore(rows.restore).filter((r) => !attempted.current.has(attemptKey(r)));
      // estava aberta e o servidor bloqueou: antes sumia sem aviso; agora a barra diz o motivo
      const lost = lostFromShutdown(rows).filter((x) => !attempted.current.has(`lost:${x.id}`)); for (const x of lost) attempted.current.add(`lost:${x.id}`);
      if (lost.length) setStranded((cur) => [...cur, ...lost.filter((x) => !cur.some((c) => c.id === x.id))]);
      if (!fresh.length || autoBusy.current) return;
      const live = (terminals?.sessions ?? []).filter((x) => x.status === 'running').length;
      const plan = restorePlan(orderSessions(fresh, L.order, (r) => r.id), (terminals?.maxSessions ?? 10) - live);
      for (const r of fresh) attempted.current.add(attemptKey(r));
      if (!plan.open.length) return;
      autoBusy.current = true;
      notify(`Restaurando ${plan.open.length} ${plan.open.length === 1 ? 'sessão' : 'sessões'} de ${where} do ponto onde pararam…`);
      const results = [];
      try {
        for (const r of plan.open) {
          try { await api.post('/api/terminals/resume', resumeBody({ recordId: r.id, reopen: r.reopen })); results.push({ row: r, ok: true }); } catch (e) {
            const limit = e?.status === 409 && /Limite de/.test(e.message || '');
            results.push({ row: r, ok: false, error: limit ? 'limite de terminais' : needsConfigAck(e) ? 'precisa da sua confirmação: abra o Histórico' : (e?.message || 'erro') });
            if (limit) break;
          }
        }
      } finally {
        autoBusy.current = false;
        const sum = batchSummary(results, plan.skipped.length); notify(sum.text, sum.kind); loadTerminals();
        setStranded((cur) => [...cur.filter((c) => !results.some((x) => x.row.id === c.id) && !plan.skipped.some((x) => x.id === c.id)), ...results.filter((x) => !x.ok).map((x) => ({ id: x.row.id, title: x.row.title, why: x.error || 'erro' })), ...plan.skipped.map((x) => ({ id: x.id, title: x.title, why: 'faltou vaga (limite de terminais)' }))]);
      }
    })();
    return () => { alive = false; };
  }, [ws?.id, autoRestore, layoutsReady, !!terminals, mine.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // o aviso some quando a sessão volta (ou deixa de ser restaurável) e ao trocar de workspace
  useEffect(() => { setStranded([]); }, [ws?.id]);
  useEffect(() => {
    if (!stranded.length || !ws) return undefined;
    let alive = true;
    api.get('/api/terminals/history').then((d) => {
      if (!alive) return;
      const hr = historyRows({ history: d?.sessions, workspaceId: ws.id }), still = new Set([...hr.restore, ...hr.others.filter((r) => r.state === 'interrupted')].map((r) => r.id)); // bloqueada continua avisando até voltar
      setStranded((cur) => { const next = cur.filter((x) => still.has(x.id)); return next.length === cur.length ? cur : next; });
    }).catch(() => {});
    return () => { alive = false; };
  }, [mine.length, stranded.length, ws?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const gridRef = useRef(null);

  const opening = useRef(false); // trava síncrona: dois cliques seguidos nunca abrem duas vezes (o estado `busy` só vale depois da renderização)
  const nextSquad = () => 1 + Math.max(0, ...sessions.filter((x) => x.view !== 'chat').map((x) => Number(/ S(\d+)\.\d+$/.exec(x.title)?.[1] ?? 0))); // a conversa leva o assunto no título: não conta
  /** Abre os terminais. `join` = chave de squad (session.squadId) de um squad ATIVO deste workspace: o terminal entra no worktree dele. Devolve false se não abriu nada por decisão/trava. */
  const open = async (list, { squad = false, join = null, confirmMore = true, provider: useProvider = provider, providers: perSlot = null, models: perModel = null, efforts: perEffort = null, templateId = null, slotIndexes = null, accountId: forcedAccount = null, view = null, permission = null, title = null, titleAuto = false, onSession = null, okNote = null } = {}) => {
    if (opening.current) return false;
    if (!ws) { onOpenWorkspaces?.(); return false; }
    if (squad && confirmMore && liveMine > 0 && !window.confirm(`Já há ${liveMine} ${liveMine === 1 ? 'terminal ativo' : 'terminais ativos'} em ${where}. Abrir MAIS ${list.length} terminais de uma nova equipe?`)) return false;
    opening.current = true; setBusy(true);
    const n = squad ? nextSquad() : null;
    if (list.length > 1) notify(`Abrindo ${list.length} terminais; o agente leva alguns segundos para iniciar em cada um.`);
    try {
      // em paralelo: cada terminal é um processo próprio; as falhas são individuais. Os do squad levam o número dele no título (ex.: Construtor S1)
      const editors = list.filter((r) => byRole[r]?.edits).length;
      // Worktree DESLIGADO = automático: o servidor dá worktree próprio a cada agente que edita assim que há mais de um no workspace (qualquer agente); LIGADO = worktree sempre, um squad compartilha UM.
      // time salvo/pronto: `templateId` + `slotIndex` da vaga (sempre os dois juntos) e o servidor aplica as skills e a instrução do time, conferindo papel e agente da vaga
      const slotOfTeam = (i) => (templateId && Number.isInteger(slotIndexes?.[i]) ? { templateId, slotIndex: slotIndexes[i] } : {});
      const accOf = (i) => { const slotProv = (perSlot && perSlot[i]) || useProvider, id = forcedAccount && slotProv === useProvider ? forcedAccount : ws?.balanceAccounts?.includes(slotProv) ? null : accountFor(slotProv); /* divisão ligada: o servidor escolhe a conta */ return id ? { accountId: id } : {}; };
      const spawn = (r, i, ack, squadId) => api.post('/api/terminals', { role: r, provider: (perSlot && perSlot[i]) || useProvider, ...accOf(i), ...(perModel?.[i] ? { model: perModel[i] } : {}), ...(perEffort?.[i] ? { effort: perEffort[i] } : {}), ...slotOfTeam(i), isolate: isolate ? true : 'auto', ...(!isolate && editors > 1 ? { expectEditors: editors } : {}), ...(squadId ? { squadId } : {}), workspaceId: ws.id, topicId, ...(view ? { view } : {}), ...(permission ? { permission, ...(permission === 'bypass' ? { acknowledgeBypass: true } : {}) } : {}), ...(ack ? { acknowledgeProjectConfig: true } : {}), ...(n ? { title: `${byRole[r]?.label ?? r} S${n}.${i + 1}`, titleAuto: true } : title ? { title, ...(titleAuto ? { titleAuto: true } : {}) } : {}) }); // titleAuto: nome provisório, o servidor o troca pelo assunto da conversa
      // Worktree: um squad inteiro compartilha UM worktree. O 1º terminal o cria; os outros entram nele (esperam o 1º para saber o id). Terminal avulso continua com o seu.
      let rs;
      if (isolate && squad && list.length > 1) {
        const head = await Promise.allSettled([spawn(list[0], 0, false)]);
        const squadId = head[0].status === 'fulfilled' ? head[0].value?.session?.squadId : null;
        const tail = squadId ? await Promise.allSettled(list.slice(1).map((r, i) => spawn(r, i + 1, false, squadId))) : list.slice(1).map(() => ({ status: 'rejected', reason: head[0].reason ?? new Error('o worktree do squad não foi criado') }));
        rs = [...head, ...tail];
      } else rs = await Promise.allSettled(list.map((r, i) => spawn(r, i, false, join)));
      // M3: configuração executável do projeto não revisada no Git: o servidor recusa e só abre com a confirmação explícita (uma pergunta para o lote inteiro)
      const held = rs.map((x, i) => (x.status === 'rejected' && x.reason?.code === 'project_config_unreviewed' ? i : -1)).filter((i) => i >= 0);
      if (held.length && window.confirm(`${rs[held[0]].reason.message}\n\nAbrir ${held.length === 1 ? 'o terminal' : `os ${held.length} terminais`} mesmo assim?`)) {
        const again = await Promise.allSettled(held.map((i) => spawn(list[i], i, true)));
        held.forEach((i, k) => { rs[i] = again[k]; });
      }
      for (const x of rs) if (x.status === 'fulfilled' && x.value?.warning) notify(x.value.warning, 'error'); // ex.: sem Git, o isolamento automático não pôde criar o worktree
      let said = rs.some((x) => x.status === 'fulfilled' && x.value?.warning);
      for (const x of rs) {
        const ses = x.status === 'fulfilled' ? x.value?.session : null; if (!ses) continue;
        const key = `${ws.id}|${ses.provider ?? ''}`;
        if (openedWithoutChat(view ?? wsView, ses) && !warned.current.has(key)) { warned.current.add(key); notify(NO_CHAT_NOTE); said = true; }
        onSession?.(ses);
      }
      const bad = rs.filter((r) => r.status === 'rejected');
      const needAccount = bad.some((x) => x.reason?.code === 'all_accounts_at_limit') ? '' : bad.some((x) => x.reason?.code === 'account_required') ? ' Escolha a conta no rodapé (clique na conta e em "usar nos novos").' : bad.some((x) => ['no_account', 'account_disconnected'].includes(x.reason?.code)) ? ' Veja Configurações > Contas.' : '';
      if (bad.length) notify(`${bad.length} de ${list.length} terminais não abriram: ${bad[0].reason?.message ?? 'erro'}${needAccount}`, 'error');
      else if (okNote && !said && rs.some((x) => x.status === 'fulfilled' && x.value?.session)) notify(okNote);
    } finally { opening.current = false; setBusy(false); loadTerminals(); loadAccounts?.(); } // o servidor lembra a última conta usada: relê para o seletor
    return true;
  };
  // ---- modo chat ----
  const changeView = async (s, view) => { try { await setSessionView(s.id, view); } catch (e) { notify(e.message, 'error'); } finally { loadTerminals(); } };
  const pickMode = (view) => applyWorkspaceView({ wsId: ws.id, view, sessions, refresh, loadTerminals, notify });
  /** A conversa ocupa a área toda, como um chat de IA: os agentes que ela abrir viram abas ao lado ("Todos" mostra tudo junto). */
  const spotlight = (s) => { if (ws && s?.recordId && s.chat !== 'none') layoutActions.setMaximized(ws.id, s.recordId); };
  const chatAi = providers.find((p) => p.id === provider) ?? null; // sempre a IA padrão; se ela ainda não tem chat, a tela diz e oferece a que tem
  const chatModes = permsOf(chatAi), chatPerm = chatModes.some((m) => m.id === wsRec?.permission) ? wsRec.permission : 'default';
  const chatAlt = chatAi && chatAi.capabilities?.chat !== true ? providers.find((p) => p.available && p.capabilities?.chat === true) ?? null : null;
  /** Começo do chat: cria a sessão pelo mesmo caminho dos terminais e manda a mensagem, que espera na fila do servidor. Devolve false se nada abriu (o texto fica no campo). */
  const startChat = async (text, ai = chatAi?.id ?? provider, { model = '', effort = '', permission = null } = {}) => { // permission: só desta conversa (o acesso total já foi confirmado no menu; o servidor confere de novo) // modelo e esforço: da lista fechada do servidor, que confere de novo; '' = padrão da CLI
    let opened = null;
    await open([freeRole(providers, ai)], { provider: ai, ...(model ? { models: [model] } : {}), ...(effort ? { efforts: [effort] } : {}), title: chatTitle(text), titleAuto: true, view: 'chat', ...(permission ? { permission } : {}), onSession: (s) => { opened = s; } });
    if (!opened) return false;
    if (opened.chat === 'none') return false; // abriu no terminal (já avisado): o texto continua no campo do começo
    spotlight(opened);
    try { await postMessage(opened.id, newClientId(), text); } catch (e) { setDraft(opened.id, text); notify(`A mensagem não foi enviada: ${e.message}. Ela está no campo da conversa.`, 'error'); }
    return true;
  };
  // ---- equipes ----
  /** Abre um plano { roles, providers, models?, efforts?, teamId, templateId, slotIndexes }: todos os terminais de uma vez, cada um com o agente, o modelo, o esforço e (pelo time) as skills da sua vaga; o preset só é gravado como equipe do workspace quando bate exatamente. */
  const openPlan = async (plan, okNote = null) => { const ran = await open(plan.roles, { okNote, squad: plan.roles.length > 1, providers: plan.providers, models: plan.models, efforts: plan.efforts, templateId: plan.templateId, slotIndexes: plan.slotIndexes }); if (ran !== false && ws && plan.teamId) layoutActions.setTeam(ws.id, plan.teamId); return ran; };
  const openSquad = async (s) => { setLaunchingId(s.id); try { const plan = startPlan(s); await openPlan(plan, plan.lead ? 'Maestro aberto. Diga a ele o que fazer: ele monta o resto do time conforme as tarefas, pela tabela Quem faz cada tarefa.' : null); } finally { setLaunchingId(null); } };
  const closeAll = async () => {
    if (!mine.length || !window.confirm(`Encerrar os ${mine.length} terminais de ${where}? Os agentes em andamento serão interrompidos (worktrees são mantidos).`)) return;
    setBusy(true);
    const closed = [];
    try { for (const s of mine) { try { await api.post(`/api/terminals/${s.id}/close`); closed.push(s.recordId); } catch { /* segue com os demais */ } } }
    finally { setBusy(false); await loadTerminals(); for (const rid of closed) layoutActions.forget(ws.id, rid); } // esquece DEPOIS de a lista sair da tela: senão o efeito da ordem reacrescenta o id
  };
  // botão direito num terminal (aba ou cabeçalho): o menu daquele terminal, com encerrar só ele
  const termMenu = (s) => (onWorkspaceMenu && ws ? (e) => { const r = e.currentTarget.getBoundingClientRect(); onWorkspaceMenu(ws.id, { x: e.clientX || r.left + 24, y: e.clientY || r.bottom, opener: e.currentTarget.querySelector('button') ?? e.currentTarget, panel: 'term', sessionId: s.id }); } : null);
  const close = async (s) => {
    let closedRid = null;
    try {
      const r = await api.post(`/api/terminals/${s.id}/close`); closedRid = s.recordId;
      if (r?.worktreeId) notify('Terminal encerrado. O worktree dele foi mantido (pode ter trabalho): gerencie em Configurações > Workspaces e Worktrees.');
    } catch (e) { notify(e.message, 'error'); } finally { await loadTerminals(); if (closedRid) layoutActions.forget(ws.id, closedRid); }
  };

  const cell = (s, i, visible) => {
    const span = visible && !maxId && !focusPlan && shape.spanLast && i === mine.length - 1;
    const at = visible && focusPlan ? focusPlan.cells[i] : null, strip = !!at && at.col === 2;
    return (
      <div key={s.id} className={`oc-cell${maxId === s.id ? ' is-max' : ''}${strip ? ' is-strip' : ''}`} hidden={!visible || (!!maxId && maxId !== s.id)} style={{ ...(span ? { gridColumn: '1 / -1' } : {}), ...(at ? { gridColumn: at.col, gridRow: at.row } : {}), order: i }}>
        <TerminalPane session={s} stream={stream} role={byRole[s.role]} state={paneState(s, workingIds, pendingIds)} waiting={waitingBy.get(s.id)} fontSize={prefs.fontSize} maximized={maxId === s.id} visible={visible && (!maxId || maxId === s.id)} onView={(v) => changeView(s, v)} chatMode={wsView === 'chat'} bare={mine.length === 1 || maxId === s.id} switchOptions={providers.find((p) => p.id === (s.provider || 'claude'))?.capabilities?.modelOnResume === true ? slotOptions(sq.options, s.provider || 'claude') : null} onClose={() => close(s)} onMenu={termMenu(s)} limits={limits} limitsNow={limitsNow} onMaximize={() => layoutActions.setMaximized(ws.id, maxId === s.id ? null : (s.recordId ?? null))} onFocus={strip ? () => setFocusBy({ ...focusBy, [ws.id]: s.id }) : undefined} />
      </div>
    );
  };
  const showGutters = !maxId && !focusPlan && mine.length > 1;
  const vBottom = shape.spanLast ? `${100 - dividerAt(cur.rows, cur.rows.length - 2)}%` : 0;

  // pedido de abrir um terminal em destaque (clique na sidebar): amplia quando a sessão já é deste workspace
  useEffect(() => {
    if (!focusRequest || !ws) return;
    const s = mine.find((x) => x.id === focusRequest.id);
    if (!s) return;
    if (s.recordId && L.maximized !== s.recordId) layoutActions.setMaximized(ws.id, s.recordId);
    onFocusHandled?.();
  }, [focusRequest, ws?.id, mine.map((x) => x.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeTab = (s) => { if (s.status === 'running' && !window.confirm(`Encerrar ${s.view === 'chat' ? 'a conversa' : 'o terminal'} "${s.title}"? O agente em andamento será interrompido.`)) return; close(s); };
  // Pedidos do menu do workspace (App): o menu ativa o workspace e o Cockpit abre, pelo mesmo caminho de sempre (conta, worktree e confirmações).
  const ran = useRef(0);
  useEffect(() => {
    if (!request || request.workspaceId !== ws?.id || !terminals || ran.current === request.at) return;
    ran.current = request.at; onRequestHandled?.();
    if (request.kind === 'team') openSquad(request.squad);
    else open(Array(request.count ?? 1).fill(request.role ?? freeRole(providers, request.provider ?? provider)), { provider: request.provider ?? provider, models: request.model ? Array(request.count ?? 1).fill(request.model) : null, efforts: request.effort ? Array(request.count ?? 1).fill(request.effort) : null, permission: request.permission ?? null, view: request.view ?? null, accountId: request.accountId ?? null });
  }, [request, ws?.id, !!terminals]); // eslint-disable-line react-hooks/exhaustive-deps
  // terminal livre: sem função fixa (faz o que o usuário pedir e abre outros terminais)
  const solo = (id = provider) => open([freeRole(providers, id)], { squad: false, provider: id, view: 'terminal' });
  const talk = () => { const p = chatAi?.capabilities?.chat === true ? chatAi : chatAlt; if (p) open(['assistant'], { provider: p.id, title: 'Conversa', titleAuto: true, view: 'chat', onSession: wsView === 'chat' ? spotlight : null }); }; // no modo terminal a conversa entra na grade, sem esconder os outros
  // "+" com mais de uma IA instalada: menu para escolher qual abre (as sem Maestro abrem como terminal livre). Com uma só, abre direto.
  const installedAis = providers.filter((p) => p.available);
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef(null);
  useEffect(() => {
    if (!addMenu) return undefined;
    const down = (e) => { if (!addRef.current?.contains(e.target)) setAddMenu(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setAddMenu(false); addRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); };
  }, [addMenu]);

  useEffect(() => { if (mine.length) hadPanes.current = true; else if (hadPanes.current) { hadPanes.current = false; setGalleryFor(null); } }, [mine.length]); // fechou a última sessão: volta ao começo do chat, não à galeria
  return (
    <div className={`tg fx-cockpit${maxId ? ' tg-full' : ''}`}>
      {/* faixa de abas (como as abas de arquivo do Orca): "Todos" mostra a grade; uma aba por terminal amplia aquele; "+" abre um terminal avulso */}
      <div className="fx-tabs" role="tablist" aria-label={ws ? `Terminais de ${where}` : 'Terminais'}>
        {narrow && onMenu && <button type="button" className="fx-ibtn fx-tabs-menu" onClick={onMenu} aria-label={menuIcon === 'menu' ? 'Abrir a navegação' : 'Mostrar a barra lateral'} title={menuIcon === 'menu' ? 'Navegação' : 'Mostrar a barra lateral'} {...(menuIcon === 'menu' ? { 'aria-haspopup': 'dialog', 'aria-controls': 'nav-drawer' } : {})}><Icon name={menuIcon} size={16} /></button>}
        {ws && mine.length > (wsView === 'chat' ? 1 : 0) && (
          <div className={`fx-tab all${!maxId ? ' on' : ''}`} role="presentation">
            <button type="button" role="tab" aria-selected={!maxId} className="fx-tab-b" onClick={() => maxId && layoutActions.setMaximized(ws.id, null)} title="Todos os terminais lado a lado"><Icon name="cockpit" size={13} /><span>Todos</span><span className="fx-n">{mine.length}</span></button>
          </div>
        )}
        {ws && mine.map((s) => <TermTab key={s.id} s={s} state={paneState(s, workingIds, pendingIds)} on={maxId === s.id} onPick={() => layoutActions.setMaximized(ws.id, maxId === s.id ? null : (s.recordId ?? null))} onClose={() => closeTab(s)} onMenu={termMenu(s)} />)}
        {ws && <span className="fx-add" ref={addRef}>
          <button type="button" className="fx-ibtn fx-tab-add" onClick={() => setAddMenu((v) => !v)} disabled={busy || room <= 0}
            aria-label="Abrir um terminal" aria-haspopup="menu" aria-expanded={addMenu}
            title={room <= 0 ? 'Limite de terminais atingido' : 'Abrir um terminal ou uma conversa'}><Icon name="plus" size={14} /></button>
          {addMenu && <div className="fx-add-menu" role="menu" aria-label="IA do novo terminal">
            {(chatAi?.capabilities?.chat === true || chatAlt) && <button type="button" role="menuitem" onClick={() => { setAddMenu(false); talk(); }}><Icon name="chat" size={14} /><span>Nova conversa</span></button>}
            {installedAis.map((p) => (
              <button key={p.id} type="button" role="menuitem" onClick={() => { setAddMenu(false); solo(p.id); }} title={p.capabilities?.mcp === false ? 'Terminal livre: esta IA ainda não conversa com o Maestro' : undefined}>
                <AiIcon id={p.id} size={14} /><span>{aiShortName(p.id, p.label)}</span>{p.capabilities?.mcp === false && <small>terminal livre</small>}
              </button>
            ))}
            {onWorkspaceDialog && <button type="button" role="menuitem" onClick={() => { setAddMenu(false); onWorkspaceDialog({ type: 'terminal', wsId: ws.id }); }}><Icon name="sliders" size={14} /><span>Com opções</span></button>}
          </div>}
        </span>}
        <span className="grow" />
        {onToggleLive && <button type="button" className={`fx-ibtn${liveOpen ? ' on' : ''}`} onClick={onToggleLive} aria-pressed={liveOpen} aria-label={liveOpen ? 'Fechar o painel Live' : 'Abrir o painel Live'} title={liveOpen ? 'Fechar o painel Live' : 'Painel Live: preview do localhost e a equipe em tempo real'}><Icon name="panel" size={15} /></button>}
      </div>

      {ws && <div className="oc-bar tbx fx-path" role="toolbar" aria-label={`Controles dos terminais de ${where}`}>
        <span className="fx-crumb" title={ws.path} onContextMenu={(e) => { if (onWorkspaceMenu) { e.preventDefault(); onWorkspaceMenu(ws.id, { x: e.clientX, y: e.clientY }); } }}><b>{where}</b><span className="fx-crumb-sep" aria-hidden="true">/</span><span className="fx-crumb-p">{shortCwd(ws.path)}</span></span>
        {onWorkspaceMenu && <button type="button" className="fx-ibtn sm" aria-haspopup="menu" aria-label={`Opções de ${where}`} title="Opções do workspace" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onWorkspaceMenu(ws.id, { x: r.left, y: r.bottom + 4, opener: e.currentTarget }); }}><Icon name="more" size={14} /></button>}
        {/* Controles operacionais (à direita). O workspace ("Arquivos") fica na sidebar; equipes, visualização e histórico, em Configurações */}
        <div className="tbx-g tbx-end">
            <label className="oc-iso fx-switch" title="Desligado (automático): cada agente que edita ganha um worktree Git próprio assim que há mais de um no workspace, sem conflito de arquivos (sem Git, abre na pasta normal e avisa). Ligado: sempre worktree, e um squad inteiro compartilha UM (os terminais do squad editam os mesmos arquivos). Exige repositório Git.">
              <input type="checkbox" role="switch" checked={isolate} onChange={(e) => setPref('isolate', e.target.checked)} /><span className="oc-switch-track" aria-hidden="true"><i /></span>Worktree
            </label>
            {total.panes > 0 && <span className="oc-total" title={total.partialCost ? 'Há panes sem custo conhecido: o total em dólares não é exibido. Crie data/pricing.json com os preços por modelo (USD por milhão de tokens) para ver o custo.' : total.cost === '—' ? 'Custo indisponível: crie data/pricing.json com os preços por modelo (USD por milhão de tokens).' : 'Soma dos terminais deste workspace'}>{total.tokens} tok · {total.cost}</span>}
            {mine.length > 1 && <Btn kind="quiet" disabled={busy} onClick={closeAll} title="Encerrar todos os terminais deste workspace (pede confirmação)" aria-label="Encerrar todos">Encerrar<span className="tbx-l"> todos</span></Btn>}
            {stranded.length > 0 && <Btn kind="quiet" onClick={() => onOpenSessions?.()} title={`${stranded.map((x) => `${x.title}: ${x.why}`).join('\n')}\n\nAbre as Sessões para tentar de novo.`}>{stranded.length} {stranded.length === 1 ? 'sessão não voltou' : 'sessões não voltaram'}</Btn>}
            {maestro && (maestro.autonomous || maestro.tasks.length > 0 || maestro.openings?.length > 0 || mine.some((x) => (x.role === 'maestro' || x.role === 'assistant') && x.status === 'running')) && <MaestroPopover onOpenSettings={onOpenSettings} />}
        </div>
      </div>}

      {!ws ? (
        <div className="oc-empty oc-ascii">
          <AsciiBackdrop className="oc-bg" scene="helm" themeOnly="ascii" cx={0.78} h={3.6} />
          <span className="oc-empty-ico"><Birgona size={28} mood="idle" /></span>
          <h3>Escolha um workspace</h3>
          <p className="dim">Cada ambiente é uma pasta de projeto. Os terminais dos agentes abrem nela.</p>
          <Btn kind="primary" onClick={onOpenWorkspaces}>Abrir ou adicionar workspace</Btn>
        </div>
      ) : needsMode(wsRec, mine.length, prefs.view) ? (terminals && restorable !== null && <ViewChoice key={ws.id} name={where} onPick={pickMode}>
          {restorable > 0 && <div className="oc-empty-act"><Btn kind="quiet" onClick={() => onOpenSessions?.()} title="Abre as Sessões para retomá-las, na ordem em que estavam">Restaurar {restorable} {restorable === 1 ? 'sessão' : 'sessões'}</Btn></div>}
        </ViewChoice>
      ) : mine.length === 0 && wsView === 'chat' && galleryFor !== ws.id ? (
        <ChatStart key={ws.id} wsId={ws.id} name={where} busy={busy} room={room} aiId={chatAi?.id} aiLabel={chatAi?.label} perm={chatPerm} modes={chatModes} bypassAvailable={terminals?.bypassAvailable !== false} autonomous={maestro?.autonomous === true}
          noChat={chatAi && chatAi.capabilities?.chat !== true ? chatAi.label : ''} alt={chatAlt} options={chatAi ? slotOptions(sq.options, chatAi.id) : null} onStart={startChat} onManageTeams={() => setGalleryFor(ws.id)}>
          {restorable > 0 && <div className="oc-empty-act"><Btn kind="quiet" onClick={() => onOpenSessions?.()} title="Abre as Sessões para retomá-las, na ordem em que estavam">Continuar {restorable} {restorable === 1 ? 'conversa anterior' : 'conversas anteriores'}</Btn></div>}
        </ChatStart>
      ) : mine.length === 0 ? (
        <div className="oc-empty min has-squads oc-ascii dim-bg">
          <AsciiBackdrop className="oc-bg" scene="skull" themeOnly="ascii" cx={0.8} h={2.9} />
          <Birgona size={44} mood="sleepy" className="oc-empty-birgona" />
          <h3>{where}</h3>
          <p className="dim">Nenhum terminal ativo. Abra um time com um clique ou um terminal só.</p>
          <div className="oc-empty-act"><Btn kind="primary" disabled={busy || room <= 0} onClick={() => solo()}>Abrir um terminal</Btn>{onWorkspaceDialog && <Btn kind="quiet" onClick={() => onWorkspaceDialog({ type: 'terminal', wsId: ws.id })}>Com opções</Btn>}</div>
          <SquadGallery mine={sq.missing ? [] : sq.squads} mineTitle="Meus times" mineHint="os que você montou em Configurações" byRole={byRole} providers={providers} busy={busy} launchingId={launchingId} room={room} onOpen={openSquad} onManage={() => onOpenSettings?.('equipes')}
            empty={<div className="oc-noteams">{sq.ready ? <b>Você ainda não montou um time</b> : <BirgonaLoader text="Carregando os times…" size={18} />}<p className="dim small">Monte um time em Configurações (o papel e a IA de cada vaga) e abra tudo com 1 clique.</p>{sq.ready && <Btn kind="primary" onClick={() => onOpenSettings?.('equipes')}>Montar um time</Btn>}</div>} />
          {restorable > 0 && <div className="oc-empty-act"><Btn kind="quiet" onClick={() => onOpenSessions?.()} title="Abre as Sessões para retomá-las, na ordem em que estavam">Restaurar {restorable} {restorable === 1 ? 'sessão' : 'sessões'}</Btn></div>}
          {wsView === 'chat' && <div className="oc-empty-act"><Btn kind="quiet" onClick={() => setGalleryFor(null)}>Voltar ao chat</Btn></div>}
          <p className="dim small oc-foot">Os terminais <b>não passam</b> pelas aprovações do ciclo automático: o que o agente faz ali é decisão sua.</p>
        </div>
      ) : null}

      <div className="oc-gridwrap" hidden={mine.length === 0}>
        <div ref={gridRef} className={`oc-grid${maxId ? ' has-max' : ''}`} style={focusPlan ? { gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 1fr)', gridTemplateRows: `repeat(${focusPlan.rows}, minmax(0, 1fr))` } : { gridTemplateColumns: cur.cols.map((f) => `minmax(0, ${f}fr)`).join(' '), gridTemplateRows: cur.rows.map((f) => `minmax(0, ${f}fr)`).join(' ') }}>
          {sessions.map((s) => cell(s, mineIdx.get(s.id) ?? -1, mineIdx.has(s.id)))} {/* ordem estável: o React não move (nem remonta) os terminais ao trocar de aba ou tópico */}
          {showGutters && cur.cols.slice(0, -1).map((_, i) => <Gutter key={`x${i}`} axis="x" index={i} tracks={cur.cols} onTracks={(t) => setAxis('cols', t)} gridRef={gridRef} label={`Redimensionar colunas ${i + 1} e ${i + 2}`} style={{ left: `calc(${dividerAt(cur.cols, i)}% - 5px)`, top: 0, bottom: vBottom }} />)}
          {showGutters && cur.rows.slice(0, -1).map((_, i) => <Gutter key={`y${i}`} axis="y" index={i} tracks={cur.rows} onTracks={(t) => setAxis('rows', t)} gridRef={gridRef} label={`Redimensionar linhas ${i + 1} e ${i + 2}`} style={{ top: `calc(${dividerAt(cur.rows, i)}% - 5px)`, left: 0, right: 0 }} />)}
        </div>
      </div>
    </div>
  );
}
