import React, { useEffect, useRef, useState } from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, Btn, StatusBar } from '../parts.jsx';
import { Cli } from '../cli.jsx';
import { fmt, fmtTok, spin, typed } from '../clock.js';
import { Icon } from '../../components/ui/Icon.jsx';

export const DURATION = 42, END = 40;

/*
 * Cena "Missão em canvas": a missão montada como terminais soltos num canvas, ligados por linhas tracejadas (quem conversa com quem).
 * Roteiro (s): 1-6 diálogo "Novo terminal" (escolhe Codex, Criar) · 6 a janela nasce · 7.5-9.6 o cursor puxa a linha do Maestro até ela ·
 * 10 send_task pelas duas linhas · 12-24 construtores trabalham · report_done ao revisor · 25.5-30 revisão · 30 o revisor para sem confirmar ·
 * 30.5-34 decisão sua (Aceitar como concluída) · 34.5-37 verificação npm test · 37.5 entrega integrada.
 * Rótulos reais: papéis (server/terminals.js), send_task/report_done (server/maestro.js), decisão da etapa (client/src/components/FlowWorkflow.jsx:
 * "Aceitar como concluída", "Pedir para continuar", "Recusar"), "Verificação antes de integrar" e "Pronta para integrar" (FlowSidePanel/FlowForm).
 * Projeto, arquivos, branches e números são fictícios.
 */

// ---------- terminais ----------
const M_SCRIPT = [
  [-1, ['cmd', 'Cupom de desconto no checkout, com testes e revisão.']],
  [-1, ['say', 'Vou separar em cupom, testes e revisão.']],
  [-1, ['tool', 'forge · list_routes (MCP)', '']], [-1, ['res', '16 tipos de tarefa']],
  [10, ['tool', 'forge · send_task (MCP)', 'construtor-a, new-feature']], [10.6, ['res', 'entregue']],
  [10.8, ['tool', 'forge · send_task (MCP)', 'construtor-b, write-tests']], [11.4, ['res', 'entregue']],
  [22.6, ['dim', '  ↳ construtor-a concluiu']], [25, ['dim', '  ↳ construtor-b concluiu']],
  [38, ['say', 'Entrega integrada na main.']],
];
const A_SCRIPT = [
  [-1, ['box', '✻ Claude Code']], [-1, ['dim', '  cwd: …/wt_4e1b']], [-1, ['dim', 'aguardando tarefa do Maestro']],
  [10.6, ['dim', 'tarefa · Fazer uma parte nova']],
  [11.4, ['tool', 'Read', 'src/checkout/total.ts']], [12.2, ['res', 'Read 84 lines']],
  [13.4, ['tool', 'Edit', 'src/checkout/total.ts']], [14.6, ['res', 'Updated with 3 additions']],
  [14.8, ['del', 42, '  return soma(itens);']], [15, ['add', 42, '  const bruto = soma(itens);']], [15.2, ['add', 43, '  if (!cupom || expirou(cupom)) return bruto;']],
  [16.8, ['tool', 'Bash', 'npm test -- checkout']], [17.8, ['bar', 'checkout', 40]], [19.4, ['bar', 'checkout', 100]], [19.8, ['ok', '✓ 9 passed']],
  [22, ['done', 'cupom criado, 9 testes']],
];
const B_SCRIPT = [
  [6.4, ['dim', '>_ OpenAI Codex']], [6.6, ['dim', '   diretório: …/wt_7f31']], [6.8, ['dim', 'aguardando tarefa do Maestro']],
  [11.4, ['dim', 'tarefa · Escrever testes']],
  [12.4, ['tool', 'Read', 'src/checkout/total.ts']], [13.2, ['res', '84 linhas']],
  [14.6, ['tool', 'Edit', 'tests/cupom.test.ts']], [15.8, ['add', 12, "it('ignora cupom expirado', () => {"]], [16, ['add', 13, '  expect(total(itens, vencido)).toBe(120);']],
  [18, ['tool', 'Ran', 'npm test -- cupom']], [19.5, ['bar', 'cupom', 60]], [21.5, ['bar', 'cupom', 100]], [22, ['ok', '✓ 14 passed']],
  [24.4, ['done', '14 testes, todos passando']],
];
const R_SCRIPT = [
  [-1, ['dim', '✦ Gemini CLI · …/wt_4e1b']], [-1, ['dim', 'aguardando tarefa do Maestro']],
  [25.8, ['dim', 'tarefa · Revisar o trabalho de outro']],
  [26.4, ['tool', 'Shell', 'git diff main...forge/cupom --stat']], [27.4, ['res', '3 arquivos · +48 −1']],
  [28.2, ['tool', 'ReadFile', 'src/checkout/total.ts']], [29, ['res', '86 linhas']],
  [29.8, ['say', 'Sem bloqueadores. 1 sugestão: validar pct.']],
  [30.2, ['warn', '! parou sem chamar report_done']],
];

