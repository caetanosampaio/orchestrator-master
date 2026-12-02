// Modo chat (contrato em docs/chat-spec.md): tudo o que a tela decide sem React nem DOM. PURO, testado em server/test/chat-view.test.mjs.

export const MAX_TEXT = 16000, POLL_MS = 3000, GAP_MS = 150, RETRY_MIN_MS = 1000, RETRY_MAX_MS = 15000;
const list = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v : '');

/* ---------- texto literal: nada invisível passa despercebido ---------- */
// Controles (menos quebra de linha e tab), espaços que não são o comum, largura zero, bidi, preenchimentos e seletores: num comando, qualquer um deles faz o que se lê diferir do que roda.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u00a0\u00ad\u034f\u061c\u115f\u1160\u1680\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u2028-\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\uffff]|[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g;
const hex4 = (n) => `\\u${n.toString(16).toUpperCase().padStart(4, '0')}`;
/** O escape de um trecho escondido; '' = par substituto comum (emoji, ideograma), que se mostra normalmente. */
function escapeOf(m) {
  if (m.length !== 2) return hex4(m.charCodeAt(0));
  const c = m.codePointAt(0);
  return c >= 0xe0000 || (c >= 0x1d173 && c <= 0x1d17a) ? hex4(m.charCodeAt(0)) + hex4(m.charCodeAt(1)) : '';
}
/** [{ t, esc }]: o texto em pedaços, com os caracteres escondidos trocados por \uXXXX e marcados (um "\u202e" digitado de verdade não vem marcado). */
export function visibleParts(text) {
  const s = str(text), out = []; let from = 0;
  for (const m of s.matchAll(HIDDEN)) {
    const esc = escapeOf(m[0]); if (!esc) continue;
    if (m.index > from) out.push({ t: s.slice(from, m.index), esc: false });
    const last = out.at(-1); if (last?.esc) last.t += esc; else out.push({ t: esc, esc: true });
    from = m.index + m[0].length;
  }
  if (from < s.length) out.push({ t: s.slice(from), esc: false });
  return out;
}
export const visibleText = (text) => visibleParts(text).map((p) => p.t).join('');
/** Prosa (texto da IA, perguntas): só o que troca a ORDEM das letras ou é controle vira \uXXXX; emoji, acento e espaço especial ficam como são. */
export const proseText = (text) => str(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, (c) => hex4(c.charCodeAt(0)));

