// Markdown da IA -> árvore de nós. PURO e sem HTML: quem desenha (components/chat/Markdown.jsx) cria elementos React, e todo texto entra como texto.
// Subconjunto seguro: parágrafo, título, lista, citação, código, tabela, negrito, itálico e link http/https. O resto (HTML cru, imagem, referência) vira texto ou link.
// Linear: percorre o texto com índices (cada busca guarda onde parou), com teto de profundidade, de nós e de tamanho.
import { proseText } from './chat-view.js';

export const MAX_CHARS = 200_000, MAX_DEPTH = 6, MAX_INLINE_DEPTH = 5, MAX_NODES = 12_000, MAX_URL = 2000, MAX_COLS = 20;

/** Só http/https, sem usuário:senha, sem espaço nem controle. Devolve { href, host } ou null. */
export function safeLink(raw) {
  const s = typeof raw === 'string' ? raw : '';
  if (!/^https?:\/\//i.test(s) || s.length > MAX_URL || /[\s\u0000- \u007f-\u00a0\u200b-\u200f\u2028-\u202e\u2066-\u2069\\]/.test(s)) return null;
  try { const u = new URL(s); return (u.protocol === 'http:' || u.protocol === 'https:') && u.host && !u.username && !u.password ? { href: u.href, host: u.host } : null; } catch { return null; }
}

const wordChar = (c) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
const space = (c) => c === undefined || c === ' ' || c === '\n' || c === '\t';

/** Texto em linha -> nós { t: 'text'|'b'|'i'|'code'|'a' }. */
function inline(s, depth, st) {
  const out = []; let buf = '', i = 0;
  const flush = () => { if (buf) { out.push({ t: 'text', v: buf }); st.n++; buf = ''; } };
  const push = (n) => { flush(); out.push(n); st.n++; };
  // indexOf que nunca relê o mesmo trecho: a posição achada vale enquanto estiver à frente
  const cache = new Map();
  const next = (needle, from) => { const c = cache.get(needle); if (c !== undefined && (c === -1 || c >= from)) return c; const p = s.indexOf(needle, from); cache.set(needle, p); return p; };
  // fechamento de código: posições das sequências de crases, por tamanho
  let ticks = null;
  const closeTicks = (n, from) => {
    if (!ticks) { ticks = new Map(); for (let k = s.indexOf('`'); k !== -1;) { let e = k; while (s[e] === '`') e++; const a = ticks.get(e - k) ?? { at: [], p: 0 }; a.at.push(k); ticks.set(e - k, a); k = s.indexOf('`', e); } }
    const a = ticks.get(n); if (!a) return -1;
    while (a.p < a.at.length && a.at[a.p] < from) a.p++;
    return a.p < a.at.length ? a.at[a.p] : -1;
  };
  const closeParen = (from) => { // o ")" do link; endereço curto com parênteses (ex.: wiki/Nome_(x)) leva os dele junto
    let e = next(')', from);
    for (let k = 0; k < 3 && e !== -1 && e - from <= 300; k++) { const u = s.slice(from, e); if (u.split('(').length <= u.split(')').length) return e; const more = s.slice(e + 1, e + 300).indexOf(')'); if (more === -1) return e; e += 1 + more; }
    return e !== -1 && e - from <= MAX_URL ? e : -1;
  };
  const kids = (t) => (depth >= MAX_INLINE_DEPTH ? [{ t: 'text', v: t }] : inline(t, depth + 1, st));
  while (i < s.length) {
    if (st.n >= MAX_NODES) { buf += s.slice(i); break; }
    const c = s[i];
    if (c === '\\' && i + 1 < s.length && '\\`*_{}[]()#+-.!|<>~'.includes(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    if (c === '`') {
      let e = i; while (s[e] === '`') e++;
      const n = e - i, close = closeTicks(n, e);
      if (close === -1) { buf += s.slice(i, e); i = e; continue; }
      let v = s.slice(e, close); if (v.length > 2 && v.startsWith(' ') && v.endsWith(' ') && v.trim()) v = v.slice(1, -1);
      push({ t: 'code', v: v.replace(/\n/g, ' ') }); i = close + n; continue;
    }
    if (c === '[' || (c === '!' && s[i + 1] === '[')) {
      const img = c === '!', from = i + (img ? 2 : 1), close = next(']', from);
      if (close !== -1 && s[close + 1] === '(' && /^\s{0,3}https?:/i.test(s.slice(close + 2, close + 12))) {
        const end = closeParen(close + 2);
        if (end !== -1) {
          const raw = s.slice(close + 2, end).trim(), sp = raw.search(/\s/), l = safeLink(sp === -1 ? raw : raw.slice(0, sp)), label = s.slice(from, close).trim(); // o título ("...") depois do endereço é ignorado
          if (l) { push({ t: 'a', ...l, c: img ? [{ t: 'text', v: `imagem: ${label || l.host}` }] : label ? kids(label) : [{ t: 'text', v: l.host }] }); i = end + 1; continue; }
        }
      }
      buf += s.slice(i, from); i = from; continue;
    }
    if (c === '*' || c === '_') {
      const dbl = s[i + 1] === c, mark = dbl ? c + c : c, from = i + mark.length;
      if (!space(s[from]) && s[from] !== c && (c === '*' || !wordChar(s[i - 1]))) {
        let close = next(mark, from);
        if (!dbl && close !== -1 && s[close + 1] === c) close = -1; // "**" não fecha um "*"
        if (close > from && !space(s[close - 1]) && (c === '*' || !wordChar(s[close + mark.length]))) {
          if (dbl && s[close + 2] === c && s[close + 3] !== c) close++; // "**a *b***": o "*" que sobra é do itálico de dentro
          push({ t: dbl ? 'b' : 'i', c: kids(s.slice(from, close)) }); i = close + mark.length; continue;
        }
      }
      let e = i; while (s[e] === c) e++; // sequência que não abre nada: texto, de uma vez
      buf += s.slice(i, e); i = e; continue;
    }
    if ((c === 'h' || c === 'H') && /^https?:\/\//i.test(s.slice(i, i + 8)) && !wordChar(s[i - 1])) {
      let e = i; while (e < s.length && e - i <= MAX_URL && !/[\s<>"'`|]/.test(s[e])) e++;
      let u = s.slice(i, e);
      for (let k = 0; k < 12 && /[.,;:!?*_~)\]]$/.test(u) && !(u.endsWith(')') && u.split('(').length >= u.split(')').length); k++) u = u.slice(0, -1); // a pontuação do fim é da frase
      const l = safeLink(u);
      if (l) push({ t: 'a', ...l, c: [{ t: 'text', v: u }] }); else buf += u;
      i += u.length; continue;
    }
    buf += c; i++;
  }
  flush();
  return out;
}

const indentOf = (l) => { let n = 0; while (l[n] === ' ') n++; return n; };
const blank = (l) => l.trim() === '';
const fenceOf = (l) => { const n = indentOf(l), c = l[n]; if (n > 3 || (c !== '`' && c !== '~')) return null; let e = n; while (l[e] === c) e++; const info = l.slice(e); return e - n >= 3 && !(c === '`' && info.includes('`')) ? { c, n: e - n, info: info.trim().slice(0, 30) } : null; };
const closes = (l, f) => { const t = l.trim(); if (t.length < f.n || indentOf(l) > 3) return false; for (const ch of t) if (ch !== f.c) return false; return true; };
const headingOf = (l) => { const n = indentOf(l); let e = n; while (l[e] === '#') e++; const k = e - n; return n <= 3 && k >= 1 && k <= 6 && (l[e] === ' ' || e === l.length) ? { level: k, text: l.slice(e).trim() } : null; };
const isRule = (l) => { const t = l.trim(), c = t[0]; if (t.length < 3 || (c !== '-' && c !== '*' && c !== '_')) return false; let k = 0; for (const ch of t) { if (ch === c) k++; else if (ch !== ' ') return false; } return k >= 3; };
/** Marcador de lista: { ordered, start, indent, width } (width = coluna onde o conteúdo começa). */
function markerOf(l) {
  const n = indentOf(l), c = l[n]; let e = n, ordered = false, start = 1;
  if (c === '-' || c === '*' || c === '+') e = n + 1;
  else { while (e - n < 9 && l[e] >= '0' && l[e] <= '9') e++; if (e === n || (l[e] !== '.' && l[e] !== ')')) return null; start = Number(l.slice(n, e)); ordered = true; e++; }
  if (e < l.length && l[e] !== ' ') return null;
  return { ordered, start, indent: n, width: e + 1 };
}
const cells = (l) => { const t = l.trim(), out = []; let cur = '', k = t[0] === '|' ? 1 : 0; for (; k < t.length; k++) { if (t[k] === '\\' && t[k + 1] === '|') { cur += '|'; k++; } else if (t[k] === '|') { out.push(cur.trim()); cur = ''; if (out.length >= MAX_COLS) return out; } else cur += t[k]; } if (cur.trim() || !t.endsWith('|')) out.push(cur.trim()); return out; };
const isDelim = (l) => { let dash = false, pipe = false; for (const ch of l.trim()) { if (ch === '-') dash = true; else if (ch === '|') pipe = true; else if (ch !== ':' && ch !== ' ') return false; } return dash && pipe; };
const quoted = (l) => l.trimStart()[0] === '>';
const starts = (l) => !!fenceOf(l) || !!headingOf(l) || isRule(l) || quoted(l);

/** Linhas -> blocos. Cada nível tira o próprio recuo e desce; passado o teto, o que sobra é parágrafo. */
function blocks(lines, depth, st) {
  const out = []; let i = 0;
  const add = (n) => { out.push(n); st.n++; };
  while (i < lines.length) {
    if (st.n >= MAX_NODES) { const rest = lines.slice(i).join('\n').trim(); if (rest) out.push({ t: 'p', c: [{ t: 'text', v: rest }] }); break; }
    const l = lines[i];
    if (blank(l)) { i++; continue; }
    const f = fenceOf(l);
    if (f) { const pad = indentOf(l), code = []; i++; while (i < lines.length && !closes(lines[i], f)) { code.push(lines[i].slice(Math.min(pad, indentOf(lines[i])))); i++; } i++; add({ t: 'code', lang: f.info, v: code.join('\n') }); continue; }
    const h = headingOf(l);
    if (h) { let t = h.text, e = t.length; while (t[e - 1] === '#') e--; if (e < t.length && (e === 0 || t[e - 1] === ' ')) t = t.slice(0, e).trim(); add({ t: 'h', level: h.level, c: inline(t, 0, st) }); i++; continue; }
    if (isRule(l)) { add({ t: 'hr' }); i++; continue; }
    if (depth < MAX_DEPTH && quoted(l)) {
      const inner = [];
      while (i < lines.length && !blank(lines[i]) && (quoted(lines[i]) || !starts(lines[i]))) { const t = lines[i].trimStart(); inner.push(t[0] === '>' ? t.slice(t[1] === ' ' ? 2 : 1) : t); i++; }
      add({ t: 'quote', c: blocks(inner, depth + 1, st) }); continue;
    }
    const m = depth < MAX_DEPTH ? markerOf(l) : null;
    if (m) {
      const node = { t: m.ordered ? 'ol' : 'ul', ...(m.ordered ? { start: m.start } : {}), items: [] };
      while (i < lines.length && st.n < MAX_NODES) {
        const k = markerOf(lines[i]);
        if (!k || k.ordered !== m.ordered || isRule(lines[i])) break;
        const item = [lines[i].slice(k.width)], inside = Math.min(k.width, k.indent + 2); i++;
        while (i < lines.length) {
          const x = lines[i];
          if (blank(x)) { let j = i + 1; while (j < lines.length && blank(lines[j])) j++; i = j; if (j < lines.length && indentOf(lines[j]) >= inside) { item.push(''); continue; } break; }
          if (indentOf(x) >= inside) { item.push(x.slice(Math.min(indentOf(x), k.width))); i++; continue; }
          if (markerOf(x) || starts(x)) break;
          item.push(x.trimStart()); i++; // linha solta logo abaixo: continua o item
        }
        node.items.push(blocks(item, depth + 1, st)); st.n++;
      }
      add(node); continue;
    }
    if (l.includes('|') && i + 1 < lines.length && isDelim(lines[i + 1])) {
      const head = cells(l), rows = []; i += 2;
      while (i < lines.length && !blank(lines[i]) && lines[i].includes('|') && st.n < MAX_NODES) { const r = cells(lines[i]); rows.push(head.map((_, k) => inline(r[k] ?? '', 1, st))); st.n++; i++; }
      add({ t: 'table', head: head.map((x) => inline(x, 1, st)), rows }); continue;
    }
    const ls = [l.trim()]; i++;
    while (i < lines.length && !blank(lines[i]) && !starts(lines[i]) && !(depth < MAX_DEPTH && markerOf(lines[i])) && !(lines[i].includes('|') && i + 1 < lines.length && isDelim(lines[i + 1]))) { ls.push(lines[i].trim()); i++; }
    add({ t: 'p', c: inline(ls.join('\n'), 0, st) });
  }
  return out;
}

/** Texto -> { c: blocos, truncated }. Nunca lança: entrada que não é texto vira conversa vazia. */
export function parseMarkdown(text) {
  const raw = typeof text === 'string' ? text : '', cut = raw.length > MAX_CHARS;
  const s = proseText(cut ? raw.slice(0, MAX_CHARS) : raw).replace(/\t/g, '    ');
  return { c: blocks(s.split('\n'), 0, { n: 0 }), truncated: cut };
}
