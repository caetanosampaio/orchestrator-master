// Contador ao vivo do modo chat (client/src/chat-live.js): os números da linha de status que o agente desenha no terminal. Formato conferido no Claude Code 2.1.334.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLiveStore, liveText, parseLive } from '../../client/src/chat-live.js';

const screen = (...status) => ['● Vou ler os arquivos.', '', ...status, '', '╭──────────────╮', '│ >            │', '╰──────────────╯', '  ⏵⏵ bypass permissions on'];

test('Claude Code: tempo e tokens da linha de status, como o terminal mostra', () => {
  assert.deepEqual(parseLive(screen('✻ Cogitating… (12s · ↓ 1.2k tokens · thinking)')), { elapsed: '12s', tokens: '1.2k', dir: 'down' });
  assert.deepEqual(parseLive(screen('✢ Reading… (1m 3s · ↑ 845 tokens)')), { elapsed: '1m 3s', tokens: '845', dir: 'up' });
  assert.deepEqual(parseLive(screen('* Thinking… (esc to interrupt · 2h 1m 5s · ↓ 12.4k tokens)')), { elapsed: '2h 1m 5s', tokens: '12.4k', dir: 'down' });
  assert.deepEqual(parseLive(screen('✻ Pondering… (↓ 300 tokens)')), { elapsed: null, tokens: '300', dir: 'down' }, 'tela estreita: a CLI tira o tempo primeiro');
});

test('Codex e outras: só o tempo, desde que seja a linha de status (com "esc to interrupt")', () => {
  assert.deepEqual(parseLive(screen('• Working (5s • esc to interrupt)')), { elapsed: '5s', tokens: null, dir: null });
  assert.equal(parseLive(screen('A função (leva 5s) terminou.')), null, 'parênteses comuns no texto do agente não contam');
});

test('sem linha de status (agente parado) ou entrada estranha: null, e o texto fica vazio', () => {
  assert.equal(parseLive(screen()), null); assert.equal(parseLive(null), null); assert.equal(parseLive([5, null, {}]), null);
  assert.equal(liveText(null), ''); assert.equal(liveText({ elapsed: '12s', tokens: '1.2k', dir: 'down' }), '12s · ↓ 1.2k tokens'); assert.equal(liveText({ elapsed: null, tokens: '9', dir: 'up' }), '↑ 9 tokens');
  assert.equal(parseLive(['x'.repeat(5000) + '(12s · ↓ 3k tokens)']), null, 'linha gigante: só o começo é lido');
});

test('a loja só avisa quando o texto mostrado muda', () => {
  const s = createLiveStore(); let n = 0; const off = s.subscribe(() => n++);
  s.set({ elapsed: '1s', tokens: '10', dir: 'down' }); s.set({ elapsed: '1s', tokens: '10', dir: 'down' }); assert.equal(n, 1);
  s.set({ elapsed: '2s', tokens: '10', dir: 'down' }); assert.equal(n, 2); assert.equal(s.get().elapsed, '2s');
  s.set(null); assert.equal(s.get(), null); assert.equal(n, 3); off(); s.set({ elapsed: '3s' }); assert.equal(n, 3);
});

test('fonte: o terminal lê a tela só no modo chat, no máximo 4 vezes por segundo, e libera tudo ao fechar', () => {
  const g = fs.readFileSync(new URL('../../client/src/components/TerminalGrid.jsx', import.meta.url), 'utf8');
  assert.match(g, /term\.onWriteParsed\(\(\) => \{ if \(chatRef\.current && !liveTimer\) liveTimer = setTimeout\(readLive, 250\); \}\)/);
  assert.match(g, /clearTimeout\(liveTimer\);[^\n]*parsedSub\.dispose\(\)/); assert.match(g, /live=\{live\} \/>/);
  const pane = fs.readFileSync(new URL('../../client/src/components/chat/ChatPane.jsx', import.meta.url), 'utf8');
  assert.match(pane, /\(st\.kind === 'tool' \|\| st\.kind === 'thinking'\) && <LiveMeta live=\{live\}/, 'o contador só aparece com o agente trabalhando');
});
