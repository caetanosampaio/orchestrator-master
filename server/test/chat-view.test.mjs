// Regras da tela do modo chat (client/src/chat-view.js) e guardas por leitura do fonte dos componentes. Contrato: docs/chat-spec.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAP_MS, MAX_TEXT, POLL_MS, RETRY_MAX_MS, agentChipText, buildAnswers, canApprove, canStop, chatStatus, chatTitle, effortName, modelName, createChatSync, errorInfo, groupItems, mergeChat, messageError, newClientId, openedWithoutChat, proseText, prunePending, toolsState, toolsSummary, viewOf, visibleParts, visibleText, withPending } from '../../client/src/chat-view.js';
import { createTerminalStream } from '../../client/src/terminal-stream.js';

const ROOT = new URL('../../client/src/', import.meta.url);
const src = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8').replace(/\r\n/g, '\n');
const CHAT = fs.readdirSync(new URL('components/chat/', ROOT)).filter((f) => f.endsWith('.jsx')).map((f) => `components/chat/${f}`);
const ch = (...c) => String.fromCharCode(...c), BS = ch(92);
const esc = (c) => `${BS}u${c.toString(16).toUpperCase().padStart(4, '0')}`;
const tool = (id, label, status = 'ok', target = '') => ({ id, kind: 'tool', label, target, status });

test('texto literal: controles, bidi, largura zero e espaços disfarçados aparecem como escape marcado; o resto não muda', () => {
  for (const c of [0, 7, 8, 0x0b, 0x0d, 0x1b, 0x7f, 0x85, 0xa0, 0xad, 0x61c, 0x115f, 0x200b, 0x200d, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x202f, 0x2060, 0x2066, 0x2069, 0x2800, 0x3000, 0x3164, 0xfe0f, 0xfeff, 0xd800, 0xdfff]) {
    assert.deepEqual(visibleParts(`a${ch(c)}b`), [{ t: 'a', esc: false }, { t: esc(c), esc: true }, { t: 'b', esc: false }], c.toString(16));
  }
  assert.equal(visibleText(`rm ${ch(0x202e)}fdp.exe`), `rm ${esc(0x202e)}fdp.exe`);
  const tag = String.fromCodePoint(0xe0041); assert.deepEqual(visibleParts(tag), [{ t: esc(tag.charCodeAt(0)) + esc(tag.charCodeAt(1)), esc: true }], 'caracteres de etiqueta (invisíveis) também');
  const ok = `linha 1\n\tlinha 2 ção ${String.fromCodePoint(0x1f600)} ${String.fromCodePoint(0x20000)}`; assert.deepEqual(visibleParts(ok), [{ t: ok, esc: false }]);
  assert.deepEqual(visibleParts(`${BS}u202E`), [{ t: `${BS}u202E`, esc: false }], 'a barra digitada de verdade não vem marcada');
  for (const v of [null, undefined, 3, {}]) assert.deepEqual(visibleParts(v), []);
  assert.equal(proseText(`a${ch(0x202e)}b\r\nc`), `a${esc(0x202e)}b\nc`); assert.equal(proseText(`x${ch(0xa0)}y`), `x${ch(0xa0)}y`, 'na prosa o espaço especial fica');
});

test('os fontes do chat não têm caractere invisível solto (só escapes)', () => {
  for (const f of ['chat-view.js', 'chat-markdown.js', 'use-chat.js', 'chat.css', ...CHAT]) assert.deepEqual(visibleParts(src(f)).filter((p) => p.esc), [], f);
});

test('mensagem: prefixos de comando do terminal são recusados com frase amigável antes de enviar; tamanho e vazio também', () => {
  for (const p of ['!', '/', '#', '&']) for (const pre of ['', '  ', '\n\t', ch(0x200b), ch(0xfeff)]) { const e = messageError(`${pre}${p}x`); assert.match(e, /não pode começar com/, JSON.stringify(pre + p)); assert.ok(e.includes(`"${p}"`)); }
  for (const t of ['oi', 'a/b', 'use #1', 'x & y', '@arquivo', '? ajuda', '-x']) assert.equal(messageError(t), null, t);
  assert.ok(messageError('   ')); assert.ok(messageError(undefined)); assert.equal(messageError('a'.repeat(MAX_TEXT)), null); assert.match(messageError('a'.repeat(MAX_TEXT + 1)), /longa demais/);
});

test('clientId: 32 caracteres no formato aceito pelo servidor, sem hífen, e diferente a cada vez; sem randomUUID usa getRandomValues', () => {
  const a = newClientId(), b = newClientId(); assert.match(a, /^[A-Za-z0-9_-]{8,40}$/); assert.equal(a.length, 32); assert.ok(!a.includes('-')); assert.notEqual(a, b);
  assert.equal(newClientId({ getRandomValues: (u) => u.fill(171) }), 'ab'.repeat(16));
});