/* ---------- mensagem do usuário ---------- */
const PREFIX = /^[\s\u200b-\u200f\u2060]*([!/#&])/;
/** Por que esta mensagem não pode ser enviada (frase para o usuário), ou null. O servidor confere de novo. */
export function messageError(text) {
  const s = str(text);
  if (!s.trim()) return 'Escreva uma mensagem.';
  if (s.length > MAX_TEXT) return `A mensagem é longa demais (${s.length.toLocaleString('pt-BR')} de ${MAX_TEXT.toLocaleString('pt-BR')} caracteres). Divida em partes.`;
  const p = PREFIX.exec(s);
  if (p) return `A mensagem não pode começar com "${p[1]}", porque no terminal isso é um comando. Comece com uma palavra.`;
  return null;
}
/** Identificador da mensagem, no formato que o servidor aceita: repetir o mesmo nunca envia duas vezes. */
export const newClientId = (c = globalThis.crypto) => (typeof c?.randomUUID === 'function' ? c.randomUUID().replace(/-/g, '') : Array.from(c.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')).slice(0, 32);

/* ---------- mescla ---------- */
/** A resposta do servidor sobre a conversa que já está na tela: resposta velha (rev menor) é ignorada, e item/pedido igual mantém a identidade (a tela não redesenha o que não mudou). */
export function mergeChat(prev, next, { force = false } = {}) {
  if (!next || typeof next !== 'object' || next.unchanged) return prev;
  if (prev && !force && Number.isFinite(next.rev) && Number.isFinite(prev.rev) && next.rev < prev.rev) return prev;
  const keep = (old, now) => {
    const by = new Map(list(old).map((x) => [x.id, x])), seen = new Set();
    return list(now).filter((x) => x && typeof x === 'object' && !seen.has(x.id) && seen.add(x.id)).map((x) => { const o = by.get(x.id); return o && JSON.stringify(o) === JSON.stringify(x) ? o : x; });
  };
  return { ...next, items: keep(prev?.items, next.items), requests: keep(prev?.requests, next.requests) };
}
/** Envios desta tela que o servidor ainda não mostra: some quando o item chega, ou quando uma busca POSTERIOR ao envio não o trouxe (foi cancelado). */
export const prunePending = (pending, items, seq) => { const ids = new Set(list(items).map((i) => i.id)); return pending.filter((p) => !p.itemId || (!ids.has(p.itemId) && !(seq > p.after))); };
/** A conversa da tela: o que o servidor tem e, no fim, o que ainda está sendo enviado (ou falhou). */
export const withPending = (items, pending) => {
  const ids = new Set(list(items).map((i) => i.id));
  return [...list(items), ...list(pending).filter((p) => !p.itemId || !ids.has(p.itemId)).map((p) => ({ id: `local-${p.clientId}`, kind: 'user', text: p.text, status: p.status, source: 'you', clientId: p.clientId, error: p.error }))];
};

/* ---------- ferramentas agrupadas ---------- */
/** Ferramentas seguidas viram um grupo só; o resto passa como está. O id do grupo é o da primeira: ele não muda quando outra entra. */
export function groupItems(items) {
  const out = [];
  for (const it of list(items)) {
    if (!it || typeof it !== 'object') continue;
    const last = out.at(-1);
    if (it.kind !== 'tool') out.push({ kind: 'item', id: it.id, item: it });
    else if (last?.kind === 'tools') last.tools.push(it);
    else out.push({ kind: 'tools', id: it.id, tools: [it] });
  }
  return out;
}
// O servidor já manda o rótulo em linguagem comum ("Leu", "Editou", "Rodou um comando"): aqui só se conta. O que não está na lista entra em "fez outras ações".
const VERBS = [
  [/^(Leu|Lendo)$/, 'leu', 'arquivo', 'arquivos'], [/^(Editou|Editando)$/, 'editou', 'arquivo', 'arquivos'], [/^(Escreveu|Escrevendo)$/, 'escreveu', 'arquivo', 'arquivos'],
  [/^(Rodou|Rodando) um comando$/, 'rodou', 'comando', 'comandos'], [/^(Procurou|Procurando|Olhou|Olhando)\b/, 'procurou', 'vez', 'vezes'],
  [/^(Abriu|Abrindo) uma página$/, 'abriu', 'página', 'páginas'], [/^(Pesquisou|Pesquisando) na internet$/, 'pesquisou na internet', 'vez', 'vezes'],
];
/** "Leu 3 arquivos, editou 1", com o que deu errado ou não foi permitido no fim. */
export function toolsSummary(tools) {
  const by = new Map(); let other = 0, error = 0, denied = 0;
  for (const t of list(tools)) {
    if (t.status === 'denied') { denied++; continue; } // o que você não permitiu não aconteceu: não entra como "editou"
    if (t.status === 'error') error++;
    const v = VERBS.find(([re]) => re.test(str(t.label).trim()));
    if (v) by.set(v, (by.get(v) ?? 0) + 1); else other++;
  }
  const parts = []; let noun = '';
  for (const [v, n] of by) { const same = noun === v[2]; noun = v[2]; parts.push(`${v[1]} ${n}${same ? '' : ` ${n === 1 ? v[2] : v[3]}`}`); } // o nome igual ao anterior não se repete
  if (other) parts.push(`fez ${parts.length ? 'mais ' : ''}${other} ${other === 1 ? 'ação' : 'ações'}`);
  if (error) parts.push(`${error} com erro`);
  if (denied) parts.push(`${denied} não ${denied === 1 ? 'permitida' : 'permitidas'}`);
  const s = parts.join(', ');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
/** Estado do grupo para o ícone: trabalhando > erro > não permitida > ok. */
export const toolsState = (tools) => { const has = (x) => list(tools).some((t) => t.status === x); return has('running') ? 'working' : has('error') ? 'failed' : has('denied') ? 'exited' : 'done'; };

/* ---------- estado da conversa ---------- */
export const ERROR_TEXT = {
  limit: { title: 'O limite de uso desta conta acabou.', hint: 'Espere o limite renovar ou escolha outra conta.', link: 'accounts' },
  login: { title: 'É preciso entrar de novo na sua conta.', hint: 'Conecte a conta nas Configurações e envie a mensagem outra vez.', link: 'accounts' },
  billing: { title: 'Há um problema com o pagamento desta conta.', hint: 'Confira a assinatura no site da IA.', link: 'accounts' },
  model: { title: 'O modelo escolhido não está disponível.', hint: 'Escolha outro modelo no terminal e tente de novo.' },
  server: { title: 'O serviço da IA não respondeu.', hint: 'Costuma ser passageiro. Tente de novo em alguns minutos.' },
  unknown: { title: 'Algo deu errado.', hint: 'Tente de novo ou veja no terminal.' },
};
export const errorInfo = (code) => (Object.hasOwn(ERROR_TEXT, str(code)) ? ERROR_TEXT[code] : ERROR_TEXT.unknown);

const hasOpen = (chat) => list(chat?.requests).some((r) => r?.status === 'open');
/** O que a tela mostra embaixo da conversa: { kind, text, tone }. */
export function chatStatus(chat, session = {}) {
  if ((chat?.chat ?? session.chat) === 'none') return { kind: 'none', tone: 'exited', text: 'Esta IA ainda não tem chat no FORGE.' };
  if (chat?.state === 'ended' || (session.status && session.status !== 'running')) return { kind: 'ended', tone: 'exited', text: 'Esta conversa foi encerrada.' };
  if (!chat) return { kind: 'opening', tone: 'starting', text: 'Abrindo a conversa…' };
  if (hasOpen(chat)) return { kind: 'needs_you', tone: 'waiting', text: 'O agente espera a sua resposta.' };
  if (chat.health === 'unreadable') return { kind: 'unreadable', tone: 'failed', text: 'Não foi possível ler a conversa. Ela continua no terminal.' };
  if (chat.state === 'starting') return { kind: 'opening', tone: 'starting', text: 'Abrindo a conversa…' };
  if (chat.state === 'working') {
    const label = str(chat.activity?.label).trim(), target = visibleText(str(chat.activity?.target).trim());
    return label ? { kind: 'tool', tone: 'working', text: target ? `${label}${labelSep(label)}${target}` : `${label}…` } : { kind: 'thinking', tone: 'working', text: 'Pensando…' };
  }
  if (chat.state === 'needs_you') return { kind: 'needs_you', tone: 'waiting', text: 'O agente espera você. Se não aparecer um pedido aqui, veja no terminal.' };
  if (chat.state === 'error') return { kind: 'error', tone: 'failed', text: 'O agente parou por causa de um erro.' };
  if (chat.state === 'ready') return list(chat.items).length ? { kind: 'idle', tone: 'idle', text: '' } : { kind: 'empty', tone: 'idle', text: '' };
  return { kind: 'unknown', tone: 'idle', text: 'Sem notícia do agente agora. Sua mensagem espera na fila.' };
}
/** Só dá para parar quando há trabalho em curso e nenhum pedido aberto (o servidor recusa os outros casos). */
export const canStop = (chat) => chat?.state === 'working' && !hasOpen(chat);
/** O pedido pode ser aprovado aqui? Texto que não aparece inteiro, e tipo desconhecido, nunca. */
export const canApprove = (r) => r?.status === 'open' && ['permission', 'plan'].includes(r.kind) && r.canAllow === true && r.subjectTruncated !== true;
/** Respostas das perguntas no formato do servidor, ou null enquanto falta alguma. `draft[i]` = { picked: [índices], otherOn, other }. */
export function buildAnswers(questions, draft) {
  const out = [];
  for (const [i, q] of list(questions).entries()) {
    const d = draft?.[i] ?? {}, max = list(q.options).length, picked = [...new Set(list(d.picked))].filter((n) => Number.isInteger(n) && n >= 0 && n < max).sort((a, b) => a - b);
    const other = d.otherOn ? str(d.other).trim() : '';
    if (d.otherOn && !other) return null;
    const options = q.multiSelect ? picked : other ? [] : picked.slice(0, 1); // resposta única: o texto livre substitui a opção
    if (!options.length && !other) return null;
    out.push({ options, ...(other ? { other } : {}) });
  }
  return out.length ? out : null;
}
/** A visão gravada no workspace (ausente = terminal, para quem já usa). */
export const viewOf = (ws) => (ws?.view === 'chat' ? 'chat' : 'terminal');
/** A sessão nasceu numa IA sem chat, embora o workspace seja de chat? */
export const openedWithoutChat = (view, session) => view === 'chat' && session?.chat === 'none';
export const NO_CHAT_NOTE = 'Esta IA ainda não tem chat no FORGE; abriu no terminal.';
const FAMILY = '(fable|opus|sonnet|haiku)', cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const EFFORT_NAME = { low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' };
/**
 * Nome do modelo para gente: "claude-opus-5-5" → "Opus 5.5", "claude-sonnet-4-20250514" → "Sonnet 4", "claude-3-5-haiku-20241022" → "Haiku 3.5", "opus" → "Opus".
 * Vazio = '' (a tela diz "padrão"). Desconhecido: o próprio texto, curto e sem caractere invisível.
 */
export function modelName(id, options = null) {
  const s = str(id).trim(); if (!s) return '';
  const known = (options?.models ?? []).find((m) => m?.id === s); if (known) return str(known.label) || s;
  const l = s.toLowerCase();
  let m = new RegExp(`^claude-${FAMILY}-(\\d+)(?:-(\\d{1,2}))?(?:-|$)`).exec(l); if (m) return `${cap(m[1])} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
  m = new RegExp(`^claude-(\\d+)(?:-(\\d))?-${FAMILY}(?:-|$)`).exec(l); if (m) return `${cap(m[3])} ${m[1]}${m[2] ? `.${m[2]}` : ''}`;
  m = new RegExp(`^${FAMILY}$`).exec(l); if (m) return cap(m[1]);
  return proseText(s).slice(0, 32);
}
/** Nível de esforço para gente ("high" → "Alto"); vazio = '' (padrão da CLI). */
export function effortName(id, options = null) {
  const s = str(id).trim(); if (!s) return '';
  const known = (options?.efforts ?? []).find((e) => e?.id === s);
  return (known && str(known.label)) || EFFORT_NAME[s] || proseText(s).slice(0, 16);
}
/**
 * Texto do botão da IA no campo do chat: "Claude Opus 5.5 · alto". Sem modelo conhecido, só a IA; sem esforço escolhido, sem o esforço. Sempre os nomes legíveis.
 * `ai` = nome curto da IA (provider-catalog aiShortName).
 */
export function agentChipText(ai, model, effort, options = null) {
  const m = modelName(model, options), e = effortName(effort, options);
  const head = [proseText(str(ai).trim()).slice(0, 24), m].filter(Boolean).join(' ');
  return e ? `${head} · ${e.toLowerCase()}` : head;
}
/**
 * Nome da conversa na aba, como nos chats de IA: o começo da primeira mensagem, cortado numa palavra inteira (o servidor aceita até 40 letras, números, espaço, _ . -).
 * Sem nada aproveitável, "Conversa".
 */
export function chatTitle(text, max = 32) {
  const clean = String(text ?? '').split('\n').find((l) => l.trim()) ?? '';
  const words = clean.replace(/[^\p{L}\p{N} _.-]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  let out = '';
  for (const w of words) { const next = out ? `${out} ${w}` : w; if (next.length > max) break; out = next; }
  if (!out && words[0]) out = words[0].slice(0, max);
  return out.replace(/^[ _.-]+|[ _.-]+$/g, '') || 'Conversa'; // nunca começa com traço: o nome vai como valor de opção para a CLI (--name)
}

/* ---------- busca: uma requisição por vez ---------- */
/**
 * Mantém a conversa em dia: uma requisição por vez; a campainha (SSE) pede outra, e sem campainha consulta a cada 3 s; erro recua até 15 s e nunca vira laço.
 * `load(since)` busca; `onData(dados, seq, { force })` aplica; `onError(e)` avisa (null = voltou). Temporizadores injetáveis nos testes.
 */
export function createChatSync({ load, onData, onError = () => {}, setTimeoutImpl = (f, ms) => setTimeout(f, ms), clearTimeoutImpl = (t) => clearTimeout(t) }) {
  let active = false, closed = false, busy = false, dirty = false, timer = null, delay = 0, rev = null, seq = 0, older = 0;
  const disarm = () => { if (timer !== null) { clearTimeoutImpl(timer); timer = null; } };
  const arm = (ms) => { disarm(); timer = setTimeoutImpl(() => { timer = null; run(); }, ms); };
  async function run() {
    if (closed || !active) return;
    if (busy) { dirty = true; return; }
    disarm(); busy = true; dirty = false; const my = ++seq;
    try {
      const data = await load(older ? null : rev);
      if (closed) return;
      delay = 0; onError(null);
      // rev menor: resposta velha, ignorada. Duas buscas seguidas (uma por vez, logo nenhuma está atrasada) com rev menor = o servidor recomeçou a contagem: aceita, senão a conversa congelaria.
      const old = !!data && !data.unchanged && Number.isFinite(rev) && Number.isFinite(data.rev) && data.rev < rev;
      older = old ? older + 1 : 0;
      if (old && older < 2) dirty = true;
      else { onData(data, my, { force: old }); if (data && !data.unchanged && Number.isFinite(data.rev)) rev = data.rev; older = 0; }
    } catch (e) {
      if (closed) return;
      delay = Math.min(Math.max(RETRY_MIN_MS, delay * 2), RETRY_MAX_MS); onError(e);
    } finally {
      busy = false;
      if (!closed && active) arm(delay || (dirty ? GAP_MS : POLL_MS));
    }
  }
  return {
    /** Campainha do servidor. Durante o recuo espera a vez; a rev que já está na tela não gera busca. */
    bell(r) { if (closed || !active || (Number.isFinite(r) && Number.isFinite(rev) && r <= rev)) return; if (busy) dirty = true; else if (!delay) arm(GAP_MS); },
    /** Depois de uma ação do usuário: busca já (sem furar a regra de uma requisição por vez). */
    poke() { if (busy) dirty = true; else run(); },
    setActive(v) { if (closed || v === active) return; active = v; if (v) { delay = 0; run(); } else disarm(); },
    seq: () => seq,
    close() { closed = true; disarm(); },
  };
}

/** "Lendo index.html", mas "Rodando um comando · Gera o site": rótulo com mais de uma palavra precisa de separador. */
export const labelSep = (label) => (/\s/.test(String(label ?? '').trim()) ? ' · ' : ' ');
