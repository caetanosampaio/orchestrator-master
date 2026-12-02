// Markdown do modo chat (client/src/chat-markdown.js): o texto da IA é conteúdo não confiável. Nada vira HTML, link só http/https, e nenhum texto trava a tela.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseMarkdown, safeLink, MAX_CHARS, MAX_DEPTH, MAX_NODES } from '../../client/src/chat-markdown.js';

const ch = (...c) => String.fromCharCode(...c);
const md = (t) => parseMarkdown(t).c;
/** Todos os nós da árvore. */
const walk = (n, out = []) => { if (Array.isArray(n)) { for (const x of n) walk(x, out); return out; } if (n && typeof n === 'object') { out.push(n); for (const k of ['c', 'items', 'head', 'rows']) if (n[k]) walk(n[k], out); } return out; };
const links = (t) => walk(md(t)).filter((n) => n.t === 'a').map((n) => n.href);
const text = (n) => walk(n).map((x) => x.v ?? '').join('');
const depthOf = (n) => (Array.isArray(n) ? Math.max(0, ...n.map(depthOf)) : n && typeof n === 'object' ? 1 + Math.max(0, ...['c', 'items', 'rows'].map((k) => (n[k] ? depthOf(n[k]) : 0))) : 0);

test('blocos: parágrafo, título, listas, citação, código, tabela e linha', () => {
  const c = md('# Título #\n\numa linha\noutra\n\n- a\n- b\n  - c\n\n3. x\n4. y\n\n> citado\n> mais\n\n```js\nconst a = "<b>";\n```\n\n| A | B |\n|---|:-:|\n| 1 | a \\| b |\n\n---');
  assert.deepEqual(c.map((n) => n.t), ['h', 'p', 'ul', 'ol', 'quote', 'code', 'table', 'hr']);
  assert.equal(text(c[0]), 'Título'); assert.equal(c[1].c[0].v, 'uma linha\noutra');
  assert.equal(c[2].items.length, 2); assert.equal(c[2].items[1][1].t, 'ul', 'lista dentro do item'); assert.equal(c[3].start, 3);
  assert.equal(c[5].v, 'const a = "<b>";'); assert.equal(c[5].lang, 'js');
  assert.equal(text(c[6].rows[0][1]), 'a | b'); assert.equal(c[6].head.length, 2);
  assert.equal(md('```\nsem fim').at(0).v, 'sem fim', 'bloco aberto (texto ainda chegando) não some');
});

test('em linha: negrito, itálico, código e o que não fecha vira texto', () => {
  const [p] = md('um **forte**, *leve*, _leve_, `a < b` e nome_de_variavel_x');
  assert.deepEqual(p.c.filter((n) => n.t !== 'text').map((n) => n.t), ['b', 'i', 'i', 'code']);
  assert.equal(p.c.at(-1).v, ' e nome_de_variavel_x');
  for (const t of ['**aberto', '2 * 3 * 4', '`sem fim', '[sem fim', '[x](', '***', '\\*não\\*', 'a ** b **']) { const n = md(t); assert.ok(walk(n).every((x) => ['p', 'text', 'hr'].includes(x.t)), t); }
  assert.equal(text(md('**a *b***')), 'a b'); assert.equal(text(md('`` a`b ``')), 'a`b');
});

