// Modo chat (docs/chat-spec.md): pedidos de permissão, perguntas e planos do Claude Code, recebidos pelo hook oficial `PermissionRequest` (http) e respondidos NA CONEXÃO daquele pedido.
// Regras que não mudam:
//  - nunca por teclas: a resposta é um objeto estruturado preso à conexão; não há como aprovar outro diálogo;
//  - o token do hook (por terminal, só o hash em memória) ABRE um pedido e espera; quem decide é a interface, pelas rotas de /api (Host, Origin e token de sessão);
//  - na dúvida responde 204 (sem decisão): o diálogo continua no terminal, exatamente como sem o chat;
//  - pedidos vivem só em memória: nada é restaurado nem decidido depois de um reinício.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isAllowedHost } from './origin-guard.js';
import { permissionCard } from './chat-tools.js';

export const MAX_OPEN = 8, MAX_BODY = 1024 * 1024, HOOK_ENV = 'FORGE_HOOK_TOKEN', MAX_MESSAGE = 2000, MAX_OTHER = 2000, HOLD_SECONDS = 3600;
const RETIRE_ALL = new Set(['Stop', 'StopFailure', 'UserPromptSubmit', 'SessionEnd']);
export const HOOK_EVENTS = Object.freeze(['PostToolUse', 'PostToolUseFailure', 'Stop', 'StopFailure', 'UserPromptSubmit', 'SessionEnd']); // avisos curtos; o SessionStart não chega por http
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const sha = (t) => createHash('sha256').update(String(t)).digest();
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : isObj(v) ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v) ?? 'null');
/** Identidade de um pedido para casar com o `PostToolUse`: a pergunta volta com as respostas e o plano com campos extras, então ali só conta o que não muda. */
const keyOf = (b) => `${b.tool_name}|${canon(b.tool_name === 'AskUserQuestion' ? b.tool_input?.questions : b.tool_name === 'ExitPlanMode' ? b.tool_input?.plan : b.tool_input)}`;
const clean = (t, n) => String(t).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '').trim().slice(0, n);

/** hooks.json do plugin do chat: só http para o próprio FORGE; `onFailure: continue` = se o FORGE não responder, a CLI segue o fluxo normal dela. */
export function chatHooksJson(url) {
  const h = (timeout) => [{ hooks: [{ type: 'http', url, timeout, headers: { Authorization: `Bearer $${HOOK_ENV}` }, allowedEnvVars: [HOOK_ENV], onFailure: 'continue' }] }];
  return { hooks: { PermissionRequest: h(HOLD_SECONDS), ...Object.fromEntries(HOOK_EVENTS.map((e) => [e, h(5)])) } };
}
/** Plugin regravado antes de CADA terminal (a porta muda no app desktop, e um hooks.json alterado por fora não chega à próxima sessão). Fora do workspace do usuário. null se não der: o terminal abre igual, sem o chat responder permissões. */
export function writeHooksPlugin(dir, url) {
  try {
    const files = { '.claude-plugin/plugin.json': { name: 'forge-chat', version: '1.0.0', description: 'FORGE: pedidos de permissao do modo chat' }, 'hooks/hooks.json': chatHooksJson(url) };
    for (const [rel, body] of Object.entries(files)) { const f = path.join(dir, rel), tmp = `${f}.${randomBytes(6).toString('hex')}.tmp`; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmp, `${JSON.stringify(body, null, 1)}\n`, { flag: 'wx' }); fs.renameSync(tmp, f); } // nome aleatório e `wx`: um link plantado no lugar do temporário não é seguido
    return dir;
  } catch { return null; }
}

/** As perguntas do AskUserQuestion, com tipos conferidos; null se não dá para montar a tela com segurança (vira cartão desconhecido). */
function questionsOf(input) {
  if (!Array.isArray(input?.questions) || !input.questions.length || input.questions.length > 8) return null;
  const out = [], seen = new Set();
  for (const q of input.questions) {
    if (!isObj(q) || typeof q.question !== 'string' || !q.question.trim() || seen.has(q.question) || !Array.isArray(q.options) || !q.options.length || q.options.length > 12) return null;
    seen.add(q.question); const options = [], labels = new Set();
    for (const o of q.options) { if (!isObj(o) || typeof o.label !== 'string' || !o.label.trim() || labels.has(o.label)) return null; labels.add(o.label); options.push({ label: o.label.slice(0, 300), description: typeof o.description === 'string' ? o.description.slice(0, 600) : '' }); }
    out.push({ header: typeof q.header === 'string' ? q.header.slice(0, 60) : '', question: q.question.slice(0, 2000), multiSelect: q.multiSelect === true, options });
  }
  return out;
}

