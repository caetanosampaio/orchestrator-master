// "Abra dois agentes e ponha um em cada tela": a conversa (papel Assistente) e o Maestro pedem terminais pela ferramenta open_agents. A IA só PEDE; quem abre é o servidor, depois que o usuário
// aprova o cartão (ou na hora, se ele ligou o Maestro autônomo, com limite). A IA escolhe IA, função, modelo, esforço, título e tarefa (IA, função, modelo e esforço só das listas fechadas do
// FORGE); nunca workspace, pasta, conta, permissão ou acesso total:
// isso vem do servidor (o workspace de quem pediu e os padrões dele). Pedidos vivem só em memória: nada é aberto depois de um reinício.
export const MAX_AGENTS = 6, MAX_OPENINGS = 40, MAX_PENDING_PER_CALLER = 2, OPENING_TTL_MS = 60 * 60 * 1000, AUTO_OPEN_PER_10MIN = 6, DELIVER_TRIES = 100, MAX_TITLE = 40;
export const AGENT_ROLES = Object.freeze(['builder', 'reviewer', 'scout']);
const KEYS = ['provider', 'role', 'model', 'effort', 'title', 'task'];
/** Um item da lista fechada da IA pelo id ou pelo nome mostrado na tela, sem diferença de maiúsculas ("Opus", "opus", "Muito alto"); null = fora da lista. */
const pickFrom = (list, v) => { const k = String(v).trim().toLowerCase(); if (!k) return null; return (list ?? []).find((x) => x.id.toLowerCase() === k || String(x.label ?? '').toLowerCase() === k) ?? null; };
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export const OPEN_AGENTS_TOOL = {
  name: 'open_agents',
  description: `Abre de 1 a ${MAX_AGENTS} terminais de agente NESTE workspace, em paralelo, cada um já com a sua tarefa (uma linha). O usuário aprova na tela antes; depois disso os terminais abrem e recebem as tarefas sozinhos (não reenvie por send_task) e o relatório de cada um chega aqui. role: builder (implementa), reviewer (revisa) ou scout (investiga); a função orienta o agente, as permissões são as da conversa. provider: opcional, uma IA instalada; sem ele vale a IA padrão do usuário. model e effort: opcionais, o modelo e o esforço que o usuário pediu, pelo id ou pelo nome (ex.: opus, sonnet, haiku; low, medium, high, xhigh, max no Claude); sem eles valem os padrões da IA; se não valerem para a IA, a resposta lista os válidos.`,
  inputSchema: { type: 'object', properties: { agents: { type: 'array', minItems: 1, maxItems: MAX_AGENTS, items: { type: 'object', properties: { provider: { type: 'string' }, role: { type: 'string', enum: [...AGENT_ROLES] }, model: { type: 'string' }, effort: { type: 'string' }, title: { type: 'string' }, task: { type: 'string' } }, required: ['task'] } } }, required: ['agents'] },
};

/**
 * `port` = { providers(): [{ id, label, available, coordinates }], defaultProvider(workspaceId), room(): number, options?(providerId): { models:[{id,label}], efforts:[{id,label}] } (as listas fechadas; sem ela, modelo e esforço são recusados), open({ workspaceId, agents, acknowledgeProjectConfig, by, from }): Promise<[{ ok, session?, error?, code? }]> }.
 * `addTask(...)` cria a tarefa já autorizada no maestro e a entrega quando o terminal fica pronto.
 */
