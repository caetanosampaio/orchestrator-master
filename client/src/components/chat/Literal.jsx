import React, { useMemo } from 'react';
import { visibleParts } from '../../chat-view.js';

/** Texto LITERAL: controles e bidi aparecem como \uXXXX, marcados (o que está escrito é exatamente o que vale). */
export default function Literal({ text, as: As = 'span', className = '', ...rest }) {
  const parts = useMemo(() => visibleParts(text), [text]);
  return <As className={`ch-lit ${className}`.trim()} {...rest}>{parts.map((p, i) => (p.esc ? <mark key={i} title="Caractere invisível">{p.t}</mark> : p.t))}</As>;
}
