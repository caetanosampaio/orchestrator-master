// "Abra dois agentes e ponha um em cada tela": a conversa (papel Assistente) e o Maestro pedem terminais pela ferramenta open_agents. A IA só PEDE; quem abre é o servidor, depois que o usuário
// aprova o cartão (ou na hora, se ele ligou o Maestro autônomo, com limite). A IA escolhe IA, função, modelo, esforço, título e tarefa (IA, função, modelo e esforço só das listas fechadas do
// FORGE); nunca workspace, pasta, conta, permissão ou acesso total:
// isso vem do servidor (o workspace de quem pediu e os padrões dele). Pedidos vivem só em memória: nada é aberto depois de um reinício.
import { TASK_TYPES, TASK_IDS } from './harness.js';

// Com o harness ligado (produção), cada agente pedido leva um task_type da tabela "Quem faz cada tarefa" e é o SERVIDOR que preenche IA, modelo, esforço e função pela linha: a IA classifica a
// tarefa, não escolhe o modelo. O que vier escrito no pedido (provider, model, effort) vence a tabela, e o cartão mostra que ficou fora dela. Terminal aberto à mão pelo usuário não passa aqui.
export const MAX_AGENTS = 6, MAX_OPENINGS = 40, MAX_PENDING_PER_CALLER = 2, OPENING_TTL_MS = 60 * 60 * 1000, AUTO_OPEN_PER_10MIN = 6, DELIVER_TRIES = 100, MAX_TITLE = 40;
export const AGENT_ROLES = Object.freeze(['builder', 'reviewer', 'scout']);
const KEYS = ['task_type', 'team_slot', 'provider', 'role', 'model', 'effort', 'title', 'task'];
const TYPE_LIST = TASK_TYPES.map((t) => `${t.id} (${t.label})`).join(', ');
/** Um item da lista fechada da IA pelo id ou pelo nome mostrado na tela, sem diferença de maiúsculas ("Opus", "opus", "Muito alto"); null = fora da lista. */
const pickFrom = (list, v) => { const k = String(v).trim().toLowerCase(); if (!k) return null; return (list ?? []).find((x) => x.id.toLowerCase() === k || String(x.label ?? '').toLowerCase() === k) ?? null; };
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export const OPEN_AGENTS_TOOL = {
  name: 'open_agents',
  description: `Abre de 1 a ${MAX_AGENTS} terminais de agente NESTE workspace, em paralelo, cada um já com a sua tarefa (uma linha). O usuário aprova na tela antes; depois disso os terminais abrem e recebem as tarefas sozinhos (não reenvie por send_task) e o relatório de cada um chega aqui. ANTES de abrir, chame SEMPRE list_panes e reaproveite com send_task os terminais parados da função certa (abrir outro recarrega o contexto do zero e gasta tokens). O servidor só reaproveita sozinho os parados SEM worktree; terminal parado em worktree isolada NÃO é reaproveitado por aqui: mande a tarefa a ele com send_task, começando por pedir que sincronize a worktree com a branch principal (git merge) se o trabalho de outros já foi integrado. Abra um novo só com motivo claro (função ou IA diferente, revisão que precisa de olhar limpo, contexto antigo grande demais) e diga o motivo ao usuário. Se houver parado sem worktree da mesma função, o servidor manda a tarefa a ele em vez de abrir outro (e, se faltar vaga, fecha parados sem uso). role: builder (implementa), reviewer (revisa) ou scout (investiga); a função orienta o agente, as permissões são as da conversa. task_type (obrigatório): o tipo da tarefa na tabela do usuário; é ela que escolhe a IA, o modelo e o esforço de cada agente. provider, model e effort: deixe VAZIOS; preencha SOMENTE quando o usuário pediu essa IA, esse modelo ou esse esforço (id ou nome, ex.: opus, sonnet, haiku; low, medium, high, xhigh, max no Claude). team_slot: só no Maestro de um time (list_routes mostra as vagas): o número da vaga que este agente ocupa; a IA da vaga vale, e as skills e a instrução do time vão junto. Tipos: ${TYPE_LIST}.`,
  inputSchema: { type: 'object', properties: { agents: { type: 'array', minItems: 1, maxItems: MAX_AGENTS, items: { type: 'object', properties: { task_type: { type: 'string', enum: [...TASK_IDS] }, team_slot: { type: 'integer', minimum: 0 }, provider: { type: 'string' }, role: { type: 'string', enum: [...AGENT_ROLES] }, model: { type: 'string' }, effort: { type: 'string' }, title: { type: 'string' }, task: { type: 'string' } }, required: ['task', 'task_type'] } } }, required: ['agents'] },
};