test('mescla por id: item igual mantém a identidade, item mudado troca, resposta velha e "unchanged" são ignoradas, repetido não duplica', () => {
  const a = mergeChat(null, { rev: 5, items: [{ id: '1', kind: 'text', text: 'a' }, { id: '2', kind: 'text', text: 'b' }], requests: [{ id: 'r', status: 'open' }] });
  const b = mergeChat(a, { rev: 6, items: [{ id: '1', kind: 'text', text: 'a' }, { id: '2', kind: 'text', text: 'B' }, { id: '2', kind: 'text', text: 'x' }], requests: [{ id: 'r', status: 'open' }] });
  assert.equal(b.items[0], a.items[0]); assert.notEqual(b.items[1], a.items[1]); assert.equal(b.items.length, 2); assert.equal(b.requests[0], a.requests[0]);
  assert.equal(mergeChat(b, { rev: 4, items: [] }), b, 'velha'); assert.equal(mergeChat(b, { rev: 6, unchanged: true }), b); assert.equal(mergeChat(b, null), b);
  assert.deepEqual(mergeChat(b, { rev: 1, items: [], requests: [] }, { force: true }).items, []); assert.deepEqual(mergeChat(null, { rev: 1 }).items, []);
});

test('itens pendentes: aparecem no fim até o servidor mostrá-los; somem se uma busca posterior não os trouxe; o que falhou fica', () => {
  const p = [{ clientId: 'c1', text: 'a', status: 'sending' }, { clientId: 'c2', text: 'b', status: 'queued', itemId: 'i2', after: 3 }, { clientId: 'c3', text: 'c', status: 'failed', error: 'x' }];
  assert.deepEqual(withPending([{ id: 'i1' }], p).map((i) => i.id), ['i1', 'local-c1', 'local-c2', 'local-c3']);
  assert.deepEqual(withPending([{ id: 'i2' }], p).map((i) => i.id), ['i2', 'local-c1', 'local-c3'], 'já chegou: não duplica');
  assert.deepEqual(prunePending(p, [{ id: 'i2' }], 1).map((x) => x.clientId), ['c1', 'c3']);
  assert.deepEqual(prunePending(p, [], 3).map((x) => x.clientId), ['c1', 'c2', 'c3'], 'busca que começou antes do envio não prova nada');
  assert.deepEqual(prunePending(p, [], 4).map((x) => x.clientId), ['c1', 'c3'], 'cancelada: some');
});

test('ferramentas: seguidas viram um grupo com id estável, e o resumo é em linguagem comum', () => {
  const g = groupItems([{ id: 'u', kind: 'user' }, tool('a', 'Leu'), tool('b', 'Leu'), { id: 't', kind: 'text' }, tool('c', 'Editou'), null]);
  assert.deepEqual(g.map((x) => [x.kind, x.id]), [['item', 'u'], ['tools', 'a'], ['item', 't'], ['tools', 'c']]); assert.equal(g[1].tools.length, 2);
  assert.equal(toolsSummary([tool(1, 'Leu'), tool(2, 'Leu'), tool(3, 'Leu'), tool(4, 'Editou')]), 'Leu 3 arquivos, editou 1');
  assert.equal(toolsSummary([tool(1, 'Rodou um comando')]), 'Rodou 1 comando'); assert.equal(toolsSummary([tool(1, 'Usou uma integração'), tool(2, 'Organizou as tarefas')]), 'Fez 2 ações');
  assert.equal(toolsSummary([tool(1, 'Leu'), tool(2, 'Rodou um comando', 'error'), tool(3, 'Editou', 'denied'), tool(4, 'Passou uma tarefa')]), 'Leu 1 arquivo, rodou 1 comando, fez mais 1 ação, 1 com erro, 1 não permitida');
  assert.equal(toolsSummary([tool(1, 'Editou', 'denied')]), '1 não permitida', 'o que não foi permitido não conta como feito'); assert.equal(toolsSummary([]), ''); assert.equal(toolsSummary(null), '');
  assert.equal(toolsState([tool(1, 'x', 'error'), tool(2, 'x', 'running')]), 'working'); assert.equal(toolsState([tool(1, 'x', 'error')]), 'failed'); assert.equal(toolsState([tool(1, 'x', 'denied')]), 'exited'); assert.equal(toolsState([tool(1, 'x')]), 'done');
});

