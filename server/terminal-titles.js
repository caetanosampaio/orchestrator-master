// Nome dos terminais (panes): enquanto não há assunto, um nome PROVISÓRIO único ("Livre 1", "Livre 2"...); depois, o ASSUNTO da conversa.
// Nada aqui chama IA: o assunto sai do que já existe de graça, em ordem de confiança:
//   1. `input`: a 1ª mensagem/tarefa digitada no terminal (vale para qualquer IA, inclusive as sem transcript);
//   2. `osc`:   o título que a própria CLI põe no terminal (OSC 0/2), só para provedores que declaram `capabilities.oscTitle`;
//   3. `ai`:    o `ai-title` que o Claude Code grava no transcript (quando ele o gera: com `--name` ele não gera);
//   e `given`: título dado por alguém (na criação ou com /rename dentro do Claude Code). Esse nunca é sobrescrito.
// Todo texto passa por `cleanSubject`: segredos redigidos, controle/ANSI fora, só letras, números, espaço e _ . - (o nome vai para a linha de comando no `--name`).
import { redact } from './conversations.js';

export const MAX_TITLE = 40;
/** Origem do nome e a força dela: um assunto só troca o atual se vier de uma fonte MAIS forte (o `ai` pode se atualizar). `given` nunca é trocado. */
export const TITLE_RANK = Object.freeze({ auto: 0, input: 1, osc: 2, ai: 3, given: 99 });
export const TITLE_SOURCES = Object.freeze(Object.keys(TITLE_RANK));

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Mesmo filtro de sempre dos títulos (linha de comando segura), cortado em palavra inteira. */
export function cleanTitle(t, max = MAX_TITLE) {
  const s = String(t ?? '').replace(/[^\p{L}\p{N} _.-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s.replace(/[\s_.-]+$/, '');
  const cut = s.slice(0, max + 1), sp = cut.lastIndexOf(' ');
  return (sp >= Math.floor(max / 2) ? cut.slice(0, sp) : s.slice(0, max)).replace(/[\s_.-]+$/, '');
}

/** Texto livre (mensagem, título da CLI, ai-title) -> nome curto e seguro, ou '' se não sobrar nada útil. */
export function cleanSubject(raw, max = MAX_TITLE) {
  let t = String(raw ?? '');
  if (t.length > 4000) t = t.slice(0, 4000);
  t = redact(t) // antes de cortar: o segredo inteiro casa com o padrão
    .replace(/\[segredo omitido\]/g, ' ')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ') // endereço não é assunto (e pode levar token na query)
    .replace(/(?:[A-Za-z]:)?[\\/][^\s]*[\\/][^\s]*/g, ' '); // caminhos de arquivo
  const c = cleanTitle(t, max);
  if (!/\p{L}/u.test(c)) return '';
  return c.charAt(0).toLocaleUpperCase('pt-BR') + c.slice(1);
}

/** Primeira frase útil de uma mensagem digitada/tarefa, ou '' (comando /, "oi", só símbolos...). */
export function subjectFromMessage(text, max = MAX_TITLE) {
  let t = String(text ?? '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^\[Tarefa task_[A-Za-z0-9]+[^\]]{0,80}\]\s*/i, '') // envelope das tarefas do Maestro
    .replace(/^Relat[oó]rio (?:autom[aá]tico )?de \S+.{0,40}?[:\]]\s*/i, '')
    .replace(/\s*\(Ao terminar, chame a ferramenta report_done[\s\S]*$/i, '');
  if (!t || t.startsWith('/') || t.startsWith('!')) return '';
  const first = t.split(/(?<=[.!?;:])\s+|\n/)[0] ?? t;
  const s = cleanSubject(first.length >= 8 ? first : t, max);
  return s.length >= 6 && /\p{L}{2,}/u.test(s) && s.split(' ').length >= 2 ? s : '';
}

/** Título que a CLI pôs no terminal -> assunto, ou '' quando é genérico (nome da IA, nome provisório, estado, o próprio nome que o FORGE deu). */
export function subjectFromOsc(raw, { ignore = [], roleLabels = [] } = {}) {
  const s = cleanSubject(String(raw ?? '').replace(/^[^\p{L}\p{N}]+/u, ''));
  if (!s || s.split(' ').length < 2) return '';
  const low = s.toLowerCase();
  if (ignore.some((x) => typeof x === 'string' && x && cleanTitle(x).toLowerCase() === low)) return '';
  if (roleLabels.some((l) => new RegExp(`^${esc(String(l).toLowerCase())}(?: s?\\d+(?:\\.\\d+)?)?$`).test(low))) return '';
  if (/^(?:claude(?: code)?|codex|gemini|copilot|cursor|opencode|kiro|ready|working|thinking|action required|waiting)\b/i.test(s) && s.split(' ').length <= 3) return '';
  return s;
}

/** Nome provisório: `${roleLabel} N` com o MENOR N que nenhum nome em uso tem (dois "Livre 1" nunca convivem). */
export function provisionalTitle(roleLabel, used) {
  const re = new RegExp(`^${esc(String(roleLabel))} (\\d+)$`), taken = new Set();
  for (const t of used ?? []) { const m = re.exec(String(t ?? '')); if (m) taken.add(Number(m[1])); }
  let n = 1; while (taken.has(n)) n++;
  return `${roleLabel} ${n}`;
}

/** Registros antigos (sem `titleSource`): "Livre 3"/"Construtor 2" foram nomes provisórios do servidor; qualquer outro título veio de alguém e é preservado. */
export function titleSourceOf(rec, roleLabels = []) {
  if (TITLE_SOURCES.includes(rec?.titleSource)) return rec.titleSource;
  const t = String(rec?.title ?? '');
  return !t || roleLabels.some((l) => new RegExp(`^${esc(String(l))} \\d+$`).test(t)) ? 'auto' : 'given';
}

/** A fonte nova pode trocar o nome atual? */
export const canReplace = (cur, next) => (TITLE_RANK[next] ?? -1) > (TITLE_RANK[cur] ?? 99) || (next === 'ai' && cur === 'ai');

/**
 * Linhas ENVIADAS (Enter) do que é digitado/colado no terminal. Sequências de escape (setas, etc.) são ignoradas, Backspace apaga, colagem entre
 * ESC[200~ e ESC[201~ conta como texto (quebra de linha dentro dela vira espaço). Devolve { lines, state }; o estado guarda a linha em curso (limitada).
 */
export function feedInput(data, state = null) {
  const st = state ?? { buf: '', paste: false, esc: '' };
  const lines = []; const s = String(data ?? '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (st.esc) { // dentro de uma sequência de escape: termina no byte final (CSI) ou no próximo caractere (ESC x)
      st.esc += ch;
      if (st.esc === '\x1b[200~') { st.paste = true; st.esc = ''; continue; }
      if (st.esc === '\x1b[201~') { st.paste = false; st.esc = ''; continue; }
      if (st.esc.length === 2 ? ch !== '[' && ch !== 'O' : /[@-~]/.test(ch) || st.esc.length > 16) st.esc = '';
      continue;
    }
    if (ch === '\x1b') { st.esc = ch; continue; }
    if (ch === '\r' || ch === '\n') { if (st.paste) { st.buf += ' '; continue; } if (st.buf.trim()) lines.push(st.buf); st.buf = ''; continue; }
    if (ch === '\x7f' || ch === '\b') { st.buf = st.buf.slice(0, -1); continue; }
    if (ch === '\x15' || ch === '\x03') { st.buf = ''; continue; } // Ctrl+U / Ctrl+C: descarta a linha
    if (ch < ' ') continue;
    if (st.buf.length < 2000) st.buf += ch;
  }
  return { lines, state: st };
}

/** Títulos OSC 0/2 (ESC ] 0 ; texto BEL | ESC \) na saída do terminal. `carry` guarda o pedaço de uma sequência cortada entre dois blocos. */
export function oscTitles(chunk, carry = '') {
  const s = `${carry ?? ''}${String(chunk ?? '')}`, titles = [];
  const re = /\x1b\][02];([^\x07\x1b]{0,400})(?:\x07|\x1b\\)/g; let m;
  while ((m = re.exec(s))) titles.push(m[1]);
  const open = s.lastIndexOf('\x1b]'), rest = open >= 0 ? s.slice(open) : '';
  const next = open >= 0 && !/(?:\x07|\x1b\\)/.test(rest) && rest.length < 500 ? rest : (s.endsWith('\x1b') ? '\x1b' : '');
  return { titles, carry: next };
}