/**
 * O que "permitir nesta conversa" pode aplicar: só as sugestões que a própria CLI mandou, só `destination: session`, só regra de permitir (da própria sugestão), `acceptEdits` ou pasta DENTRO da
 * pasta da sessão. Nunca `bypassPermissions`/`auto`, nunca gravado em arquivo. Devolve { updates, text } ou null.
 */
export function sessionGrant(suggestions, { cwd = null, tool = '' } = {}) {
  if (!Array.isArray(suggestions)) return null;
  const inside = (d) => { if (!cwd || typeof d !== 'string') return false; const r = path.relative(path.resolve(cwd), path.resolve(cwd, d)); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
  const updates = [], texts = [];
  for (const x of suggestions.slice(0, 12)) {
    if (!isObj(x)) continue;
    if (x.type === 'addRules' && x.behavior === 'allow' && Array.isArray(x.rules) && x.rules.length && x.rules.length <= 12) {
      const rules = x.rules.filter((r) => isObj(r) && r.toolName === tool && typeof r.ruleContent === 'string' && r.ruleContent.trim() && r.ruleContent.length <= 400).map((r) => ({ toolName: r.toolName, ruleContent: r.ruleContent })); // regra sem conteúdo liberaria a ferramenta inteira
      if (rules.length === x.rules.length) { updates.push({ type: 'addRules', rules, behavior: 'allow', destination: 'session' }); texts.push(`Permitir ${rules.map((r) => `"${r.ruleContent}"`).join(' e ')} nesta conversa`); }
    } else if (x.type === 'setMode' && x.mode === 'acceptEdits' && ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(tool)) { updates.push({ type: 'setMode', mode: 'acceptEdits', destination: 'session' }); texts.push('Permitir alterações de arquivos nesta conversa'); }
    else if (x.type === 'addDirectories' && Array.isArray(x.directories) && x.directories.length && x.directories.every(inside)) { updates.push({ type: 'addDirectories', directories: [...x.directories], destination: 'session' }); texts.push('Permitir mexer na pasta do projeto nesta conversa'); }
  }
  return updates.length ? { updates, text: texts.join('; ').slice(0, 300) } : null;
}

/** `paneOf(terminalId)` -> { id, status, claudeSessionId, view, cwd, chat } ou null. `onChange(terminalId)` avisa a tela. */
export function createApprovals({ paneOf, enabled = () => true, now = () => new Date().toISOString(), onChange = () => {}, onEvent = () => {}, onSession = () => {} } = {}) {
  const byTerminal = new Map(); // terminalId -> { hash }
  const open = new Map();       // reqId -> pedido
  const closed = new Map();     // reqId -> terminalId dos últimos que saíram (409 em vez de 404: "já foi respondido ou retirado")
  const strayed = new Set();    // terminais cuja CLI mudou de sessão (ex.: /clear no terminal): o chat não sabe mais o estado dela e para de digitar e de aceitar cartões
  const of = (terminalId) => [...open.values()].filter((r) => r.terminalId === terminalId);

  function issue(terminalId) { const token = randomBytes(24).toString('hex'); byTerminal.set(terminalId, { hash: sha(token) }); return token; }
  function terminalOf(header) {
    const m = /^Bearer ([0-9a-f]{48})$/.exec(String(header ?? '')); if (!m) return null;
    const h = sha(m[1]); let found = null;
    for (const [id, t] of byTerminal) if (timingSafeEqual(t.hash, h)) found = id; // percorre todos: o tempo não diz qual casou
    return found;
  }
  const answer = (r, obj) => { try { if (obj) r.res.status(200).json(obj); else r.res.status(204).end(); } catch { /* conexão já fechada */ } };
  const drop = (r) => { if (!open.delete(r.id)) return false; clearTimeout(r.timer); closed.set(r.id, r.terminalId); if (closed.size > 200) closed.delete(closed.keys().next().value); onChange(r.terminalId); return true; };
  /** Tira o cartão SEM decidir: a CLI segue com o diálogo do terminal. */
  function release(terminalId) { for (const r of of(terminalId)) { if (drop(r) && r.status === 'open') answer(r, null); } }
  function revoke(terminalId) { release(terminalId); byTerminal.delete(terminalId); strayed.delete(terminalId); }

  function card(body, pane) {
    const tool = String(body.tool_name ?? ''), input = isObj(body.tool_input) ? body.tool_input : {};
    if (tool === 'AskUserQuestion') { const questions = questionsOf(input); return questions ? { kind: 'question', questions, canAllow: true, canAllowSession: false, subjectTruncated: false } : { kind: 'unknown', canAllow: false, canAllowSession: false, subjectTruncated: false }; }
    if (tool === 'ExitPlanMode') return typeof input.plan === 'string' && input.plan.trim() ? { kind: 'plan', plan: input.plan.slice(0, 40_000), canAllow: input.plan.length <= 40_000, canAllowSession: false, subjectTruncated: input.plan.length > 40_000 } : { kind: 'unknown', canAllow: false, canAllowSession: false, subjectTruncated: false };
    const c = permissionCard(tool, input), grant = c.canAllow ? sessionGrant(body.permission_suggestions, { cwd: pane.cwd, tool }) : null;
    return { kind: 'permission', ...c, canAllowSession: !!grant, ...(grant ? { sessionText: grant.text } : {}), grant };
  }

  /** POST /agent-hook. Nunca lança; na dúvida, 204. */
  function handle(req, res) {
    const terminalId = terminalOf(req.headers.authorization); if (!terminalId) return res.status(401).end();
    const b = req.body, pane = paneOf(terminalId);
    if (!isObj(b) || !pane || pane.status !== 'running') return res.status(204).end();
    if (b.session_id !== pane.claudeSessionId) {
      const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(b.session_id));
      if (uuid && !strayed.has(terminalId)) { strayed.add(terminalId); release(terminalId); onChange(terminalId); } // o CHAT nunca adota o id novo: segue sem digitar nem mostrar cartões
      // o TERMINAL sim (consumo, registro, nome): o token prova que o aviso veio deste pane; só o fluxo principal (sem agent_id) e com o evento de quem já está na conversa nova
      if (uuid && typeof b.agent_id !== 'string' && ['UserPromptSubmit', 'Stop', 'StopFailure', 'PostToolUse', 'PostToolUseFailure'].includes(String(b.hook_event_name))) { try { onSession(terminalId, b.session_id, b); } catch { /* informativo */ } }
      return res.status(204).end();
    }
    const ev = String(b.hook_event_name ?? '');
    if (ev !== 'PermissionRequest') {
      res.status(204).end();
      if (typeof b.agent_id === 'string' && ev !== 'PostToolUse' && ev !== 'PostToolUseFailure') return undefined; // fim de um ajudante não é o fim da conversa
      if (RETIRE_ALL.has(ev)) release(terminalId);
      else if (ev === 'PostToolUse' || ev === 'PostToolUseFailure') { const k = keyOf(b), r = of(terminalId).find((x) => x.key === k); if (r && drop(r) && r.status === 'open') answer(r, null); }
      if (ev === 'PostToolUseFailure' && b.is_interrupt === true) return undefined; // o Esc cortou a ferramenta: não é "voltou a trabalhar" (não vem Stop depois)
      try { onEvent(terminalId, ev, b); } catch { /* informativo */ }
      return undefined;
    }
    if (!enabled() || strayed.has(terminalId) || pane.view !== 'chat' || pane.chat !== 'full' || of(terminalId).length >= MAX_OPEN || typeof b.tool_name !== 'string') return res.status(204).end();
    const { grant = null, ...view } = card(b, pane);
    if (view.kind === 'unknown') return res.status(204).end(); // sem dado estruturado: o diálogo fica no terminal e a tela mostra "Ver no terminal"
    const r = { id: `req_${randomBytes(6).toString('hex')}`, at: now(), terminalId, status: 'open', view, grant, tool: b.tool_name, input: isObj(b.tool_input) ? b.tool_input : {}, key: keyOf(b), res };
    open.set(r.id, r);
    r.timer = setTimeout(() => { if (drop(r) && r.status === 'open') answer(r, null); }, (HOLD_SECONDS - 5) * 1000); r.timer.unref?.();
    res.on('close', () => drop(r)); // a CLI desistiu (Esc, fim do processo): o cartão sai
    onChange(terminalId);
    return undefined;
  }

  const bad = (error, status = 400, code) => ({ ok: false, status, error, ...(code ? { code } : {}) });
  /** A decisão do usuário. Valida tudo ANTES de responder à CLI; uma só vez por pedido. */
  function decide(terminalId, reqId, body) {
    const r = open.get(String(reqId));
    if (!r && closed.get(String(reqId)) === terminalId) return bad('Este pedido já foi respondido ou retirado.', 409, 'request_closed');
    if (!r || r.terminalId !== terminalId) return bad('Este pedido não existe.', 404);
    if (r.status !== 'open') return bad('Este pedido já foi respondido.', 409, 'request_closed');
    const b = isObj(body) ? body : {}, message = b.message === undefined || b.message === null ? '' : typeof b.message === 'string' && b.message.length <= MAX_MESSAGE ? clean(b.message, MAX_MESSAGE) : null;
    if (message === null) return bad(`O motivo deve ser um texto de até ${MAX_MESSAGE} caracteres.`);
    let decision;
    if (r.view.kind === 'question' && b.decision !== 'deny') {
      if (!Array.isArray(b.answers) || b.answers.length !== r.view.questions.length) return bad('Responda todas as perguntas.');
      const answers = {};
      for (let k = 0; k < b.answers.length; k++) {
        const a = b.answers[k], q = r.input.questions[k], opts = isObj(a) && Array.isArray(a.options) ? a.options : null, other = isObj(a) && typeof a.other === 'string' ? clean(a.other, MAX_OTHER) : '';
        if (!opts || opts.some((i) => !Number.isInteger(i) || i < 0 || i >= q.options.length) || new Set(opts).size !== opts.length) return bad('Opção inválida.');
        if (!opts.length && !other) return bad('Responda todas as perguntas.');
        if (q.multiSelect !== true && opts.length + (other ? 1 : 0) > 1) return bad('Esta pergunta aceita uma resposta só.');
        Object.defineProperty(answers, q.question, { value: [...opts.sort((x, y) => x - y).map((i) => q.options[i].label), ...(other ? [other] : [])].join(', '), enumerable: true }); // defineProperty: "__proto__" como pergunta é só texto
      }
      decision = { behavior: 'allow', updatedInput: { ...r.input, answers } };
    } else if (b.decision === 'deny') decision = { behavior: 'deny', message: message || 'O usuário não permitiu. Não tente de outro jeito sem perguntar.' };
    else if (b.decision === 'allow' || (b.decision === 'allow_session' && r.view.kind === 'permission')) {
      if (!r.view.canAllow) return bad('Este pedido é grande demais para ser aprovado por aqui: veja no terminal.', 409, 'too_large');
      if (b.decision === 'allow_session' && !r.grant) return bad('Este pedido não pode ser liberado para a conversa inteira.');
      decision = { behavior: 'allow', ...(r.view.kind === 'plan' ? { updatedInput: r.input } : {}), ...(b.decision === 'allow_session' ? { updatedPermissions: r.grant.updates } : {}) };
    } else return bad('Decisão inválida.');
    if (r.res.destroyed || r.res.writableEnded) { drop(r); return bad('O agente já não espera esta resposta.', 409, 'request_closed'); } // a conexão caiu um instante antes: nada foi decidido
    r.status = 'sent'; answer(r, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } });
    try { onEvent(terminalId, 'PostToolUse', {}); } catch { /* informativo */ } // respondido: o agente volta a trabalhar (um comando longo não pode aparecer como "aguardando você" até acabar)
    onChange(terminalId); // o cartão sai quando a conexão fecha (o 'close' da resposta) ou no próximo evento da CLI
    return { ok: true, status: 200, request: publicOf(r) };
  }
  const publicOf = (r) => ({ id: r.id, at: r.at, status: r.status, ...r.view });
  const knows = (header) => terminalOf(header) !== null;
  return { issue, revoke, release, knows, strayed: (id) => strayed.has(id), handle, decide, hasOpen: (id) => of(id).some((r) => r.status === 'open'), list: (id) => of(id).map(publicOf), openedAt: (id) => of(id).find((r) => r.status === 'open')?.at ?? null, closeAll: () => { for (const r of [...open.values()]) { drop(r); if (r.status === 'open') answer(r, null); } } };
}

/** Rota da CLI, fora de /api: Host local, NADA de navegador (Origin/Sec-Fetch-*), token por terminal e corpo próprio. Montada ANTES do express.json geral (100 KB não cabem um Write grande). */
export function setupAgentHook(app, { approvals, express }) {
  app.post('/agent-hook', (req, res, next) => {
    if (!isAllowedHost(req.headers.host) || req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined) return res.status(403).end();
    if (!approvals.knows(req.headers.authorization)) return res.status(401).end(); // ANTES de ler o corpo: sem token, nem 1 byte é interpretado
    return next();
  }, express.json({ limit: MAX_BODY }), (req, res) => { approvals.handle(req, res); }, (err, req, res, _next) => { res.status(204).end(); }); // corpo ilegível ou grande demais: sem decisão
  app.all('/agent-hook', (req, res) => res.status(405).end());
}