// janelas: x, y, largura e altura em % da área do canvas; `c` = posição no celular
const WIN = {
  m: { ai: 'claude', name: 'maestro', role: 'Maestro', model: 'Opus 5.5 · Alto', branch: 'main', script: M_SCRIPT, from: 0, to: 38, tok: 9800, d: [2, 27, 22.5, 44], c: [3, 3, 94, 22] },
  a: { ai: 'claude', name: 'construtor-a', role: 'Construtor', model: 'Sonnet · Médio', branch: 'forge/cupom', script: A_SCRIPT, from: 10.6, to: 22, tok: 31200, d: [36, 3, 29, 44], c: [3, 31, 46, 30] },
  b: { ai: 'codex', name: 'construtor-b', role: 'Construtor', model: 'automático · Médio', branch: 'forge/testes-cupom', script: B_SCRIPT, from: 11.4, to: 24.4, tok: 22800, flavor: 'codex', born: 6, d: [36, 53, 29, 42], c: [51, 31, 46, 30] },
  r: { ai: 'gemini', name: 'revisor', role: 'Revisor', model: 'modelo padrão', branch: 'forge/cupom', script: R_SCRIPT, from: 25.8, to: 30.2, tok: 12400, d: [71, 3, 27, 39], c: [3, 66, 94, 14] },
};
// cartões do canvas: decisão, verificação e entrega
const CARD = { gate: { d: [71, 47, 27, 22], c: [3, 84, 46, 13] }, verify: { d: [71, 74, 13, 22], c: [51, 84, 22, 13] }, ship: { d: [85.5, 74, 12.5, 22], c: [75, 84, 22, 13] } };
// linhas: de, para, porta de saída e de chegada (r, l, t, b), rótulo e quando o pulso corre
const EDGES = [
  { id: 'ma', from: 'm', to: 'a', p: ['r', 'l'], cp: ['b', 't'], label: 'send_task · cupom', go: [10, 11.2], made: -1 },
  { id: 'mb', from: 'm', to: 'b', p: ['r', 'l'], cp: ['b', 't'], label: 'send_task · testes', go: [10.8, 12], made: 9.6 },
  { id: 'ar', from: 'a', to: 'r', p: ['r', 'l'], cp: ['b', 't'], label: 'report_done', go: [22, 23.4], made: -1, ok: true },
  { id: 'br', from: 'b', to: 'r', p: ['r', 'l'], cp: ['b', 't'], label: 'report_done', go: [24.4, 25.8], made: -1, ok: true },
  { id: 'rg', from: 'r', to: 'gate', p: ['b', 't'], cp: ['b', 't'], label: '', go: [30.2, 30.8], made: -1 },
  { id: 'gv', from: 'gate', to: 'verify', p: ['b', 't'], cp: ['r', 'l'], label: '', go: [34, 34.6], made: -1 },
  { id: 'vs', from: 'verify', to: 'ship', p: ['r', 'l'], cp: ['r', 'l'], label: '', go: [37, 37.5], made: -1, ok: true },
];
// o cursor: [segundo, x%, y%, clicando]
// o "+" da barra fica logo acima do canto do canvas: o cursor encosta no topo e clica
const CURSOR = {
  d: [[0, 60, 70], [1, 1.6, 0.8], [1.3, 1.6, 0.8, 1], [2.4, 43.5, 36], [2.8, 43.5, 36, 1], [4.8, 53, 71], [5.4, 53, 71, 1], [6.6, 30, 80], [7.5, 24.5, 49], [9.6, 36.5, 74], [11, 50, 97], [31, 70, 97], [33.2, 77, 64], [33.6, 77, 64, 1], [36, 99, 99]],
  c: [[0, 60, 70], [1, 4, 0.8], [1.3, 4, 0.8, 1], [2.4, 31, 34], [2.8, 31, 34, 1], [4.8, 57, 71], [5.4, 57, 71, 1], [6.6, 60, 40], [7.5, 50, 25], [9.6, 74, 31], [11, 90, 60], [31, 60, 80], [33.2, 14, 93], [33.6, 14, 93, 1], [36, 99, 99]],
};
const cursorAt = (t, key) => {
  const C = CURSOR[key], i = C.findIndex(([at]) => at > t); if (i === -1) return C[C.length - 1];
  if (i === 0) return C[0];
  const a = C[i - 1], b = C[i], k = (t - a[0]) / (b[0] - a[0]), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  return [t, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e, a[3] && t - a[0] < 0.35];
};

