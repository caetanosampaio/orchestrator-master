import React from 'react';
import { Glyph, Logo, Chip } from './parts.jsx';
import { fmt, fmtTok, spin } from './clock.js';

/*
 * Saída de terminal no estilo das CLIs reais que rodam nos panes do FORGE (o pane é um xterm com a própria CLI: client/src/components/TerminalGrid.jsx).
 * Um roteiro é uma lista de [segundo, linha]; a linha aparece quando o relógio da cena passa do segundo. Tipos de linha:
 *   ['cmd', texto]                 pedido digitado (› texto)
 *   ['say', texto]                 fala do agente (● texto)
 *   ['tool', nome, argumento]      chamada de ferramenta (● Read(src/x.ts)); gira enquanto é a última linha
 *   ['res', texto]                 resultado da ferramenta (⎿ texto)
 *   ['add'|'del'|'ctx', nº, código] linha de diff com número e fundo verde/vermelho sutil
 *   ['ok'|'fail'|'dim'|'warn', texto]
 *   ['bar', rótulo, 0-100]         barra de progresso
 *   ['done', texto]                report_done (a tarefa volta ao Maestro)
 * `flavor: 'codex'` troca os marcadores (• e └), como a CLI do Codex.
 */
export const C = { tx: '#e9e8e4', tx2: '#c4c7ce', dim: '#7f838c', tool: '#9fb6ff', ok: '#6fd39a', err: '#f28b8b', wait: '#f2b660', mcp: '#c9a7ff', path: '#e9c38a' };

/** As linhas já visíveis no segundo t. Uma barra de progresso logo depois de outra a substitui (como a CLI redesenha a mesma linha). */
export const visible = (script, t) => script.filter(([at]) => t >= at).map(([, line]) => line)
  .reduce((acc, l) => { if (l[0] === 'bar' && acc.length && acc[acc.length - 1][0] === 'bar') acc[acc.length - 1] = l; else acc.push(l); return acc; }, []);

function Line({ l, live, t, flavor }) {
  const bul = flavor === 'codex' ? '•' : '●', elbow = flavor === 'codex' ? '└' : '⎿';
  const [k, a, b] = l;
  switch (k) {
    case 'cmd': return <div className="cl-row" style={{ color: C.tx }}><span style={{ color: C.dim }}>›</span> {a}</div>;
    case 'say': return <div className="cl-row" style={{ color: C.tx }}><span style={{ color: C.tx }}>{bul}</span> {a}</div>;
    case 'tool': {
      const mcp = a.includes('MCP');
      return <div className="cl-row"><span style={{ color: live ? 'var(--work)' : C.ok }}>{live ? spin(t) : bul}</span> <b style={{ color: mcp ? C.mcp : C.tx, fontWeight: 600 }}>{a}</b><span style={{ color: C.dim }}>(</span><span style={{ color: C.path }}>{b}</span><span style={{ color: C.dim }}>)</span></div>;
    }
    case 'res': return <div className="cl-row" style={{ color: C.dim }}>&nbsp;&nbsp;{elbow}&nbsp;&nbsp;{a}</div>;
    case 'add': case 'del': case 'ctx': return (
      <div className={`cl-diff ${k}`}><span className="n">{a}</span><span className="s">{k === 'add' ? '+' : k === 'del' ? '-' : ' '}</span><span className="c">{b}</span></div>
    );
    case 'ok': return <div className="cl-row" style={{ color: C.ok }}>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{a}</div>;
    case 'fail': return <div className="cl-row" style={{ color: C.err }}>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{a}</div>;
    case 'warn': return <div className="cl-row" style={{ color: C.wait }}>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{a}</div>;
    case 'box': return <div className="cl-row" style={{ color: '#d88a5c' }}>{a}</div>;
    case 'dim': return <div className="cl-row" style={{ color: C.dim }}>{a}</div>;
    case 'bar': {
      const n = 18, on = Math.round((b / 100) * n);
      return <div className="cl-row" style={{ color: C.dim }}>&nbsp;&nbsp;{elbow}&nbsp;&nbsp;<span style={{ color: b >= 100 ? C.ok : C.tx2 }}>{'█'.repeat(on)}</span><span style={{ color: '#34363b' }}>{'░'.repeat(n - on)}</span> {String(Math.round(b)).padStart(3)}% {a}</div>;
    }
    case 'done': return <div className="cl-done"><span style={{ color: C.ok }}>✓</span> <b>report_done</b> <span style={{ color: C.tx2 }}>{a}</span></div>;
    default: return null;
  }
}

/** O corpo do terminal: as últimas `rows` linhas visíveis, o spinner "Pensando…" e, se houver, o pedido de permissão da CLI. */
export function Cli({ script, t, rows = 12, thinking = false, ask = null, flavor, tokens = 0 }) {
  const all = visible(script, t), lines = all.slice(-rows), lastTool = all.length && all[all.length - 1][0] === 'tool';
  return (
    <div className="cl">
      {lines.map((l, i) => <Line key={all.length - lines.length + i} l={l} t={t} flavor={flavor} live={lastTool && i === lines.length - 1} />)}
      {thinking && !ask && !lastTool && <div className="cl-row" style={{ color: 'var(--work)' }}>{spin(t)} Pensando… <span style={{ color: C.dim }}>({fmtTok(tokens)} tokens · esc para interromper)</span></div>}
      {ask && (
        <div className="cl-ask fw-in">
          <div style={{ color: C.wait, fontWeight: 600 }}>Comando do terminal</div>
          <div style={{ color: C.tx }}>&nbsp;&nbsp;{ask.cmd}</div>
          <div style={{ color: C.tx2, marginTop: 2 }}>Permitir este comando?</div>
          <div><span style={{ color: ask.ok ? C.ok : C.tx }}>{ask.ok ? '✓' : '❯'} 1. Sim</span>&nbsp;&nbsp;<span style={{ color: C.dim }}>2. Sim, e não perguntar de novo</span>&nbsp;&nbsp;<span style={{ color: C.dim }}>3. Não</span></div>
        </div>
      )}
    </div>
  );
}

const ROLE = { maestro: 'Maestro', builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor', assistant: 'Assistente' };
export const STATE_LABEL = { work: 'executando', wait: 'aguardando você', ok: 'concluído', idle: 'parado', err: 'falha' };

/** Um pane da grade: cabeçalho com estado, logo, título, papel e cronômetro; linha de modelo · esforço, branch e tokens; corpo do terminal. */
export function Pane({ ai, title, role, model, branch, state, secs, tokens, children, focus }) {
  return (
    <div className={`cl-pane ${focus ? 'focus' : ''} ${state === 'wait' ? 'waiting' : ''}`}>
      <div className="cl-h">
        <Glyph state={state} size={11} /><Logo id={ai} size={13} />
        <span className="truncate font-semibold" style={{ color: 'var(--tx)' }}>{title}</span>
        {role && <Chip>{ROLE[role]}</Chip>}
        <span className="grow" />
        {state === 'wait' && <span className="cl-st" style={{ color: 'var(--wait)' }}>{STATE_LABEL.wait}</span>}
        <span className="mono" style={{ color: 'var(--dim)' }}>{fmt(secs)}</span>
      </div>
      <div className="cl-sub">
        <span className="truncate">{model}</span>
        <span className="grow" />
        {branch && <span className="mono truncate cl-br">⎇ {branch}</span>}
        <span className="mono">{fmtTok(tokens)} tok</span>
      </div>
      {children}
    </div>
  );
}
