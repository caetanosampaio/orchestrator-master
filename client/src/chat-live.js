// Contador ao vivo do modo chat: a MESMA linha que o agente desenha no terminal enquanto trabalha, lida da tela do xterm que continua montado por trás da conversa.
// Claude Code: "✻ Pensando… (12s · ↓ 1.2k tokens · thinking)"; Codex: "• Working (5s • esc to interrupt)". Só números saem daqui: nenhum texto da tela vai para a conversa.

const GROUP = /\(([^()]{1,160})\)/g; // grupos entre parênteses da linha: vale o último (o da linha de status)
const TOKENS = /([↑↓])\s*(\d{1,7}(?:[.,]\d{1,3})?\s?[kKmM]?)\s*tokens?\b/;
const TIME = /(?:^|[\s·•])((?:\d{1,3}h\s?)?(?:\d{1,2}m\s?)?\d{1,2}s)(?=\s*(?:[·•]|$))/;
const ESC = /\besc to (?:interrupt|cancel)\b/i;

/**
 * `lines` = as linhas da tela, de cima para baixo. Procura de baixo para cima (a linha de status fica logo acima do campo do agente) e devolve
 * { elapsed: '1m 3s' | null, tokens: '1.2k' | null, dir: 'down' | 'up' | null } ou null quando não há linha de status na tela (o agente não está trabalhando).
 */
export function parseLive(lines) {
  const all = Array.isArray(lines) ? lines : [];
  for (let k = all.length - 1, seen = 0; k >= 0 && seen < 30; k--, seen++) {
    const line = typeof all[k] === 'string' ? all[k].trimEnd() : '';
    const g = [...line.slice(0, 400).matchAll(GROUP)].at(-1); if (!g) continue;
    const inner = g[1], tok = TOKENS.exec(inner), time = TIME.exec(inner);
    if (!tok && !(time && ESC.test(inner))) continue; // sem tokens, só vale com o "esc to interrupt" (é a linha de status, não um texto qualquer entre parênteses)
    return { elapsed: time ? time[1].replace(/\s+/g, ' ').trim() : null, tokens: tok ? tok[2].replace(/\s+/g, '') : null, dir: tok ? (tok[1] === '↑' ? 'up' : 'down') : null };
  }
  return null;
}

/** "12s · ↓ 1.2k tokens", na ordem do terminal. Vazio sem leitura. */
export function liveText(live) {
  if (!live || typeof live !== 'object') return '';
  const parts = [];
  if (typeof live.elapsed === 'string' && live.elapsed) parts.push(live.elapsed);
  if (typeof live.tokens === 'string' && live.tokens) parts.push(`${live.dir === 'up' ? '↑' : '↓'} ${live.tokens} tokens`);
  return parts.join(' · ');
}

/** Valor que muda sozinho (a tela do terminal), para useSyncExternalStore: só avisa quando o texto mostrado muda. */
export function createLiveStore() {
  let cur = null, key = '';
  const subs = new Set();
  return {
    get: () => cur,
    set(v) { const k = liveText(v); if (k === key) return; key = k; cur = k ? v : null; for (const f of [...subs]) f(); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}