function useSize() {
  const ref = useRef(null), [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = ref.current; if (!el) return undefined; const ro = new ResizeObserver(([e]) => setS({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, s];
}
const port = (r, side) => { const [x, y, w, h] = r; return side === 'r' ? [x + w, y + h / 2] : side === 'l' ? [x, y + h / 2] : side === 't' ? [x + w / 2, y] : [x + w / 2, y + h]; };
const DIR = { r: [1, 0], l: [-1, 0], t: [0, -1], b: [0, 1] };
const bez = (a, b, c, d, k) => { const u = 1 - k; return [u * u * u * a[0] + 3 * u * u * k * b[0] + 3 * u * k * k * c[0] + k * k * k * d[0], u * u * u * a[1] + 3 * u * u * k * b[1] + 3 * u * k * k * c[1] + k * k * k * d[1]]; };

const stateOf = (n, t) => (n.born && t < n.born ? null : t >= n.to ? (n.name === 'revisor' ? (t < 34 ? 'wait' : 'ok') : 'ok') : t >= n.from ? 'work' : 'idle');

function Win({ n, px, t, compact }) {
  const st = stateOf(n, t); if (!st) return null;
  const [x, y, w, h] = px, rows = Math.max(1, Math.floor((h - 46) / 16.6)), tok = n.tok * Math.max(0, Math.min(1, (t - n.from) / (n.to - n.from)));
  return (
    <div className={`mc-win ${n.born && t - n.born < 0.7 ? 'mc-pop' : ''} ${st === 'wait' ? 'waiting' : ''}`} style={{ left: x, top: y, width: w, height: h }}>
      <div className="mc-wh"><Glyph state={st} size={11} /><Logo id={n.ai} size={12} /><span className="truncate font-semibold" style={{ color: 'var(--tx)' }}>{n.name}</span>{!compact && <Chip>{n.role}</Chip>}<span className="grow" /><span className="mono" style={{ color: 'var(--dim)' }}>{fmt(Math.max(0, Math.min(t, n.to) - n.from))}</span></div>
      <Cli script={n.script} t={t} rows={rows} flavor={n.flavor} thinking={st === 'work'} tokens={tok} />
      <div className="mc-wf"><Icon name="branch" className="size-3" /><span className="mono truncate">{n.branch}</span><span className="grow" />{!compact && <span className="truncate">{n.model}</span>}<span className="mono">{fmtTok(tok)}</span></div>
    </div>
  );
}

export default function MissaoCanvas({ t, compact }) {
  const [ref, { w: W, h: H }] = useSize(), key = compact ? 'c' : 'd';
  const rect = (id) => { const r = (WIN[id] ?? CARD[id])[key]; return [(r[0] / 100) * W, (r[1] / 100) * H, (r[2] / 100) * W, (r[3] / 100) * H]; };
  const dialog = t >= 1.3 && t < 6, pick = t >= 2.8, created = t >= 5.4;
  const name = typed('construtor-b', t, 3.2, 12);
  const [, cx, cy, click] = cursorAt(t, key);
  const gate = t >= 30.8 && t < 34, accepted = t >= 34, verifying = t >= 34.6 && t < 37, verified = t >= 37, shipped = t >= 37.8;
  const working = Object.values(WIN).filter((n) => stateOf(n, t) === 'work').length;
  const edgePath = (e) => {
    const sides = compact ? e.cp : e.p, a = port(rect(e.from), sides[0]), d = port(rect(e.to), sides[1]);
    const k = Math.max(24, Math.hypot(d[0] - a[0], d[1] - a[1]) * 0.42), [ux, uy] = DIR[sides[0]], [vx, vy] = DIR[sides[1]];
    return [a, [a[0] + ux * k, a[1] + uy * k], [d[0] + vx * k, d[1] + vy * k], d];
  };
  const drag = t >= 7.5 && t < 9.6; // a linha seguindo o cursor, do Maestro até a janela nova
  const flash = t >= 9.6 && t < 10.6;
  return (
    <AppWindow compact={compact} active="missoes" height={compact ? 640 : 660} badge={working}
      sessions={[['claude', 'Missão: cupom', shipped ? 'ok' : 'work', 'agora']]}
      tabs={[[null, 'Missão: cupom no checkout', true], [null, '+', false]]}
      top={<>
        <span className="mc-tool" title="Novo terminal" style={dialog ? { background: 'var(--raise)', color: 'var(--tx)' } : undefined}><Icon name="plus" className="size-3.5" /></span>
        <span className="mc-tool" title="Ligar"><Icon name="route" className="size-3.5" /></span>
        <span className="mc-tool" title="Ajustar à tela"><Icon name="refresh" className="size-3.5" /></span>
        <span className="mx-1 h-4 w-px" style={{ background: 'var(--line2)' }} />
        <b>loja-api</b>{!compact && <span>Missão em canvas</span>}<span className="grow" />
        {!compact && <><span>{[stateOf(WIN.a, t) === 'ok', stateOf(WIN.b, t) === 'ok', accepted, shipped].filter(Boolean).length} de 4 etapas</span><Chip>2 em paralelo</Chip></>}
        <Chip tone={shipped ? 'ok' : gate ? 'wait' : 'work'}>{shipped ? 'integrada' : gate ? 'aguardando você' : 'executando'}</Chip>
      </>}
      status={<StatusBar compact={compact} running={working} used={Object.values(WIN).filter((n) => stateOf(n, t)).length} limits={[['claude', 'janela de 5 h', 9, 57, '9% 3h 50m · 57% 4d 15h'], ['codex', '', 13, 31, '13% 3h 10m · 31% 5d'], ['gemini', '', 6, 0, '6% hoje']].slice(0, compact ? 1 : 3)} />}>
      <div ref={ref} className="mc-canvas">
        {W > 0 && (
          <>
            <svg className="absolute inset-0" width={W} height={H} aria-hidden="true">
              {EDGES.map((e) => {
                if (t < e.made || (e.from === 'b' || e.to === 'b') && t < WIN.b.born) return null;
                const [a, b, c, d] = edgePath(e), active = t >= e.go[0] && t < e.go[1] + 0.6, done = t >= e.go[1] + 0.6;
                return <path key={e.id} d={`M${a} C${b} ${c} ${d}`} fill="none" stroke={active ? (e.ok ? '#6fd39a' : '#9fb6ff') : done ? (e.ok ? '#3f7a58' : '#4b5a7d') : '#3a3d43'} strokeWidth={active ? 1.8 : 1.4} strokeDasharray="5 6" className={active ? 'mc-dash' : ''} style={e.id === 'mb' && flash ? { stroke: '#e3b341', strokeWidth: 2 } : undefined} />;
              })}
              {drag && (() => { const a = port(rect('m'), compact ? 'b' : 'r'), d = [(cx / 100) * W, (cy / 100) * H]; return <path d={`M${a} C${a[0] + 60},${a[1]} ${d[0] - 60},${d[1]} ${d}`} fill="none" stroke="#e3b341" strokeWidth="1.6" strokeDasharray="5 6" />; })()}
            </svg>
            {Object.entries(WIN).map(([id, n]) => <Win key={id} n={n} px={rect(id)} t={t} compact={compact} />)}
            {/* decisão sua: o revisor parou sem confirmar */}
            {(() => { const [x, y, w, h] = rect('gate'); return (
              <div className={`mc-card ${gate ? 'wait' : ''}`} style={{ left: x, top: y, width: w, height: h }}>
                <div className="flex items-center gap-1.5 font-semibold"><Glyph state={accepted ? 'ok' : gate ? 'wait' : 'idle'} size={11} />Decisão sua</div>
                <div className="mt-1 truncate" style={{ color: gate ? 'var(--wait)' : 'var(--dim)', fontSize: 10.5 }}>{accepted ? 'Aceita como concluída' : gate ? 'O revisor parou sem confirmar que terminou.' : 'quando um agente parar sem confirmar'}</div>
                {!compact && <div className="mt-1.5 flex flex-wrap gap-1">{gate ? <><Btn>Recusar</Btn><Btn>Pedir para continuar</Btn><Btn pri press={t > 33.6 && t < 34}>Aceitar como concluída</Btn></> : null}</div>}
                {compact && gate && <div className="mt-1"><Btn pri press={t > 33.6 && t < 34}>Aceitar</Btn></div>}
              </div>); })()}
            {(() => { const [x, y, w, h] = rect('verify'); return (
              <div className="mc-card" style={{ left: x, top: y, width: w, height: h }}>
                <div className="flex items-center gap-1.5 font-semibold"><Glyph state={verified ? 'ok' : verifying ? 'work' : 'idle'} size={11} />Verificação</div>
                <div className="mono mt-1 truncate" style={{ color: 'var(--tx2)', fontSize: 10.5 }}>npm test</div>
                <div className="mt-0.5 truncate" style={{ color: verified ? 'var(--ok)' : verifying ? 'var(--work)' : 'var(--dim)', fontSize: 10.5 }}>{verified ? 'passou · 23 testes' : verifying ? `${spin(t)} rodando…` : 'antes de integrar'}</div>
              </div>); })()}
            {(() => { const [x, y, w, h] = rect('ship'); return (
              <div className={`mc-card ${shipped ? 'ok' : ''}`} style={{ left: x, top: y, width: w, height: h }}>
                <div className="flex items-center gap-1.5 font-semibold"><Glyph state={shipped ? 'ok' : verified ? 'work' : 'idle'} size={11} />Entrega</div>
                <div className="mt-1 truncate" style={{ color: shipped ? 'var(--ok)' : 'var(--dim)', fontSize: 10.5 }}>{shipped ? 'integrada na main' : verified ? 'integrando…' : 'Pronta para integrar'}</div>
                {shipped && <div className="mt-0.5 truncate" style={{ color: 'var(--dim)', fontSize: 10.5 }}>sem conflito</div>}
              </div>); })()}
            {/* rótulos no meio das linhas e o pulso correndo */}
            {EDGES.map((e) => {
              if (t < e.made || (e.from === 'b' || e.to === 'b') && t < WIN.b.born) return null;
              const pts = edgePath(e), active = t >= e.go[0] && t < e.go[1], k = Math.min(1, (t - e.go[0]) / (e.go[1] - e.go[0]));
              const mid = bez(...pts, 0.5), dot = active ? bez(...pts, k) : null, showLabel = e.label && !compact && t >= e.go[0] - 3 && t < e.go[1] + 4;
              return (
                <React.Fragment key={e.id}>
                  {showLabel && <span className="mc-lbl" style={{ left: mid[0], top: mid[1], color: e.ok ? '#8fe0b2' : '#b7c7ff' }}>{e.label}</span>}
                  {dot && <i className="mc-pulse" style={{ left: dot[0], top: dot[1], background: e.ok ? '#6fd39a' : '#9fb6ff', boxShadow: `0 0 10px ${e.ok ? '#6fd39a' : '#9fb6ff'}` }} />}
                </React.Fragment>
              );
            })}
            {flash && (() => { const p = port(rect('b'), compact ? 't' : 'l'); return <span className="mc-lbl fw-in" style={{ left: p[0], top: p[1] - 16, color: 'var(--work)' }}>conexão criada</span>; })()}
            {/* diálogo "Novo terminal" */}
            {dialog && (
              <div className="mc-scrim">
                <div className="mc-dlg fw-in">
                  <div className="text-center text-[13px] font-semibold" style={{ color: 'var(--tx)' }}>Novo terminal</div>
                  <div className="mt-2 text-[10.5px]" style={{ color: 'var(--dim)' }}>Início rápido</div>
                  <div className="mt-1 grid grid-cols-5 gap-1">
                    {[['claude', 'Claude Code'], ['codex', 'Codex'], ['gemini', 'Gemini CLI'], ['opencode', 'OpenCode'], [null, 'Terminal']].map(([ai, label]) => (
                      <div key={label} className={`mc-qs ${pick && ai === 'codex' ? 'on' : ''}`}>{ai ? <Logo id={ai} size={16} /> : <span className="mono text-[12px]">&gt;_</span>}<span className="truncate">{label}</span></div>
                    ))}
                  </div>
                  <div className="mx-auto mt-2.5 flex w-max gap-0.5 rounded-md p-0.5" style={{ background: 'var(--raise)' }}><span className="rounded px-2.5 py-0.5" style={{ background: '#ecebe6', color: '#111', fontWeight: 600 }}>Detalhes</span><span className="px-2.5 py-0.5" style={{ color: 'var(--dim)' }}>Aparência</span></div>
                  <div className="mt-2 grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
                    <span style={{ color: 'var(--dim)' }}>Nome</span><span className="mono truncate rounded-md px-2 py-0.5" style={{ border: '1px solid #9fb6ff88', color: 'var(--tx)' }}>{pick ? name : ''}<span style={{ animation: 'blink 1s steps(1) infinite' }}>▍</span></span>
                    <span style={{ color: 'var(--dim)' }}>Papel</span><span className="truncate">{pick ? 'Construtor' : '—'}</span>
                    <span style={{ color: 'var(--dim)' }}>Modelo</span><span className="truncate">{pick ? 'automático · Médio' : '—'}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5" style={{ color: 'var(--tx2)' }}><span className="grid size-3.5 place-items-center rounded-[3px]" style={{ background: '#5b8cff', color: '#fff', fontSize: 9 }}>✓</span>Cópia isolada do código (worktree)</div>
                  <div className="mt-3 flex justify-center gap-2"><Btn>Cancelar</Btn><Btn pri press={created}>Criar</Btn></div>
                </div>
              </div>
            )}
            {t < 36 && <svg className="mc-cursor" style={{ left: (cx / 100) * W, top: (cy / 100) * H, transform: click ? 'scale(.86)' : undefined }} width="16" height="20" viewBox="0 0 16 20" aria-hidden="true"><path d="M1 1v15.5l4.2-4 2.9 6.6 2.4-1-2.9-6.5h5.8z" fill="#f1f0ec" stroke="#0b0b0c" strokeWidth="1.2" strokeLinejoin="round" /></svg>}
          </>
        )}
      </div>
    </AppWindow>
  );
}
