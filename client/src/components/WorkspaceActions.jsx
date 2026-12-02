import React from 'react';
import { api, nav } from '../api.js';
import { useStore } from '../store.jsx';
import { toSwitch } from '../workspace-menu.js';
import { setSessionView } from '../use-chat.js';
import { BypassDialog, CloseOrDeleteDialog, EditWorkspaceDialog, NewTerminalDialog } from './WorkspaceDialogs.jsx';
import WorkspaceMenu from './WorkspaceMenu.jsx';

/**
 * O modo do workspace: grava a escolha e troca a visão das sessões já abertas dele (a mesma sessão, outra visão: nada reinicia). Usado pela tela central, pelo menu e pela edição.
 * Devolve true quando a escolha foi gravada.
 */
export async function applyWorkspaceView({ wsId, view, sessions, refresh, loadTerminals, notify }) {
  try { await api.post(`/api/workspaces/${wsId}/settings`, { view }); } catch (e) { notify(e.message, 'error'); return false; }
  const rs = await Promise.allSettled(toSwitch(sessions, wsId, view).map((s) => setSessionView(s.id, view)));
  if (rs.some((r) => r.status === 'rejected')) notify('Alguma conversa aberta não trocou de modo; troque-a pelo cabeçalho dela.', 'error');
  await Promise.all([refresh(), loadTerminals()]);
  return true;
}

/** Menu e janelas do workspace, num lugar só (App). `menu` = { wsId, x, y, panel?, opener? }; `dialog` = { type, wsId }. `onRun(ws, pedido)` leva ao Cockpit, que é quem abre terminais. */
export default function WorkspaceActions({ menu, dialog, setMenu, setDialog, onRun, onGo, onOpenSessions, onOpenSettings }) {
  const { workspaces, terminals, openWorkspaceIds, act, refresh, loadTerminals, notify } = useStore();
  const ws = dialog ? workspaces.find((w) => w.id === dialog.wsId) : null, shut = () => setDialog(null);
  const activate = (w) => act(async () => { if (!openWorkspaceIds.includes(w.id)) await nav.openWorkspace(w.id); return nav.activateWorkspace(w.id); });
  const open = async (w) => { await activate(w); onGo(); };
  const run = async (w, req) => { await open(w); onRun({ ...req, workspaceId: w.id, at: Date.now() }); };
  const patch = async (w, body) => { try { await api.post(`/api/workspaces/${w.id}/settings`, body); await refresh(); return true; } catch (e) { notify(e.message, 'error'); return false; } };
  const view = (w, v) => applyWorkspaceView({ wsId: w.id, view: v, sessions: terminals?.sessions, refresh, loadTerminals, notify });
  return <>
    {menu && <WorkspaceMenu key={`${menu.wsId}:${menu.at}`} menu={menu} onClose={() => setMenu(null)} onRun={run} onPatch={patch} onView={view} onDialog={setDialog} onOpen={open} onSessions={async (w) => { await open(w); onOpenSessions(); }} onTeams={() => onOpenSettings('equipes')} />}
    {ws && dialog.type === 'terminal' && <NewTerminalDialog ws={ws} onClose={shut} onRun={run} />}
    {ws && dialog.type === 'edit' && <EditWorkspaceDialog ws={ws} onClose={shut} onPatch={patch} onView={view} onDelete={() => setDialog({ type: 'delete', wsId: ws.id })} />}
    {ws && dialog.type === 'bypass' && <BypassDialog ws={ws} onClose={shut} onPatch={patch} />}
    {ws && (dialog.type === 'delete' || dialog.type === 'close') && <CloseOrDeleteDialog key={`${dialog.type}:${dialog.sessionId ?? ''}`} ws={ws} remove={dialog.type === 'delete'} sessionId={dialog.sessionId ?? null} onClose={shut} onWorktrees={() => onOpenSettings('worktrees')} />}
  </>;
}