test('estados da conversa: abrindo, vazio, pensando, ferramenta, pedido, erro, encerrada, sem chat, ilegível, desconhecido', () => {
  const k = (c, s) => chatStatus(c, s).kind, base = { chat: 'full', items: [], requests: [] };
  assert.equal(k(null, { chat: 'full', status: 'running' }), 'opening'); assert.equal(k({ ...base, state: 'starting' }), 'opening');
  assert.equal(k({ ...base, state: 'ready' }), 'empty'); assert.equal(k({ ...base, state: 'ready', items: [{}] }), 'idle');
  assert.equal(k({ ...base, state: 'working' }), 'thinking'); assert.equal(chatStatus({ ...base, state: 'working', activity: { label: 'Lendo', target: 'index.html' } }).text, 'Lendo index.html'); assert.equal(chatStatus({ ...base, state: 'working', activity: { label: 'Rodando um comando', target: 'Gera o site' } }).text, 'Rodando um comando · Gera o site');
  assert.equal(k({ ...base, state: 'working', requests: [{ status: 'open' }] }), 'needs_you', 'pedido aberto vence'); assert.equal(k({ ...base, state: 'needs_you' }), 'needs_you');
  assert.equal(k({ ...base, state: 'error' }), 'error'); assert.equal(k({ ...base, state: 'ended' }), 'ended'); assert.equal(k({ ...base, state: 'ready' }, { status: 'exited' }), 'ended');
  assert.equal(k({ chat: 'none' }), 'none'); assert.equal(k(null, { chat: 'none' }), 'none'); assert.equal(k({ ...base, health: 'unreadable', state: 'working' }), 'unreadable');
  assert.equal(k({ ...base, state: 'unknown' }), 'unknown'); assert.equal(k({ ...base, state: 'coisa nova' }), 'unknown');
  for (const c of ['limit', 'login', 'billing', 'model', 'server', 'unknown']) assert.ok(errorInfo(c).title && errorInfo(c).hint, c);
  for (const c of ['__proto__', 'constructor', null, 9]) assert.equal(errorInfo(c), errorInfo('unknown'));
});

test('parar: só com trabalho em curso e sem pedido aberto', () => {
  assert.equal(canStop({ state: 'working', requests: [] }), true); assert.equal(canStop({ state: 'working', requests: [{ status: 'open' }] }), false);
  assert.equal(canStop({ state: 'working', requests: [{ status: 'sent' }] }), true); for (const s of ['ready', 'ended', 'needs_you', 'starting']) assert.equal(canStop({ state: s }), false); assert.equal(canStop(null), false);
});

test('aprovar: nunca com tipo desconhecido, texto cortado, canAllow diferente de true ou pedido já respondido', () => {
  const r = { kind: 'permission', status: 'open', canAllow: true, subjectTruncated: false };
  assert.equal(canApprove(r), true); assert.equal(canApprove({ ...r, kind: 'plan' }), true);
  for (const x of [{ ...r, canAllow: false }, { ...r, canAllow: undefined }, { ...r, canAllow: 'true' }, { ...r, subjectTruncated: true }, { ...r, kind: 'unknown' }, { ...r, kind: 'nova' }, { ...r, status: 'sent' }, null]) assert.equal(canApprove(x), false, JSON.stringify(x));
});

test('respostas das perguntas: índices por pergunta, "outra" substitui na escolha única e soma na múltipla, incompleta não envia', () => {
  const qs = [{ multiSelect: false, options: [{}, {}] }, { multiSelect: true, options: [{}, {}, {}] }];
  assert.deepEqual(buildAnswers(qs, { 0: { picked: [1] }, 1: { picked: [2, 0, 2] } }), [{ options: [1] }, { options: [0, 2] }]);
  assert.deepEqual(buildAnswers(qs, { 0: { picked: [], otherOn: true, other: ' eu ' }, 1: { picked: [1], otherOn: true, other: 'x' } }), [{ options: [], other: 'eu' }, { options: [1], other: 'x' }]);
  for (const d of [{}, { 0: { picked: [0] } }, { 0: { picked: [9] }, 1: { picked: [0] } }, { 0: { picked: [0] }, 1: { picked: [], otherOn: true, other: '  ' } }]) assert.equal(buildAnswers(qs, d), null);
  assert.equal(buildAnswers([], {}), null); assert.equal(buildAnswers(undefined, undefined), null);
});

test('visão: ausente ou estranha = terminal; o aviso de IA sem chat só vale no modo chat', () => {
  assert.equal(viewOf({ view: 'chat' }), 'chat'); for (const w of [null, {}, { view: 'x' }, { view: 'terminal' }]) assert.equal(viewOf(w), 'terminal');
  assert.equal(openedWithoutChat('chat', { chat: 'none' }), true); assert.equal(openedWithoutChat('terminal', { chat: 'none' }), false); assert.equal(openedWithoutChat('chat', { chat: 'full' }), false); assert.equal(openedWithoutChat('chat', {}), false);
});