export function createOpenings({ paneOf, workspaceOf, isCoordinator, isAutonomous, cleanLine, maxTask, uid, now = () => new Date().toISOString(), clock = () => Date.now(), addTask }) {
  const list = []; let port = null; const autoStamps = [];
  const setPort = (p) => { if (p !== null && (!p || typeof p.open !== 'function' || typeof p.providers !== 'function')) throw new TypeError('setOpener espera { providers, defaultProvider, room, open }.'); port = p; };
  const callerPane = (c) => { const p = paneOf(c.terminalId); return p && p.status === 'running' && isCoordinator(p.role) ? p : null; };
  function sweep() {
    for (const o of list) if (o.status === 'pending' && (clock() - o.at > OPENING_TTL_MS || paneOf(o.from)?.status !== 'running')) { o.status = 'expired'; o.decidedAt = now(); }
    while (list.length > MAX_OPENINGS) { const i = list.findIndex((o) => o.status !== 'pending' && o.status !== 'opening'); if (i < 0) break; list.splice(i, 1); }
  }
  /** Confere o pedido inteiro antes de aceitar: um item inválido recusa tudo, com o motivo. */
  function parse(args, workspaceId) {
    const a = args?.agents; if (!Array.isArray(a) || a.length < 1 || a.length > MAX_AGENTS) return { error: `agents deve ter de 1 a ${MAX_AGENTS} itens.` };
    const provs = port.providers(), out = [];
    for (const [i, x] of a.entries()) {
      const at = `agents[${i}]`; if (!isObj(x)) return { error: `${at} deve ser um objeto.` };
      const extra = Object.keys(x).filter((k) => !KEYS.includes(k)); if (extra.length) return { error: `${at}: propriedades não permitidas (${extra.map((k) => cleanLine(k, 30)).join(', ')}). O workspace, a conta e as permissões são do usuário.` };
      const role = x.role === undefined ? 'builder' : x.role; if (!AGENT_ROLES.includes(role)) return { error: `${at}: role deve ser ${AGENT_ROLES.join(', ')}.` };
      const id = x.provider === undefined ? port.defaultProvider(workspaceId) : x.provider, p = typeof id === 'string' ? provs.find((v) => v.id === id) : null;
      if (!p || !p.available) return { error: `${at}: IA não instalada. Use uma destas: ${provs.filter((v) => v.available).map((v) => v.id).join(', ')}.` };
      if (!p.coordinates) return { error: `${at}: ${p.label} ainda não recebe tarefas do FORGE. Use: ${provs.filter((v) => v.available && v.coordinates).map((v) => v.id).join(', ')}.` };
      // modelo e esforço: opcionais, só das listas fechadas da IA (o servidor confere de novo ao abrir); fora da lista = recusa com as opções válidas
      const opts = typeof port.options === 'function' ? port.options(p.id) : null, choice = {};
      for (const [k, list, what] of [['model', opts?.models, 'modelo'], ['effort', opts?.efforts, 'esforço']]) {
        if (x[k] === undefined || x[k] === null || x[k] === '') continue;
        const hit = typeof x[k] === 'string' && x[k].length <= 60 ? pickFrom(list, x[k]) : null;
        if (!hit) return { error: `${at}: ${what} inválido para ${p.label}. ${list?.length ? `Use um destes: ${list.map((v) => v.id).join(', ')}.` : `${p.label} não tem escolha de ${what} pelo FORGE; omita ${k}.`}` };
        choice[k] = hit.id; choice[`${k}Label`] = String(hit.label ?? hit.id);
      }
      const task = cleanLine(x.task, maxTask + 1); if (!task) return { error: `${at}: a tarefa está vazia.` }; if (task.length > maxTask) return { error: `${at}: a tarefa passa de ${maxTask} caracteres.` };
      out.push({ provider: p.id, providerLabel: p.label, role, ...choice, title: x.title === undefined ? '' : cleanLine(x.title, MAX_TITLE), task });
    }
    const room = port.room(); if (out.length > room) return { error: room > 0 ? `Só há ${room} ${room === 1 ? 'vaga' : 'vagas'} para terminais agora.` : 'Não há vagas para terminais agora.' };
    return { agents: out };
  }
  function request(caller, args) {
    sweep();
    const pane = callerPane(caller); if (!pane) return { error: 'Só um terminal livre, a conversa do chat ou o Maestro pode abrir terminais. Este terminal tem uma função de time: diga ao usuário para pedir a um terminal livre, ao Maestro, ou abrir pelo menu do workspace.' };
    const workspaceId = workspaceOf(caller.terminalId); if (!port || !workspaceId) return { error: 'Abrir terminais ainda não está disponível neste servidor.' };
    if (list.filter((o) => o.from === caller.terminalId && (o.status === 'pending' || o.status === 'opening')).length >= MAX_PENDING_PER_CALLER) return { error: 'Já há pedidos seus esperando o usuário; aguarde a decisão.' };
    const r = parse(args, workspaceId); if (r.error) return r;
    const o = { id: uid('open'), from: caller.terminalId, workspaceId, agents: r.agents, status: 'pending', at: clock(), createdAt: now(), decidedAt: null, decidedBy: null, note: null, code: null, opened: [] };
    list.push(o);
    const cut = clock() - 10 * 60_000; while (autoStamps.length && autoStamps[0] < cut) autoStamps.shift();
    if (isAutonomous() && autoStamps.length + o.agents.length <= AUTO_OPEN_PER_10MIN && !list.some((x) => x !== o && x.from === o.from && x.status === 'opening')) { /* um pedido automático por vez */ for (const _ of o.agents) autoStamps.push(clock()); run(o, 'auto', false).catch(() => {}); return { text: `Pedido ${o.id}: abrindo ${o.agents.length} ${o.agents.length === 1 ? 'terminal' : 'terminais'}. As tarefas vão sozinhas; acompanhe com list_tasks.` }; }
    return { text: `Pedido ${o.id} AGUARDANDO a aprovação do usuário na tela. Ao aprovar, os terminais abrem e recebem as tarefas sozinhos. Avise o usuário que o pedido está esperando por ele e não repita o pedido.` };
  }
  async function run(o, by, ack) {
    o.status = 'opening'; o.note = null; o.code = null; o.decidedBy = by;
    let rs; try { rs = await port.open({ workspaceId: o.workspaceId, agents: o.agents, acknowledgeProjectConfig: ack === true, by, from: o.from }); } catch { rs = []; }
    const bad = [];
    o.agents.forEach((a, i) => { const r = rs[i]; if (r?.ok && r.session?.id) { o.opened.push({ id: r.session.id, title: r.session.title }); try { addTask({ from: o.from, to: r.session, text: a.task, by }); } catch { bad.push('a tarefa não pôde ser registrada'); } } else bad.push(String(r?.error ?? 'não abriu').slice(0, 300)); });
    if (!o.opened.length) { o.status = 'pending'; o.code = rs.find((r) => r?.code)?.code ?? null; o.note = bad[0] ?? 'Os terminais não abriram.'; return { ok: false, status: 409, error: o.note, code: o.code }; } // nada abriu: o pedido continua na tela (ex.: configuração do projeto a confirmar)
    o.status = 'opened'; o.decidedAt = now(); if (bad.length) o.note = `${bad.length} de ${o.agents.length} não abriram: ${bad[0]}`;
    return { ok: true, status: 200 };
  }
  async function decide(id, approve, { acknowledgeProjectConfig = false } = {}) {
    sweep(); const o = list.find((x) => x.id === id); if (!o) return { ok: false, status: 404, error: 'Pedido não encontrado.' };
    if (o.status !== 'pending') return { ok: false, status: 409, error: 'Este pedido já foi decidido ou expirou.' };
    if (!approve) { o.status = 'rejected'; o.decidedAt = now(); o.decidedBy = 'user'; return { ok: true, status: 200 }; }
    if (!port) return { ok: false, status: 409, error: 'Abrir terminais ainda não está disponível.' };
    return run(o, 'user', acknowledgeProjectConfig);
  }
  const view = (o) => ({ id: o.id, from: o.from, workspaceId: o.workspaceId, status: o.status, agents: o.agents.map((a) => ({ ...a })), opened: o.opened.map((x) => ({ ...x })), note: o.note, code: o.code, createdAt: o.createdAt, decidedAt: o.decidedAt, decidedBy: o.decidedBy });
  /** Para quem pediu (list_tasks): o estado dos pedidos dele, sem repetir as tarefas. */
  const of = (terminalId) => { sweep(); return list.filter((o) => o.from === terminalId).slice(-5).map((o) => ({ id: o.id, status: o.status, opened: o.opened, note: o.note ?? undefined })); };
  return { setPort, request, decide, snapshot: () => { sweep(); return list.slice(-20).reverse().map(view); }, of };
}
