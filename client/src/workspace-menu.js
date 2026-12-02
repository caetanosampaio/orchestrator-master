// Menu do workspace (botão direito), modo Chat/Terminal e permissões da IA: tudo o que a tela decide sem React nem DOM. PURO, testado em server/test/workspace-menu.test.mjs.
import { readyTeams, squadMissing, squadSummary, leadSlot } from './squads.js';

const list = (v) => (Array.isArray(v) ? v : []);

/** Modos de permissão, na ordem da tela. `term` = o nome que a própria CLI usa, para quem já a conhece. A lista que vale por IA vem do servidor (providers[].permissionModes). */
export const PERMISSIONS = Object.freeze([
  { id: 'default', label: 'Padrão da IA', term: '', text: 'Do jeito que a IA já vem configurada.' },
  { id: 'ask', label: 'Perguntar sempre', term: 'manual', text: 'Pede antes de alterar arquivos e de rodar comandos.' },
  { id: 'edits', label: 'Aceitar edições', term: 'accept edits', text: 'Altera arquivos sozinha e pergunta antes dos comandos.' },
  { id: 'auto', label: 'Automático', term: 'auto mode', text: 'A própria IA avalia cada pedido e só chama você quando vê risco.' },
  { id: 'plan', label: 'Só planejar', term: 'plan mode', text: 'Lê o projeto e propõe, sem alterar nada.' },
  { id: 'bypass', label: 'Acesso total', term: 'bypass permissions', text: 'Roda comandos e altera arquivos sem pedir nada.', danger: true },
]);
export const permById = (id) => PERMISSIONS.find((p) => p.id === id) ?? PERMISSIONS[0];
/** Modos que UMA IA oferece. Servidor antigo (sem a lista) = só o padrão. */
export const permsOf = (provider) => PERMISSIONS.filter((p) => p.id === 'default' || list(provider?.permissionModes).includes(p.id));
/** Modos do workspace: os que ao menos uma IA instalada oferece (as que não oferecem abrem no padrão delas, e a tela diz quais são). */
export const permsOfWorkspace = (providers) => PERMISSIONS.filter((p) => list(providers).some((x) => x.available && permsOf(x).includes(p)) || p.id === 'default');
/** IAs instaladas que NÃO oferecem o modo. */
export const withoutPerm = (providers, id) => (id === 'default' ? [] : list(providers).filter((x) => x.available && !permsOf(x).some((p) => p.id === id)));
/** Texto do selo no cabeçalho do terminal; '' = nada a mostrar (padrão, ou acesso total, que tem o selo próprio). */
export const permChip = (session) => (session?.fullAccess === true || !session?.permission || session.permission === 'default' || session.permission === 'bypass' ? '' : permById(session.permission).label.toLowerCase());

const isView = (v) => v === 'chat' || v === 'terminal';
/** Modo em que o workspace funciona: o dele, ou o padrão do usuário; null = ainda não escolhido. */
export const modeOf = (ws, preferred = null) => (isView(ws?.view) ? ws.view : isView(preferred) ? preferred : null);
/** A tela inicial (Chat ou Terminal) aparece uma vez, depois do setup, enquanto o usuário não escolheu. */
export const needsStart = (prefs) => prefs?.setupDone === true && prefs.view == null;
/** A pergunta "Chat ou Terminal?" aparece no meio da tela: workspace sem modo escolhido e sem nada aberto (quem já trabalha nele segue em terminal, sem interrupção). */
export const needsMode = (ws, panes, preferred = null) => !!ws && modeOf(ws, preferred) === null && !(panes > 0);
/** IAs oferecidas como agente padrão: as conhecidas primeiro (instaladas ou não) e depois as outras instaladas. */
export function agentChoices(providers) {
  const all = list(providers), main = ['claude', 'codex', 'gemini'].map((id) => all.find((p) => p.id === id)).filter(Boolean);
  return [...main, ...all.filter((p) => p.available && !main.includes(p))];
}
/** Funções que a janela de novo terminal oferece: as de time e a conversa (o planejador só abre pela tela de Missões). */
/** Funções do Novo terminal: Livre (sem função fixa) primeiro, e só para a IA que fala com o Maestro (o servidor recusa o papel sem coordenação); o planejador nunca. */
export const dialogRoles = (roles, provider = null) => { const all = list(roles).filter((r) => r.id !== 'planner' && (r.id !== 'assistant' || provider?.capabilities?.mcp !== false)); return [...all.filter((r) => r.id === 'assistant'), ...all.filter((r) => r.id !== 'assistant')]; };
/** Papel de um terminal avulso (o +, o Adicionar terminal, a conversa): Livre, que faz o que o usuário pedir e abre outros terminais; a IA sem o Maestro (o papel nem chega a ela) fica no Construtor, como antes. */
export const freeRole = (providers, id) => (list(providers).find((p) => p.id === id)?.capabilities?.mcp === false ? 'builder' : 'assistant');
/** Pedidos e tarefas desta conversa esperando o usuário. */
export const waitingFor = (maestro, id) => ({ openings: list(maestro?.openings).filter((o) => o.from === id && (o.status === 'pending' || o.status === 'opening')), tasks: list(maestro?.tasks).filter((t) => t.from === id && t.status === 'pending' && !t.authorized) });
/** IA em que os terminais novos abrem: a do workspace, a de sempre, ou a primeira instalada. */
export function defaultAi(ws, providers, preferred = 'claude') {
  const on = list(providers).filter((p) => p.available).map((p) => p.id);
  for (const id of [ws?.provider, preferred, 'claude']) if (id && on.includes(id)) return id;
  return on[0] ?? 'claude';
}
/** Terminais que trocar o modo do workspace também troca: os vivos dele que sabem conversar (chat completo) e ainda não estão na visão pedida. */
export const toSwitch = (sessions, wsId, view) => list(sessions).filter((s) => s.workspaceId === wsId && s.status === 'running' && s.view !== view && (view === 'terminal' || s.chat === 'full'));

/** Times do menu: os seus primeiro, depois os prontos do FORGE. `problem` = por que não dá para abrir agora ('' = dá). */
export function menuTeams({ squads, presets, providers, room = Infinity } = {}) {
  const on = list(providers).filter((p) => p.available).map((p) => p.id), labelOf = (id) => list(providers).find((p) => p.id === id)?.label ?? id;
  const row = (squad) => {
    const missing = squadMissing(squad, on), lead = leadSlot(squad.slots) >= 0, n = lead ? 1 : list(squad.slots).length;
    return { squad, summary: `${lead ? 'Abre o Maestro · ' : ''}${squadSummary(squad.slots, labelOf)}`, problem: missing.length ? `Falta instalar: ${missing.map(labelOf).join(', ')}` : n > room ? (room <= 0 ? 'Sem vagas para terminais' : `Precisa de ${n} vagas; há ${room}`) : '' };
  };
  return { mine: list(squads).map(row), ready: readyTeams(presets).map(row) };
}

/** Onde o menu abre: perto do clique e sempre inteiro na janela. */
export function placeMenu({ x, y, w, h, vw, vh, pad = 8 }) {
  const left = x + w + pad > vw ? x - w : x, top = y + h + pad > vh ? vh - h - pad : y;
  return { left: Math.round(Math.max(pad, Math.min(left, vw - w - pad))), top: Math.round(Math.max(pad, top)) };
}
/** Próximo item com as setas (dá a volta); -1 = nenhum. */
export function nextIndex(i, n, key) {
  if (!n) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return key === 'ArrowUp' ? (i <= 0 ? n - 1 : i - 1) : (i + 1) % n;
}