/** Relógio de mentira + servidor de mentira para o createChatSync. */
function rig() {
  const timers = []; let n = 0; const calls = []; const applied = []; const errors = [];
  const sync = createChatSync({
    load: (since) => new Promise((ok, ko) => calls.push({ since, ok, ko })), onData: (d, seq, o) => applied.push([d, seq, o]), onError: (e) => errors.push(e),
    setTimeoutImpl: (f, ms) => { const t = { id: ++n, f, ms }; timers.push(t); return t.id; }, clearTimeoutImpl: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
  });
  const tick = () => new Promise((r) => setImmediate(r));
  return { sync, timers, calls, applied, errors, tick, fire: () => timers.shift().f() };
}
test('busca: uma requisição por vez; campainha no meio vira UMA busca depois; sem campainha, consulta de reserva', async () => {
  const r = rig(); r.sync.setActive(true); assert.equal(r.calls.length, 1); assert.equal(r.calls[0].since, null);
  r.sync.bell(9); r.sync.poke(); r.sync.bell(10); assert.equal(r.calls.length, 1, 'não abre a segunda');
  r.calls[0].ok({ rev: 1 }); await r.tick(); assert.equal(r.timers.length, 1); assert.equal(r.timers[0].ms, GAP_MS);
  r.fire(); assert.equal(r.calls.length, 2); assert.equal(r.calls[1].since, 1); r.calls[1].ok({ rev: 10 }); await r.tick(); assert.equal(r.timers[0].ms, POLL_MS);
  r.sync.bell(10); assert.equal(r.timers[0].ms, POLL_MS, 'campainha da rev que já está na tela não busca'); r.sync.bell(11); assert.equal(r.timers.length, 1); assert.equal(r.timers[0].ms, GAP_MS);
});
test('busca: erro recua até o teto, a campainha não fura o recuo e não há laço; sucesso zera', async () => {
  const r = rig(); r.sync.setActive(true); const waits = [];
  for (let i = 0; i < 7; i++) { r.calls.at(-1).ko(new Error('x')); await r.tick(); assert.equal(r.timers.length, 1); r.sync.bell(99); assert.equal(r.timers.length, 1); waits.push(r.timers[0].ms); r.fire(); }
  assert.deepEqual(waits, [1000, 2000, 4000, 8000, RETRY_MAX_MS, RETRY_MAX_MS, RETRY_MAX_MS]); assert.ok(r.errors.every((e) => e instanceof Error));
  r.calls.at(-1).ok({ rev: 1 }); await r.tick(); assert.equal(r.errors.at(-1), null); assert.equal(r.timers[0].ms, POLL_MS);
});
test('busca: resposta velha não sobrescreve; duas seguidas com rev menor (contagem recomeçou no servidor) são aceitas', async () => {
  const r = rig(); r.sync.setActive(true); r.calls[0].ok({ rev: 50 }); await r.tick(); r.fire(); r.calls[1].ok({ rev: 3 }); await r.tick();
  assert.equal(r.applied.length, 1, 'ignorada'); r.fire(); assert.equal(r.calls[2].since, null, 'confere de novo por inteiro'); r.calls[2].ok({ rev: 3 }); await r.tick();
  assert.equal(r.applied.length, 2); assert.deepEqual(r.applied[1][2], { force: true });
});
test('busca: fora da vista não consulta, e fechada nada aplica nem agenda (desmontagem no meio da requisição)', async () => {
  const r = rig(); r.sync.bell(1); r.sync.poke(); assert.equal(r.calls.length, 0);
  r.sync.setActive(true); r.calls[0].ok({ rev: 1 }); await r.tick(); r.sync.setActive(false); assert.equal(r.timers.length, 0); r.sync.poke(); assert.equal(r.calls.length, 1);
  r.sync.setActive(true); assert.equal(r.calls.length, 2); r.sync.close(); r.calls[1].ok({ rev: 2 }); await r.tick(); assert.equal(r.applied.length, 1); assert.equal(r.timers.length, 0); r.sync.poke(); r.sync.bell(3); assert.equal(r.calls.length, 2);
});

test('SSE: o evento `chat` chega só a quem assina aquele terminal, pela mesma conexão', () => {
  const made = []; class ES { constructor() { this.h = {}; made.push(this); } addEventListener(n, f) { this.h[n] = f; } close() {} }
  const s = createTerminalStream({ EventSourceImpl: ES }), got = [];
  s.subscribe('a', { onChat: (rev) => got.push(['a', rev]) }); s.subscribe('b', { onChat: (rev) => got.push(['b', rev]) }); s.subscribe('a', { onData: () => {} });
  made[0].h.chat({ data: '{"id":"a","rev":7}' }); made[0].h.chat({ data: '{"id":"b"}' }); made[0].h.chat({ data: 'lixo' });
  assert.deepEqual(got, [['a', 7], ['b', null]]); assert.equal(made.length, 1); s.close();
});