test('HTML cru, script e comentário são só texto', () => {
  for (const t of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">x</a>', '<!-- x -->', '<iframe src="https://x.com"></iframe>', '&lt;b&gt;', '<style>*{display:none}</style>', '# <b>oi</b>', '- <svg onload=x>']) {
    const n = walk(md(t)); assert.ok(n.every((x) => ['p', 'h', 'ul', 'text', 'a'].includes(x.t) || x.t === undefined), t);
    assert.ok(text(md(t)).replace(/\s/g, '').includes(t.replace(/^(# |- )/, '').replace(/\s/g, '').slice(0, 6)), `${t}: aparece como foi escrito`);
  }
});

test('links: só http e https; javascript:, data:, file:, credencial embutida, espaço e controle nunca viram link', () => {
  assert.deepEqual(links('[a](https://exemplo.com/x) e http://b.org/y.'), ['https://exemplo.com/x', 'http://b.org/y']);
  assert.deepEqual(links('[w](https://pt.wikipedia.org/wiki/A_(b)) fim'), ['https://pt.wikipedia.org/wiki/A_(b)']);
  assert.deepEqual(links('[t](https://a.com "título")'), ['https://a.com/']); assert.deepEqual(links('(https://a.com/x)'), ['https://a.com/x']);
  for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,<script>1</script>', 'file:///C:/x', 'vbscript:x', '//evil.com', '/local', 'mailto:a@b.c', 'ftp://a.b', 'https://user:pass@evil.com', 'https://a.com@evil.com', `https://a.com/${ch(0x202e)}x`, `https://a.com/${ch(0)}`, 'https:\\\\evil.com', 'https://', `java${ch(9)}script:alert(1)`, `${ch(1)}javascript:alert(1)`]) {
    assert.equal(safeLink(u), null, u);
    assert.deepEqual(links(`[clique](${u})`).filter((h) => !/^https?:\/\//.test(h)), [], u);
  }
  assert.equal(safeLink(`https://a.com/${'x'.repeat(3000)}`), null); for (const v of [null, undefined, 3, {}, []]) assert.equal(safeLink(v), null);
  const l = walk(md('[banco](https://evil.example/banco)')).find((n) => n.t === 'a'); assert.equal(l.host, 'evil.example', 'o site de verdade vai junto, para a tela mostrar');
});

test('imagem não carrega nada: vira link de texto (ou texto, se o endereço não serve)', () => {
  const n = walk(md('![gato](https://x.com/g.png)')); assert.ok(!n.some((x) => x.t === 'img')); assert.equal(n.find((x) => x.t === 'a').c[0].v, 'imagem: gato');
  assert.deepEqual(links('![x](data:image/svg+xml;base64,AAAA)'), []); assert.deepEqual(links('![x](javascript:alert(1))'), []);
});

test('controle e bidi no texto da IA aparecem escritos; emoji e acento ficam como são', () => {
  const t = text(md(`abc${ch(0x202e)}gpj.exe ação ${String.fromCodePoint(0x1f600)}`));
  assert.ok(t.includes('abc\\u202Egpj.exe')); assert.ok(t.includes('ação')); assert.ok(t.includes(String.fromCodePoint(0x1f600)));
  assert.ok(!/[\u202a-\u202e\u2066-\u2069\u0000-\u0008]/.test(text(md(`\`${ch(0x2066, 7)}\``))));
});

test('aninhamento profundo tem teto e nada se perde', () => {
  for (const t of ['>'.repeat(5000) + ' fim', Array.from({ length: 400 }, (_, i) => `${'  '.repeat(i)}- n${i}`).join('\n'), `${'**a *b '.repeat(500)}fim`, `${'['.repeat(5000)}fim`, `${'> - '.repeat(300)}fim`]) {
    const c = md(t); assert.ok(depthOf(c) <= MAX_DEPTH * 3 + 8, `profundidade ${depthOf(c)}`); assert.ok(text(c).includes('fim') || text(c).includes('n399'), 'o conteúdo do fundo continua lá');
  }
});

test('200 mil caracteres, inclusive feitos para travar, em tempo curto', () => {
  const N = 200_000, of = (s) => s.repeat(Math.ceil(N / s.length)).slice(0, N);
  const cases = ['palavra comum ', '*', '**', '*a ', '**a ', '_a ', '`', '`a', '``a`', '[', '[]', '[](', '[](http://', '[a](https://a.com) ', '![', '(', '[a](http://((((', 'http://', 'http://a.com)))))))))))) ', 'h', '\\', '<', '<a ', '|', '|-', '> ', '>\n', '- a\n', '- a\n\n', '  - a\n', '1. ', '# ', '#\n', '```\n', '~~~', '\n', ' ', '|a|b|\n|-|-|\n', '**a *b `c` [d](e) ', '*_', '-', '- ', ch(0x202e)];
  for (const s of cases) {
    const t0 = process.hrtime.bigint(), r = parseMarkdown(of(s)), ms = Number(process.hrtime.bigint() - t0) / 1e6;
    assert.ok(ms < 1500, `${JSON.stringify(s)} levou ${ms.toFixed(0)} ms`);
    assert.ok(walk(r.c).length <= MAX_NODES * 4, `${JSON.stringify(s)}: nós ${walk(r.c).length}`);
  }
});

test('acima do limite o texto é cortado e avisa; entrada que não é texto não quebra', () => {
  assert.equal(parseMarkdown('a'.repeat(MAX_CHARS + 1)).truncated, true); assert.equal(parseMarkdown('a').truncated, false);
  for (const v of [null, undefined, 3, {}, []]) assert.deepEqual(parseMarkdown(v), { c: [], truncated: false });
});

test('quem desenha não usa HTML: elementos React, rel e target nos links, sem imagem', () => {
  const s = fs.readFileSync(new URL('../../client/src/components/chat/Markdown.jsx', import.meta.url), 'utf8');
  assert.match(s, /target="_blank" rel="noreferrer noopener"/); assert.doesNotMatch(s, /dangerouslySetInnerHTML|innerHTML|<img|<iframe|createElement\(/);
  assert.match(s, /n\.host/, 'o site aparece quando o texto do link não o diz');
});
