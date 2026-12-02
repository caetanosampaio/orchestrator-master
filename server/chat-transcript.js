// Modo chat (docs/chat-spec.md): a conversa a partir do transcript que o Claude Code grava (uma linha JSON por evento). Somente leitura.
// O formato é INTERNO da CLI e muda entre versões: tipo ou bloco desconhecido é ignorado, nunca derruba a leitura. Nada daqui vai para log, banco ou atividade.
import fs from 'node:fs';
import { describeTool, diffOf, resultText } from './chat-tools.js';

export const MAX_ITEMS = 600, MAX_TEXT = 20_000, MAX_BYTES = 4 * 1024 * 1024;
const MAX_READ = 8 * 1024 * 1024, MAX_PASSES = 2, MAX_TOOLS = 400; // leitura síncrona: no máximo 16 MB por volta, e a 1ª leitura de um arquivo grande começa pelo fim
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const iso = (v) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : null);
const clip = (t) => (t.length > MAX_TEXT ? { text: t.slice(0, MAX_TEXT), truncated: true } : { text: t, truncated: false });
// Linhas de usuário que a própria CLI escreve (comandos locais, avisos do sistema): não são mensagens de ninguém.
const INTERNAL = /^<(local-command|command-name|command-message|command-args|system-reminder|task-notification|bash-|user-prompt-submit-hook|ide_)/;
const INTERRUPTED = /^\[Request interrupted/;
const REPORT = /^Relatório de (.{1,120}?) \(task_[0-9a-f]+, texto do agente\): «([\s\S]*)»$/;
const MAESTRO = /^\[Tarefa task_[0-9a-f]+ do maestro\] ?/;
// O chat entrega a mensagem como colagem (para várias linhas chegarem juntas) e a CLI grava um texto colado longo entre estes marcadores. Na tela vale o que a pessoa escreveu.
const PASTED = /<pasted_content(?: id="([\w-]{1,32})")?>\n?([\s\S]*?)\n?<\/pasted_content(?: id="\1")?>/g;
export const unwrapPasted = (t) => String(t ?? '').replace(PASTED, (_, id, body) => body);
export const normalizeText = (t) => String(t ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();

/** Código do erro que a CLI grava como resposta do assistente, sem mostrar o texto técnico. */
export function errorCode(o, full) {
  const text = String(full ?? '').slice(0, 2000); // o texto vem de um arquivo que o agente escreve: as buscas abaixo nunca correm sobre um texto sem teto
  const e = typeof o?.error === 'string' ? o.error : '';
  if (/rate_limit/.test(e) || /usage limit|limit reached|hit your .*limit/i.test(text)) return 'limit';
  if (/auth|oauth/.test(e) || /\/login|invalid api key|not logged in|unauthorized/i.test(text)) return 'login';
  if (/billing/.test(e) || /credit balance|billing/i.test(text)) return 'billing';
  if (/model/.test(e) || /model .*(not found|not available|does not exist)/i.test(text)) return 'model';
  if (/server|overloaded/.test(e) || /\b5\d\d\b|overloaded/i.test(text)) return 'server';
  return 'unknown';
}

/** Modelo da conversa. `apply(linha)` nunca lança; `rev` só anda quando algo que aparece na tela muda. */
export function createModel() {
  const m = { items: [], rev: 0, bytes: 0, hasMore: false, permissionMode: null, model: null, modelAt: null, interruptedAt: null, lastUserAt: null, lastTextAt: null, title: null };
  const tools = new Map(); // tool_use_id -> { item, name, input }
  let anon = 0;
  const size = (it) => (it.text?.length ?? 0) + (it.detail?.length ?? 0) + (it.diff ? it.diff.lines.reduce((n, l) => n + l.s.length, 0) : 0) + 200;
  const push = (it) => {
    m.items.push(it); m.bytes += size(it); m.rev++;
    while (m.items.length > MAX_ITEMS || (m.bytes > MAX_BYTES && m.items.length > 1)) { m.bytes -= size(m.items.shift()); m.hasMore = true; }
    return it;
  };
  const closeRunning = (status) => { for (const t of tools.values()) if (t.item.status === 'running') { t.item.status = status; m.rev++; } };

  function assistant(o, at, id) {
    const msg = o.message; if (typeof msg?.model === 'string' && msg.model !== '<synthetic>' && m.model !== msg.model) { m.model = msg.model.slice(0, 60); m.rev++; }
    if (typeof msg?.model === 'string' && msg.model !== '<synthetic>' && typeof o.timestamp === 'string') m.modelAt = o.timestamp; // quando foi a última resposta: depois de trocar o modelo, a anterior não vale mais
    const blocks = typeof msg?.content === 'string' ? [{ type: 'text', text: msg.content }] : Array.isArray(msg?.content) ? msg.content : [];
    blocks.forEach((b, k) => {
      if (!isObj(b)) return;
      if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
        if (o.isApiErrorMessage === true) push({ id: `${id}:${k}`, at, kind: 'error', code: errorCode(o, b.text), text: clip(b.text.trim()).text.slice(0, 400) });
        else if (msg?.model === '<synthetic>') return; // texto que a própria CLI escreve no lugar de uma resposta (ex.: "No response requested." depois de uma interrupção): não é o agente falando
        else { push({ id: `${id}:${k}`, at, kind: 'text', ...clip(b.text.trim()) }); m.lastTextAt = at; }
      } else if (b.type === 'tool_use' && typeof b.name === 'string') {
        const d = describeTool(b.name, b.input), item = push({ id: `${id}:${k}`, at, kind: 'tool', label: d.label, doing: d.doing, target: d.target, status: 'running' });
        if (typeof b.id === 'string') { tools.set(b.id, { item, name: b.name, input: isObj(b.input) ? b.input : {} }); if (tools.size > MAX_TOOLS) tools.delete(tools.keys().next().value); }
      }
    });
  }
  function toolResult(b, o) {
    const t = typeof b.tool_use_id === 'string' ? tools.get(b.tool_use_id) : null; if (!t) return;
    tools.delete(b.tool_use_id); m.bytes -= size(t.item);
    const denied = o.permissionDecision?.decision === 'reject' || (b.is_error === true && /^The user doesn't want to proceed/i.test(resultText(b.content))); // só a decisão gravada ou o texto fixo da CLI: "rejected" aparece em erros comuns (ex.: git push)
    t.item.status = denied ? 'denied' : b.is_error === true ? 'error' : 'ok';
    const diff = t.item.status === 'ok' ? diffOf(t.name, t.input, o.toolUseResult) : null;
    if (diff) t.item.diff = diff;
    else if (t.name === 'Bash' || t.name === 'PowerShell') { const out = resultText(b.content); t.item.detail = `${String(t.input.command ?? '').slice(0, 2000)}${out ? `\n\n${out}` : ''}`; }
    else if (t.item.status === 'error') t.item.detail = resultText(b.content);
    m.bytes += size(t.item); m.rev++;
  }
  function userText(text, o, at, id) {
    let t = text.trim(); if (!t) return;
    if (INTERRUPTED.test(t)) { m.interruptedAt = at; closeRunning('denied'); push({ id, at, kind: 'notice', code: 'interrupted', text: 'Você interrompeu.' }); return; }
    if (INTERNAL.test(t) || (typeof o.origin?.kind === 'string' && o.origin.kind !== 'human')) return;
    t = unwrapPasted(t).trim(); if (!t) return;
    const rep = REPORT.exec(t); // relatório de um agente aberto pela conversa: chega digitado, mas não é mensagem do usuário
    if (rep) { push({ id, at, kind: 'user', ...clip(rep[2]), status: 'confirmed', source: 'report', from: rep[1].slice(0, 80) }); return; }
    const maestro = MAESTRO.test(t);
    m.lastUserAt = at; push({ id, at, kind: 'user', ...clip(maestro ? t.replace(MAESTRO, '') : t), status: 'confirmed', source: maestro ? 'maestro' : 'you' });
  }
  function user(o, at, id) {
    if (o.isCompactSummary === true) { push({ id, at, kind: 'notice', code: 'compacted', text: 'A conversa ficou longa e foi resumida.' }); return; }
    const c = o.message?.content;
    if (typeof c === 'string') return userText(c, o, at, id);
    if (!Array.isArray(c)) return;
    for (const b of c) if (isObj(b) && b.type === 'tool_result') toolResult(b, o);
    const text = c.filter((b) => isObj(b) && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n\n');
    const imgs = c.filter((b) => isObj(b) && b.type === 'image').length;
    if (text.trim() || imgs) userText(text.trim() || '[imagem]', o, at, id);
  }
  m.apply = (o) => {
    try {
      if (!isObj(o) || o.isSidechain === true) return;
      if (o.type === 'permission-mode' && typeof o.permissionMode === 'string') { if (m.permissionMode !== o.permissionMode) { m.permissionMode = o.permissionMode.slice(0, 30); m.rev++; } return; }
      if (o.isMeta === true) return;
      const at = iso(o.timestamp), id = typeof o.uuid === 'string' && /^[\w-]{1,64}$/.test(o.uuid) ? o.uuid : `n${++anon}`;
      if (o.type === 'assistant') assistant(o, at, id); else if (o.type === 'user') user(o, at, id);
      else if (o.type === 'ai-title' && typeof o.aiTitle === 'string') m.title = o.aiTitle.slice(0, 120);
    } catch { /* linha inesperada: ignorada */ }
  };
  /** O que está acontecendo agora: a última ferramenta em curso, em linguagem comum. */
  m.activity = () => { for (let k = m.items.length - 1; k >= 0 && k > m.items.length - 30; k--) { const it = m.items[k]; if (it.kind === 'tool' && it.status === 'running') return { label: it.doing, target: it.target }; } return null; };
  return m;
}

/**
 * Leitor incremental: só o que foi acrescentado desde a última vez, por BYTES (nunca corta um caractere) e até a última quebra de linha. Arquivo que encolheu ou trocou = conversa refeita do zero.
 * `locate()` devolve o caminho (já conferido: pasta da conta da sessão, arquivo comum) ou null enquanto a CLI não o criou.
 */
export function createReader({ locate }) {
  const r = { model: createModel(), health: 'waiting_file', file: null, offset: 0, ino: null, base: 0 };
  const reset = () => { r.base += r.model.rev + 1; r.model = createModel(); r.offset = 0; };
  /** Revisão que só cresce, mesmo quando a conversa é refeita. */
  r.rev = () => r.base + r.model.rev;
  r.poll = () => {
    let fd;
    try {
      const file = r.file ?? locate(); if (!file) { r.health = 'waiting_file'; return r; }
      const st = fs.lstatSync(file); if (!st.isFile()) throw new Error('não é arquivo comum');
      if (r.file !== file || (r.ino !== null && st.ino !== r.ino) || st.size < r.offset) { if (r.file !== null) reset(); r.file = file; r.ino = st.ino; if (st.size > MAX_READ) { r.offset = st.size - MAX_READ; r.skip = true; r.model.hasMore = true; } } // conversa enorme: só o fim (a tela guarda no máximo 600 itens)
      for (let pass = 0; pass < MAX_PASSES && st.size > r.offset; pass++) {
        const len = Math.min(st.size - r.offset, MAX_READ), buf = Buffer.alloc(len); fd ??= fs.openSync(file, 'r');
        const n = fs.readSync(fd, buf, 0, len, r.offset), nl = buf.subarray(0, n).lastIndexOf(0x0a);
        if (nl < 0) { if (n === MAX_READ) { r.offset += n; continue; } break; } // linha incompleta (espera) ou gigante demais (pula)
        let from = 0; if (r.skip) { from = buf.indexOf(0x0a) + 1; r.skip = false; } // começou no meio de uma linha: ela é descartada
        for (const ln of buf.subarray(from, Math.max(from, nl)).toString('utf8').split('\n')) { if (!ln) continue; let o; try { o = JSON.parse(ln); } catch { continue; } r.model.apply(o); }
        r.offset += nl + 1;
      }
      r.health = 'ok';
    } catch { r.health = r.file ? 'unreadable' : 'waiting_file'; r.file = null; }
    finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* já fechado */ } }
    return r;
  };
  return r;
}