/**
 * `port` = { providers(): [{ id, label, available, coordinates }], defaultProvider(workspaceId), room(): number, allows?(providerId, fromTerminalId): boolean, permissionNote?(providerId, fromTerminalId), team?(fromTerminalId) -> { id, name, slots: [{ slot, role, provider, skills, taken }] } | null, options?(providerId): { models:[{id,label}], efforts:[{id,label}] } (as listas fechadas; sem ela, modelo e esforço são recusados), open({ workspaceId, agents, acknowledgeProjectConfig, by, from }): Promise<[{ ok, session?, error?, code? }]> }.
 * `addTask(...)` cria a tarefa já autorizada no maestro e a entrega quando o terminal fica pronto.
 */
export function createOpenings({ paneOf, workspaceOf, isCoordinator, isAutonomous, cleanLine, maxTask, uid, now = () => new Date().toISOString(), clock = () => Date.now(), addTask, harness = null }) {
  const table = typeof harness?.route === 'function' && typeof harness?.choice === 'function' ? harness : null; // sem a tabela (testes antigos): como antes
  const list = []; let port = null; const autoStamps = [];
  const setPort = (p) => { if (p !== null && (!p || typeof p.open !== 'function' || typeof p.providers !== 'function')) throw new TypeError('setOpener espera { providers, defaultProvider, room, open }.'); port = p; };
  const callerPane = (c) => { const p = paneOf(c.terminalId); return p && p.status === 'running' && isCoordinator(p.role) ? p : null; };
  function sweep() {
    for (const o of list) if (o.status === 'pending' && (clock() - o.at > OPENING_TTL_MS || paneOf(o.from)?.status !== 'running')) { o.status = 'expired'; o.decidedAt = now(); }
    while (list.length > MAX_OPENINGS) { const i = list.findIndex((o) => o.status !== 'pending' && o.status !== 'opening'); if (i < 0) break; list.splice(i, 1); }
  }
  /** Confere o pedido inteiro antes de aceitar: um item inválido recusa tudo, com o motivo. */
  function parse(args, workspaceId, from) {
    const a = args?.agents; if (!Array.isArray(a) || a.length < 1 || a.length > MAX_AGENTS) return { error: `agents deve ter de 1 a ${MAX_AGENTS} itens.` };
    const provs = port.providers(), out = [];
    const team = typeof port.team === 'function' ? port.team(from) : null, used = new Set(); // time aberto pelo usuário: o Maestro ocupa as vagas dele
    for (const [i, x] of a.entries()) {
      const at = `agents[${i}]`; if (!isObj(x)) return { error: `${at} deve ser um objeto.` };
      const extra = Object.keys(x).filter((k) => !KEYS.includes(k)); if (extra.length) return { error: `${at}: propriedades não permitidas (${extra.map((k) => cleanLine(k, 30)).join(', ')}). O workspace, a conta e as permissões são do usuário.` };
      let route = null;
      if (table) {
        route = typeof x.task_type === 'string' ? table.route(x.task_type) : null;
        if (!route) return { error: `${at}: informe task_type, o tipo da tarefa na tabela do usuário. Use um destes: ${TASK_IDS.join(', ')}.` };
      }
      // a vaga do time: a pedida, senão a primeira livre do papel (do pedido ou da linha)
      let slot = null;
      if (x.team_slot !== undefined && x.team_slot !== null) {
        slot = team?.slots.find((s) => s.slot === x.team_slot) ?? null;
        if (!slot) return { error: `${at}: team_slot inválido. ${team ? `Vagas do time: ${team.slots.map((s) => `${s.slot} (${s.role})`).join(', ')}.` : 'Este terminal não é o Maestro de um time: omita team_slot.'}` };
        if (used.has(slot.slot)) return { error: `${at}: a vaga ${slot.slot} já foi usada neste pedido.` };
        if (x.role !== undefined && x.role !== slot.role) return { error: `${at}: a vaga ${slot.slot} é de ${slot.role}; ajuste o role ou o team_slot.` };
      } else if (team) {
        const want = x.role ?? route?.role, free = team.slots.filter((s) => s.role === want && !used.has(s.slot));
        const same = free.filter((s) => s.provider === x.provider), pool = same.length ? same : free; // IA pedida: a vaga dela primeiro
        slot = pool.find((s) => !s.taken) ?? pool[0] ?? null;
      }
      if (slot) used.add(slot.slot);
      const role = x.role === undefined ? (slot?.role ?? (route && AGENT_ROLES.includes(route.role) ? route.role : 'builder')) : x.role; if (!AGENT_ROLES.includes(role)) return { error: `${at}: role deve ser ${AGENT_ROLES.join(', ')}.` };
      // a IA: a pedida; senão a da linha, se instalada e capaz de receber tarefa; senão a padrão do usuário (o cartão avisa)
      const usable = (v) => { const p = provs.find((y) => y.id === v); return !!(p?.available && p.coordinates); };
      const blank = (v) => v === undefined || v === null || v === '', asked = !blank(x.provider);
      // a IA escolhida pela tabela não pode afrouxar a permissão da conversa (port.allows); a que o usuário pediu segue a regra de sempre
      const allowed = (v) => typeof port.allows !== 'function' || port.allows(v, from) !== false;
      let id = asked ? x.provider : null, why = null;
      if (!asked) {
        const fallback = port.defaultProvider(workspaceId);
        id = allowed(fallback) ? fallback : provs.map((v) => v.id).find((v) => usable(v) && allowed(v)) ?? fallback;
        if (slot && usable(slot.provider) && allowed(slot.provider)) { id = slot.provider; why = 'time'; } // a composição de IAs é a do time que o usuário escolheu; modelo e esforço continuam vindo da tabela
        else if (route) {
          if (!usable(route.provider)) why = 'não está disponível'; else if (!allowed(route.provider)) why = 'não tem o modo de permissão desta conversa'; else id = route.provider;
          // modelo ou esforço pedidos sem dizer a IA: vale uma que os tenha (a da vez, a padrão, depois as outras), em vez de recusar
          const has = (v) => { const o = typeof port.options === 'function' ? port.options(v) : null; return [['model', o?.models], ['effort', o?.efforts]].every(([k, l]) => blank(x[k]) || (typeof x[k] === 'string' && !!pickFrom(l, x[k]))); };
          if (!has(id)) { const other = [fallback, ...provs.map((v) => v.id)].find((v) => usable(v) && allowed(v) && has(v)); if (other) { id = other; why = 'não tem o modelo ou o esforço pedido'; } }
        }
      }
      const p = typeof id === 'string' ? provs.find((v) => v.id === id) : null;
      if (!p || !p.available) return { error: `${at}: IA não instalada. Use uma destas: ${provs.filter((v) => v.available).map((v) => v.id).join(', ')}.` };
      if (!p.coordinates) return { error: `${at}: ${p.label} ainda não recebe tarefas do FORGE. Use: ${provs.filter((v) => v.available && v.coordinates).map((v) => v.id).join(', ')}.` };
      // modelo e esforço: opcionais, só das listas fechadas da IA (o servidor confere de novo ao abrir); fora da lista = recusa com as opções válidas
      const opts = typeof port.options === 'function' ? port.options(p.id) : null, choice = {};
      for (const [k, list, what] of [['model', opts?.models, 'modelo'], ['effort', opts?.efforts, 'esforço']]) {
        if (blank(x[k])) continue;
        const hit = typeof x[k] === 'string' && x[k].length <= 60 ? pickFrom(list, x[k]) : null;
        if (!hit) return { error: `${at}: ${what} inválido para ${p.label}. ${list?.length ? `Use um destes: ${list.map((v) => v.id).join(', ')}.` : `${p.label} não tem escolha de ${what} pelo FORGE; omita ${k}.`}` };
        choice[k] = hit.id; choice[`${k}Label`] = String(hit.label ?? hit.id);
      }
      // o que o pedido não trouxe vem da tabela (só se existir na IA escolhida); o que trouxe diferente dela marca o agente como fora da tabela, com a indicação dela para o usuário comparar
      if (route) {
        const wanted = table.choice(route, p.id), differs = [];
        for (const [k, list] of [['model', opts?.models], ['effort', opts?.efforts]]) {
          const hit = wanted?.[k] ? pickFrom(list, wanted[k]) : null;
          if (choice[k] === undefined) { if (hit) { choice[k] = hit.id; choice[`${k}Label`] = String(hit.label ?? hit.id); } } else if (!hit || hit.id !== choice[k]) differs.push(k);
        }
        const ideal = provs.find((v) => v.id === route.provider), idealOpts = typeof port.options === 'function' ? port.options(route.provider) : null;
        const says = [ideal?.label ?? route.provider, pickFrom(idealOpts?.models, route.model ?? '')?.label ?? 'modelo padrão', pickFrom(idealOpts?.efforts, route.effort ?? '')?.label].filter(Boolean).join(' · ');
        if (x.role !== undefined && AGENT_ROLES.includes(route.role) && role !== route.role) differs.push('role');
        choice.taskType = route.id; choice.typeLabel = route.label; if (route.agent?.name) choice.agentName = route.agent.name; // a instrução dele vai junto da tarefa: o cartão diz
        if (p.id !== route.provider && !asked && why === 'time') choice.tableNote = differs.length ? `IA do time; fora da tabela (ela indica ${says})` : `IA do time; a tabela indica ${says}`;
        else if (p.id !== route.provider) choice.tableNote = !asked && why !== 'não tem o modelo ou o esforço pedido' ? `a tabela indica ${says}, que ${why ?? 'não está disponível'}` : `fora da tabela (ela indica ${says})`;
        else choice.tableNote = differs.length ? `fora da tabela (ela indica ${says})` : 'da sua tabela';
      }
      if (slot && p.id === slot.provider) { choice.templateId = team.id; choice.teamSlot = slot.slot; choice.teamNote = `time ${team.name}: leva as skills e a instrução dele`; } // o servidor confere papel e IA ao abrir
      else if (slot) choice.teamNote = `a vaga do time ${team.name} é de ${provs.find((v) => v.id === slot.provider)?.label ?? slot.provider}: este vai sem as skills e a instrução do time`;
      const permNote = typeof port.permissionNote === 'function' ? port.permissionNote(p.id, from) : null; if (permNote) choice.permNote = `${p.label} ${permNote}`;
      const task = cleanLine(x.task, maxTask + 1); if (!task) return { error: `${at}: a tarefa está vazia.` }; if (task.length > maxTask) return { error: `${at}: a tarefa passa de ${maxTask} caracteres.` };
      out.push({ provider: p.id, providerLabel: p.label, ...(asked ? { providerAsked: true } : {}), role, ...choice, title: x.title === undefined ? '' : cleanLine(x.title, MAX_TITLE), task });
    }
    const room = port.room() + (typeof port.idle === 'function' ? (port.idle({ workspaceId, from }) ?? []).length : 0); if (out.length > room) return { error: room > 0 ? `Só há ${room} ${room === 1 ? 'vaga' : 'vagas'} para terminais agora.` : 'Não há vagas para terminais agora.' };
    return { agents: out };
  }
  function request(caller, args) {
    sweep();
    const pane = callerPane(caller); if (!pane) return { error: 'Só um terminal livre, a conversa do chat ou o Maestro pode abrir terminais. Este terminal tem uma função de time: diga ao usuário para pedir a um terminal livre, ao Maestro, ou abrir pelo menu do workspace.' };
    const workspaceId = workspaceOf(caller.terminalId); if (!port || !workspaceId) return { error: 'Abrir terminais ainda não está disponível neste servidor.' };
    if (list.filter((o) => o.from === caller.terminalId && (o.status === 'pending' || o.status === 'opening')).length >= MAX_PENDING_PER_CALLER) return { error: 'Já há pedidos seus esperando o usuário; aguarde a decisão.' };
    const r = parse(args, workspaceId, caller.terminalId); if (r.error) return r;
    const o = { id: uid('open'), from: caller.terminalId, workspaceId, agents: r.agents, status: 'pending', at: clock(), createdAt: now(), decidedAt: null, decidedBy: null, note: null, code: null, opened: [] };
    list.push(o);
    const cut = clock() - 10 * 60_000; while (autoStamps.length && autoStamps[0] < cut) autoStamps.shift();
    if (isAutonomous() && autoStamps.length + o.agents.length <= AUTO_OPEN_PER_10MIN && !list.some((x) => x !== o && x.from === o.from && x.status === 'opening')) { /* um pedido automático por vez */ for (const _ of o.agents) autoStamps.push(clock()); run(o, 'auto', false).then((r) => { if (r?.ok === false) for (let k = 0; k < o.agents.length; k++) autoStamps.pop(); /* nada abriu: não gasta a cota */ }).catch(() => {}); return { text: `Pedido ${o.id}: abrindo ${o.agents.length} ${o.agents.length === 1 ? 'terminal' : 'terminais'}. As tarefas vão sozinhas; acompanhe com list_tasks.` }; }
    return { text: `Pedido ${o.id} AGUARDANDO a aprovação do usuário na tela. Ao aprovar, os terminais abrem e recebem as tarefas sozinhos. Avise o usuário que o pedido está esperando por ele e não repita o pedido.` };
  }
  /**
   * O que acontece com cada agente pedido, na hora de abrir: 1) se há terminal PARADO da mesma função neste workspace (mesma IA primeiro, depois qualquer), ele recebe a tarefa em vez de abrir outro
   * (abrir outro duplica contexto e gasta vaga e tokens); 2) os demais abrem; 3) se faltar vaga, e SÓ com o OK do usuário, fecham-se parados sem uso, os mais antigos primeiro e só os necessários.
   * Só fecha terminal que o próprio open_agents abriu (`mine`): nunca um aberto à mão pelo usuário. Vaga de time (templateId) nunca reaproveita. `port.idle` já exclui quem trabalha, espera
   * permissão, está em worktree, é de time, tem tarefa na fila ou teria mais permissão do que a conversa que pediu. O plano é refeito a cada chamada (o estado muda entre o cartão e o OK).
   */
  const mine = new Set(); // terminais abertos por open_agents (só estes podem ser fechados para abrir vaga)
  const reserved = new Set(); // panes já escolhidos (para receber tarefa ou fechar) por um pedido em andamento: outro pedido não os escolhe ao mesmo tempo
  function plan(o, { allowClose = true } = {}) {
    const idle = typeof port?.idle === 'function' ? (port.idle({ workspaceId: o.workspaceId, from: o.from }) ?? []).filter((x) => !reserved.has(x.id)) : [], taken = new Set(), pick = o.agents.map(() => null);
    o.agents.forEach((a, i) => { if (a.templateId) return; const cand = idle.filter((x) => !taken.has(x.id) && x.role === a.role), hit = cand.find((x) => x.provider === a.provider) ?? (a.providerAsked ? undefined : cand[0]); /* IA PEDIDA de propósito (ex.: Copilot na revisão de código): só um parado dessa IA serve; senão abre outro */ if (hit) { taken.add(hit.id); pick[i] = hit; } });
    const toOpen = o.agents.map((_, i) => i).filter((i) => !pick[i]), short = Math.max(0, toOpen.length - (port?.room?.() ?? 0));
    const pool = allowClose && typeof port?.close === 'function' ? idle.filter((x) => !taken.has(x.id) && mine.has(x.id)) : [];
    return { pick, toOpen, short, pool, closes: pool.slice(0, short) };
  }
  async function run(o, by, ack) {
    const allowClose = by === 'user', p0 = plan(o, { allowClose }), { pick, toOpen, short } = p0, closed = [], bad = [];
    const pool = p0.pool.filter((x) => (o.shown ?? []).includes(x.id)); // só fecha o que o CARTÃO mostrou ao usuário (o plano pode ter mudado desde então)
    // sem o OK do usuário (modo autônomo) nada é fechado: faltando vaga, o pedido espera no cartão
    if (short > 0 && !allowClose) { o.status = 'pending'; o.note = 'Sem vaga para abrir tudo: aprove na tela para fechar terminais parados sem uso.'; return { ok: false, status: 409, error: o.note, code: null }; }
    o.status = 'opening'; o.note = null; o.code = null; o.decidedBy = by;
    const held = [...pick.filter(Boolean).map((h) => h.id), ...pool.map((x) => x.id)]; held.forEach((id) => reserved.add(id));
    try {
    // etapas: primeiro o que cabe; o resto só depois de uma abertura dar certo (fechar antes de saber se abre perderia o terminal à toa). Sem vaga nenhuma: um de prova, depois o restante.
    const room0 = port.room(), fit = toOpen.slice(0, room0), rest = toOpen.slice(room0), stages = [];
    if (fit.length) stages.push(fit);
    if (rest.length) { if (fit.length) stages.push(rest); else { stages.push(rest.slice(0, 1)); if (rest.length > 1) stages.push(rest.slice(1)); } }
    const res = o.agents.map(() => null), pool2 = [...pool]; let healthy = false, firstCode = null, stageErr = null;
    for (let si = 0; si < stages.length; si++) {
      const idx = stages[si], need = Math.max(0, idx.length - port.room());
      if (need > 0 && (si === 0 || healthy)) for (const x of pool2.splice(0, need)) { try { const r = port.close(x.id); if (r?.ok !== false) { closed.push(x.title || x.id); mine.delete(x.id); } } catch { /* fica aberto; a falta de vaga aparece no resultado */ } }
      else if (need > 0) { for (const i of idx) res[i] = { ok: false, error: stageErr ?? 'sem vaga: nada foi fechado porque a abertura anterior não deu certo' }; continue; }
      let rs = []; try { rs = await port.open({ workspaceId: o.workspaceId, agents: idx.map((i) => o.agents[i]), acknowledgeProjectConfig: ack === true, by, from: o.from }); } catch { rs = []; }
      idx.forEach((i, k) => { res[i] = rs[k]; if (rs[k]?.ok) healthy = true; else { stageErr = String(rs[k]?.error ?? 'não abriu').slice(0, 300); firstCode ??= rs[k]?.code ?? null; } });
    }
    pick.forEach((h, i) => { if (!h) return; const p = paneOf(h.id); res[i] = p?.status === 'running' ? { ok: true, session: p, reused: true } : { ok: false, error: 'o terminal parado fechou antes de receber a tarefa' }; });
    let reused = 0;
    o.agents.forEach((a, i) => { const r = res[i]; if (r?.ok && r.session?.id) { if (!r.reused) mine.add(r.session.id); o.opened.push({ id: r.session.id, title: r.session.title, ...(r.reused ? { reused: true } : {}) }); if (r.reused) reused++; try { addTask({ from: o.from, to: r.session, text: a.task, by, taskType: a.taskType ?? null, reused: r.reused === true }); } catch { bad.push('a tarefa não pôde ser registrada'); } } else bad.push(String(r?.error ?? 'não abriu').slice(0, 300)); });
    if (!o.opened.length) { o.status = 'pending'; o.code = firstCode; o.note = bad[0] ?? 'Os terminais não abriram.'; return { ok: false, status: 409, error: o.note, code: o.code }; } // nada abriu: o pedido continua na tela (ex.: configuração do projeto a confirmar)
    o.status = 'opened'; o.decidedAt = now();
    const parts = []; if (reused) parts.push(`${reused} ${reused === 1 ? 'reaproveitado' : 'reaproveitados'} (terminal parado da mesma função)`); if (closed.length) parts.push(`fechado${closed.length > 1 ? 's' : ''} por falta de vaga: ${closed.join(', ')}`); if (bad.length) parts.push(`${bad.length} de ${o.agents.length} não abriram: ${bad[0]}`);
    if (parts.length) o.note = parts.join(' · ');
    return { ok: true, status: 200 };
    } finally { held.forEach((id) => reserved.delete(id)); }
  }
  async function decide(id, approve, { acknowledgeProjectConfig = false } = {}) {
    sweep(); const o = list.find((x) => x.id === id); if (!o) return { ok: false, status: 404, error: 'Pedido não encontrado.' };
    if (o.status !== 'pending') return { ok: false, status: 409, error: 'Este pedido já foi decidido ou expirou.' };
    if (!approve) { o.status = 'rejected'; o.decidedAt = now(); o.decidedBy = 'user'; return { ok: true, status: 200 }; }
    if (!port) return { ok: false, status: 409, error: 'Abrir terminais ainda não está disponível.' };
    return run(o, 'user', acknowledgeProjectConfig);
  }
  const view = (o) => { const pl = o.status === 'pending' && port ? plan(o) : null; if (pl) o.shown = pl.closes.map((x) => x.id); /* o que o usuário está vendo */ let acc = null; if (pl && typeof port.accountsFor === 'function') { try { acc = port.accountsFor(o.workspaceId, o.agents.map((a) => a.provider)); } catch { acc = null; } } return { id: o.id, from: o.from, workspaceId: o.workspaceId, status: o.status, agents: o.agents.map((a, i) => ({ ...a, ...(acc?.[i] && !pl?.pick[i] ? { account: acc[i] } : {}), ...(pl?.pick[i] ? { reuse: { id: pl.pick[i].id, title: pl.pick[i].title ?? '', provider: pl.pick[i].provider ?? null, differs: !!pl.pick[i].provider && pl.pick[i].provider !== a.provider } } : {}) })), ...(pl?.closes.length ? { closes: pl.closes.map((x) => ({ id: x.id, title: x.title ?? '' })) } : {}), opened: o.opened.map((x) => ({ ...x })), note: o.note, code: o.code, createdAt: o.createdAt, decidedAt: o.decidedAt, decidedBy: o.decidedBy }; };
  /** Para quem pediu (list_tasks): o estado dos pedidos dele, sem repetir as tarefas. */
  const of = (terminalId) => { sweep(); return list.filter((o) => o.from === terminalId).slice(-5).map((o) => ({ id: o.id, status: o.status, opened: o.opened, note: o.note ?? undefined })); };
  const teamFor = (id) => (typeof port?.team === 'function' ? port.team(id) : null);
  return { teamFor, setPort, request, decide, snapshot: () => { sweep(); return list.slice(-20).reverse().map(view); }, of };
}
