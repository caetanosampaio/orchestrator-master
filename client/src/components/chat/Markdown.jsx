import React, { memo, useMemo } from 'react';
import { parseMarkdown } from '../../chat-markdown.js';

const textOf = (c) => c.map((n) => n.v ?? (n.c ? textOf(n.c) : '')).join('');
const bare = (t) => t.replace(/^https?:\/\//i, '');
/** O texto do link já diz o site? Se não, o site aparece ao lado: quem lê sabe para onde vai antes de clicar. */
const saysHost = (n) => { const t = bare(textOf(n.c)); return t === n.host || t.startsWith(`${n.host}/`) || t.startsWith(`${n.host}?`) || t.startsWith(`${n.host}#`); };
/** Nós em linha. Todo texto entra como texto do React: não há caminho para HTML. Link só http/https (chat-markdown.js), aberto fora. */
const Inline = ({ c }) => c.map((n, i) => {
  if (n.t === 'text') return n.v;
  if (n.t === 'code') return <code key={i}>{n.v}</code>;
  if (n.t === 'b') return <strong key={i}><Inline c={n.c} /></strong>;
  if (n.t === 'i') return <em key={i}><Inline c={n.c} /></em>;
  if (n.t === 'a') return <a key={i} href={n.href} target="_blank" rel="noreferrer noopener" title={n.href}><Inline c={n.c} />{!saysHost(n) && <span className="ch-host"> ({n.host})</span>}</a>;
  return null;
});
const Block = ({ n }) => {
  if (n.t === 'p') return <p><Inline c={n.c} /></p>;
  if (n.t === 'h') { const H = n.level <= 2 ? 'h3' : 'h4'; return <H><Inline c={n.c} /></H>; }
  if (n.t === 'code') return <pre tabIndex={0} aria-label="Código"><code>{n.v}</code></pre>;
  if (n.t === 'quote') return <blockquote><Blocks c={n.c} /></blockquote>;
  if (n.t === 'ul') return <ul>{n.items.map((x, i) => <li key={i}><Blocks c={x} /></li>)}</ul>;
  if (n.t === 'ol') return <ol start={n.start}>{n.items.map((x, i) => <li key={i}><Blocks c={x} /></li>)}</ol>;
  if (n.t === 'table') return <div className="ch-table" tabIndex={0} role="group" aria-label="Tabela"><table><thead><tr>{n.head.map((x, i) => <th key={i}><Inline c={x} /></th>)}</tr></thead><tbody>{n.rows.map((r, i) => <tr key={i}>{r.map((x, k) => <td key={k}><Inline c={x} /></td>)}</tr>)}</tbody></table></div>;
  if (n.t === 'hr') return <hr />;
  return null;
};
const Blocks = ({ c }) => c.map((n, i) => <Block key={i} n={n} />);

/** O texto da IA. Memorizado: só o item que mudou é relido. */
export default memo(function Markdown({ text, truncated = false }) {
  const doc = useMemo(() => parseMarkdown(text), [text]);
  return <div className="ch-md"><Blocks c={doc.c} />{(truncated || doc.truncated) && <p className="ch-note">O texto é longo e foi cortado aqui. Veja o resto no terminal.</p>}</div>;
});