test('fonte: nada de HTML cru, e todo texto de fora passa pelos filtros de exibição', () => {
  for (const f of [...CHAT, 'use-chat.js', 'chat-view.js', 'chat-markdown.js']) assert.doesNotMatch(src(f), /dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML|document\.write|\beval\(/, f);
  const card = src('components/chat/RequestCard.jsx'); assert.match(card, /<Literal as="pre" text=\{r\.subject\}/, 'o comando do pedido é literal'); assert.doesNotMatch(card, /r\.subject\.(slice|substring)/);
  assert.doesNotMatch(src('chat.css').match(/\.ch-subject \{[^}]*\}/g).join(''), /max-height|overflow: hidden|text-overflow/, 'o que se autoriza aparece inteiro');
  assert.match(src('chat.css'), /\.ch-lit \{ direction: ltr; unicode-bidi: bidi-override; \}/);
});

test('fonte: Enter nunca aprova, o cartão não rouba o foco e o desconhecido não tem botão de aprovar', () => {
  const card = src('components/chat/RequestCard.jsx');
  assert.match(card, /const noEnter = \(e\) => \{ if \(e\.key === 'Enter'\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); \} \};/);
  assert.match(card, /function Decide\([^)]*\) \{\n  return <button type="button" className=\{`btn \$\{kind\}`\} aria-disabled=\{!armed \|\| undefined\} onKeyDown=\{noEnter\}/);
  assert.doesNotMatch(card, /<form|type="submit"|autoFocus|onKeyPress/); assert.match(card, /onKeyDown=\{noEnter\} onChange=\{\(e\) => set\(i, \{ other/);
  for (const m of card.matchAll(/<button type="button" className="btn.*?}>/g)) assert.match(m[0], /onClick=\{(onTerminal|\(\) => setWhy\(false\))\}/, 'botão comum nunca decide: só o Decide'); // os que decidem passam pelo noEnter
  for (const d of ['allow', 'allow_session']) assert.ok(card.split('\n').filter((l) => l.includes(`send({ decision: '${d}' })`)).every((l) => l.includes('<Decide ')) && card.includes(`onClick={() => send({ decision: '${d}' })}`), d);
  assert.match(card, /\{ok && !why && <Decide kind="primary"/, 'Permitir só com canApprove'); assert.match(card, /const ok = canApprove\(r\)/); assert.match(card, /r\.canAllowSession === true && r\.sessionText/);
  assert.match(card, /kind === 'unknown' && <><p>[^<]*<\/p><div className="ch-acts"><button type="button" className="btn" onClick=\{onTerminal\}>Ver no terminal<\/button><\/div><\/>/);
  const pane = src('components/chat/ChatPane.jsx'); assert.doesNotMatch(pane, /autoFocus/); assert.match(pane, /role="log" aria-live="off"/); assert.match(pane, /role="status" aria-live="polite">\{say\}/);
  const comp = src('components/chat/Composer.jsx'); assert.match(comp, /e\.key !== 'Enter' \|\| e\.shiftKey \|\| e\.nativeEvent\.isComposing/); assert.match(comp, /messageError\(value\)/);
  assert.doesNotMatch(comp, /onAnswer|decision/, 'o campo de mensagem não conhece pedidos');
});

test('fonte: o chat nunca digita no terminal, e o TerminalPane fica montado nas duas visões', () => {
  for (const f of [...CHAT, 'use-chat.js']) assert.doesNotMatch(src(f), /\/input|\/resize/, f);
  const g = src('components/TerminalGrid.jsx');
  assert.equal((g.match(/<TerminalPane /g) ?? []).length, 1, 'um só ponto monta o terminal, sem desvio por visão'); assert.equal((g.match(/<ChatPane /g) ?? []).length, 1);
  assert.match(g, /<div className=\{`oc-pbody\$\{asChat \? ' is-chat' : ''\}`\} ref=\{hostRef\}>\{asChat && <ChatPane /, 'a conversa entra DENTRO do corpo, sem trocar o elemento do xterm');
  assert.match(g, /\}, \[id, stream\]\); \/\/ eslint-disable-line/, 'alternar a visão não recria o terminal');
  const css = src('chat.css'); assert.match(css, /\.oc-pbody\.is-chat > \.xterm \{ visibility: hidden; \}/); assert.doesNotMatch(css, /\.xterm[^}]*display: none|oc-pbody[^}]*display: none/);
  assert.match(g, /const asChat = !!onView && session\.view === 'chat';/); assert.doesNotMatch(src('components/FlowTerminals.jsx'), /onView/, 'terminais de missão não mudam');
  assert.match(g, /fitRef\.current\?\.fit\(\);[^\n]*\n[^\n]*\n  \}, \[asChat\]\);/, 'ao voltar ao terminal, reajusta'); assert.match(g, /if \(asChat\) \{ setDropped\(/, 'arquivo solto no chat vai para o campo, não para o terminal');
  assert.match(g, /session\.chat === 'full' && <button/, 'uma sessão com chat troca de visão sem reiniciar, em qualquer modo');
});

test('nome da conversa: o começo da primeira mensagem, em palavras inteiras, só com o que o servidor aceita', () => {
  assert.equal(chatTitle('Crie uma página de contato com formulário e ligue o envio à API'), 'Crie uma página de contato com');
  assert.equal(chatTitle('  \n\nCorrija o bug!\nlinha 2'), 'Corrija o bug');
  assert.equal(chatTitle('rm -rf /; echo "$(whoami)"'), 'rm -rf echo whoami');
  assert.equal(chatTitle('a'.repeat(80)), 'a'.repeat(32), 'palavra maior que o limite é cortada');
  for (const t of ['', '   ', '!!! ??? ', null, undefined, '---', '- . _']) assert.equal(chatTitle(t), 'Conversa');
  for (const t of ['--version', '--dangerously-skip-permissions agora', '-x', '.config', '_ -- oi']) assert.match(chatTitle(t), /^[\p{L}\p{N}]/u, `${t}: o nome vai como valor de --name e nunca pode parecer opção`);
  assert.equal(chatTitle('--version'), 'version');
  for (const t of ['Crie uma página de contato com formulário', 'x'.repeat(200), 'olá — mundo ✓']) assert.match(chatTitle(t), /^[\p{L}\p{N} _.-]{1,40}$/u);
});

test('modelo e esforço com nome de gente: identificador da CLI vira "Opus 5.5"; vazio é padrão', () => {
  assert.equal(modelName('claude-opus-5-5'), 'Opus 5.5'); assert.equal(modelName('claude-fable-5-2'), 'Fable 5.2'); assert.equal(modelName('claude-sonnet-4-20250514'), 'Sonnet 4');
  assert.equal(modelName('claude-haiku-4-5-20251001'), 'Haiku 4.5'); assert.equal(modelName('claude-3-5-haiku-20241022'), 'Haiku 3.5'); assert.equal(modelName('opus'), 'Opus');
  assert.equal(modelName('sonnet', { models: [{ id: 'sonnet', label: 'Sonnet' }] }), 'Sonnet'); assert.equal(modelName('gpt-5.1-codex'), 'gpt-5.1-codex', 'desconhecido: o próprio texto');
  assert.equal(modelName(`x${String.fromCharCode(0x202e)}y`), `x${esc(0x202e)}y`, 'nada invisível passa'); assert.equal(modelName('m'.repeat(80)).length, 32);
  for (const v of ['', '  ', null, undefined, 5]) { assert.equal(modelName(v), ''); assert.equal(effortName(v), ''); }
  assert.equal(agentChipText('Claude', 'claude-opus-5-5', 'high'), 'Claude Opus 5.5 · alto'); assert.equal(agentChipText('Claude', null, null), 'Claude');
  assert.equal(agentChipText('Codex', 'gpt-5.5', 'xhigh', { models: [{ id: 'gpt-5.5', label: 'GPT-5.5' }] }), 'Codex GPT-5.5 · muito alto'); assert.equal(agentChipText('Claude', '', 'low'), 'Claude · baixo');
  assert.equal(agentChipText(`C${String.fromCharCode(0x202e)}`, '', ''), `C${esc(0x202e)}`, 'nada invisível passa');
  assert.equal(effortName('high'), 'Alto'); assert.equal(effortName('xhigh'), 'Muito alto'); assert.equal(effortName('low', { efforts: [{ id: 'low', label: 'Leve' }] }), 'Leve');
});

test('fonte: modelo e esforço escolhidos no começo do chat vão na criação da sessão, só da lista do servidor', () => {
  const g = src('components/TerminalGrid.jsx'), start = src('components/chat/ChatStart.jsx');
  assert.match(g, /\.\.\.\(model \? \{ models: \[model\] \} : \{\}\), \.\.\.\(effort \? \{ efforts: \[effort\] \} : \{\}\), title: chatTitle\(text\), titleAuto: true, view: 'chat'/);
  assert.match(g, /options=\{chatAi \? slotOptions\(sq\.options, chatAi\.id\) : null\}/);
  assert.match(start, /model: opts\?\.models\?\.some\(\(m\) => m\.id === pick\.model\) \? pick\.model : ''/, 'escolha fora da lista atual vira padrão');
  assert.match(start, /onStart\(t, ai\?\.id, \{ \.\.\.chosen, /);
  // um botão só (ModelSwitch em modo "pick"): "Padrão" no modelo e no esforço = a CLI decide
  assert.match(start, /<ModelSwitch mode="pick" provider=\{who\.id\} providerLabel=\{who\.label\} model=\{chosen\.model\} effort=\{chosen\.effort\} options=\{opts\} onSwitch=\{setPick\} \/>/);
  const sw = src('components/chat/ModelSwitch.jsx'); assert.match(sw, /\{mode === 'pick' && item\('model', '', 'Padrão', !model\)\}/); assert.match(sw, /\{item\('effort', '', 'Padrão', !curEffort\)\}/);
  assert.doesNotMatch(start, /<select|ch-pick/, 'sem os seletores antigos: eles poluíam o campo');
});

test('fonte: a conversa ocupa a área como um chat de IA, e o campo fica embaixo', () => {
  const g = src('components/TerminalGrid.jsx'), start = src('components/chat/ChatStart.jsx'), comp = src('components/chat/Composer.jsx');
  assert.match(g, /\{!\(asChat && bare\) && <header className="oc-ph fx-ph"/, 'sem cabeçalho de terminal só na conversa sozinha ou em destaque');
  assert.match(g, /bare=\{mine\.length === 1 \|\| maxId === s\.id\}/);
  assert.match(g, /title: chatTitle\(text\), titleAuto: true, view: 'chat'/); assert.match(g, /spotlight\(opened\);/, 'a conversa nova abre em destaque');
  assert.match(start, /<div className="ch-hero">[\s\S]*<div className="ch-dock">[\s\S]*<Composer /, 'o campo vem depois da saudação, preso embaixo');
  const idea = start.slice(start.indexOf('const idea'), start.indexOf('const who'));
  assert.match(idea, /^const idea = \(t\) => \{ const cur = getDraft\(key\)\.trim\(\); t = cur \? `\$\{cur\} \$\{t\}` : t; write\(t\);/, 'acrescenta ao rascunho, sem apagar o que já foi escrito');
  assert.doesNotMatch(idea, /onStart|send\(/, 'sugestão só preenche o campo');
  assert.match(comp, /aria-label=\{onStop \? 'Pôr na fila'/, 'botão só com ícone tem nome');
  // o acesso total fica visível em qualquer largura: é o próprio botão de permissões, ao lado da IA; o painel estreito só tira a dica de teclado
  const css = src('chat.css'); assert.doesNotMatch(css, /\.ch-perm[^{]*\{[^}]*display: none|\.ch-chip[^{]*\{[^}]*display: none/); assert.match(css, /\.ch-kbd \{ display: none; \}/);
  assert.match(start, /<PermissionMenu value=\{permNow\} modes=\{modes\} locked=\{autonomous\}/); assert.match(start, /const permNow = autonomous \? 'bypass' :/, 'autônomo ligado = acesso total, travado');
  assert.doesNotMatch(start, /Permissões e opções|>Mudar</, 'um botão só para as permissões');
});

test('fonte: o começo do chat abre a sessão em chat e o workspace decide a visão', () => {
  const g = src('components/TerminalGrid.jsx'); assert.match(g, /view: 'chat', onSession/); assert.match(g, /wsView === 'chat' && galleryFor !== ws.id/); // a escolha central: workspace-menu.test.mjs
});

test('chat.css: só tokens (nenhuma cor fixa), sem degradê nem brilho, movimento reduzido respeitado e carregado antes dos temas', () => {
  const css = src('chat.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i); assert.doesNotMatch(css, /\b(rgba|hsla?|oklch|lab|lch|hwb)\(/i); for (const m of css.matchAll(/rgb\(([^)]*\)?[^)]*)\)/g)) assert.match(m[1], /^var\(--tint\) \/ \.\d+/, m[0]);
  assert.doesNotMatch(css, /:\s*[^;{}]*\b(white|black|red|green|blue|gray|grey|orange|yellow|purple|gold)\b/i); assert.doesNotMatch(css, /gradient|text-shadow|filter:|blur\(/);
  for (const m of css.matchAll(/(?:^|[\s;{])(?:color|background|border-color|accent-color|text-decoration-color):\s*([^;}]+)/g)) assert.match(m[1].trim(), /var\(--|^none$|^transparent$|^currentColor$|^inherit$/, m[0]);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/); assert.match(css, /html\[data-motion="reduced"\]/); assert.doesNotMatch(css, /@keyframes|animation: (?!none)/);
  const main = src('main.jsx').split('\n').filter((l) => l.startsWith("import './")); const i = main.findIndex((l) => l.includes("'./chat.css'")); assert.ok(i > 0 && main[i + 1].includes("'./themes.css'"));
  const tokens = [src('tokens.css'), src('themes.css'), src('forge.css')].join('\n'); // os tokens moram em tokens.css desde o redesign for (const m of new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((x) => x[1]))) assert.ok(tokens.includes(`${m}:`), `${m} não existe`);
  for (const f of CHAT) assert.doesNotMatch(src(f), /#[0-9a-f]{6}\b|rgba?\(|style=\{\{[^}]*color/i, f);
});

test('a tela não mostra o que é só do terminal: no chat o cabeçalho não leva pid, branch, caminho nem tokens', () => {
  const g = src('components/TerminalGrid.jsx');
  assert.match(g, /title=\{asChat \? session\.title : /); assert.match(g, /\{hasUse && !asChat && /); assert.match(g, /\{session\.worktreeId && !asChat && /);
  for (const f of CHAT) assert.doesNotMatch(src(f), /\.pid\b|\.branch\b|\.cwd\b|permissionMode/, f);
  // o modelo e o esforço aparecem (pedido do usuário em 01/12), mas sempre pelo nome legível, nunca o identificador cru da CLI
  const pane = src('components/chat/ChatPane.jsx'), sw = src('components/chat/ModelSwitch.jsx');
  assert.match(pane, /<ModelSwitch model=\{chat\?\.model\} effort=\{session\.effort\} options=\{options\}/); assert.match(sw, /agentChipText\(ai, model, effort, options\)/);
  assert.match(sw, /item\('model', m\.id, modelName\(m\.id, options\)/); assert.match(sw, /item\('effort', x\.id, effortName\(x\.id, options\)/);
  // trocar no meio da conversa: só com o agente livre (o servidor confere de novo) e valores só da lista do servidor
  assert.match(pane, /canSwitch=\{st\.kind === 'idle' \|\| st\.kind === 'error'\}/); assert.match(sw, /const off = mode === 'switch' && \(!canSwitch \|\| switching\);/);
  assert.match(sw, /const pick = \(k, v, checked\) => \{ if \(off\) return; close\(\); if \(checked \|\| \(mode === 'switch' && k === 'model' && !v\)\) return;/, 'desligado não troca; o mesmo não reinicia o agente; sem modelo "padrão" no meio da conversa');
  assert.match(sw, /aria-disabled=\{off \|\| undefined\}/);
  // um botão só, sem as pílulas antigas ao lado
  assert.doesNotMatch(pane, /ch-who|ch-pick|<ProviderLogo/); assert.doesNotMatch(sw, /<select/);
  assert.match(src('use-chat.js'), /model: \(choice\) => once\('model', async \(\) => \{\s+try \{ await api\.post\(`\$\{base\(id\)\}\/chat\/model`, choice\); \}/);
  assert.match(src('use-chat.js'), /e\?\.code !== 'project_config_unreviewed' \|\| !window\.confirm\(/, 'configuração do projeto: só com a confirmação da pessoa');
  assert.doesNotMatch(sw, /Trocar para o padrão/, 'modelo "padrão" no meio da conversa não teria efeito garantido (a CLI herda o da sessão)');
  assert.match(pane, /const e = await actions\.model\(c\); if \(e\) \{ if \(carry && !\/voltou com \(o modelo\|a permissão\) anterior\/\.test\(e\)\) setDraft\(carry, ''\); setFail\(e\); notify\?\.\(e, 'error'\); \}/, 'erro também no aviso geral: o painel pode sumir');
  for (const f of CHAT.filter((x) => !x.endsWith('ChatPane.jsx'))) for (const m of src(f).matchAll(/\{[^{}]*\b(?:chat\??\.model|session\.effort)\b[^{}]*\}/g)) assert.match(m[0], /modelName\(|effortName\(/, `${f}: ${m[0]}`);
});

test('permissões: um botão só ao lado da IA, que mostra o modo e troca; acesso total com confirmação marcada; autônomo travado com link para Orquestração', () => {
  const p = src('components/chat/ChatPane.jsx'), m = src('components/chat/PermissionMenu.jsx');
  assert.match(p, /<PermissionMenu value=\{perm\} modes=\{modes\} locked=\{autonomous\} blocked=\{permBlocked\}/); assert.doesNotMatch(p, /ch-full|Mudar em Orquestração/);
  assert.match(p, /const perm = full \? 'bypass' :/, 'o acesso total aparece como o modo atual');
  assert.match(m, /if \(id === 'bypass'\) \{ reset\(\); setConfirm\(true\); \}/, 'acesso total nunca liga num clique só');
  assert.match(m, /disabled=\{!ack \|\| working\} onClick=\{\(\) => run\('bypass', \{ acknowledgeBypass: true \}\)\}/);
  assert.match(m, /href="#\/settings\/orquestracao"/); assert.match(m, /disabled=\{\(off && !on\) \|\| no\}/);
});

test('permissão escolhida no chat vale só para a conversa: nem a conversa aberta nem o começo gravam o padrão do workspace', () => {
  const pane = fs.readFileSync(new URL('../../client/src/components/chat/ChatPane.jsx', import.meta.url), 'utf8');
  const start = fs.readFileSync(new URL('../../client/src/components/chat/ChatStart.jsx', import.meta.url), 'utf8');
  const grid = fs.readFileSync(new URL('../../client/src/components/TerminalGrid.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(pane, /\/settings`/);
  assert.doesNotMatch(grid, /setWsPermission/);
  assert.doesNotMatch(start, /onPermission/);
  assert.match(start, /permission: permPick/);
  assert.match(grid, /view: 'chat', \.\.\.\(permission \? \{ permission \} : \{\}\)/);
});
