import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, StatusBar } from '../parts.jsx';
import { fmt, fmtTok } from '../clock.js';
import { Cli, Pane } from '../cli.jsx';

export const DURATION = 40, END = 37;

/*
 * Cena 1: seis terminais em paralelo, cada um com a saída da sua CLI. Roteiro determinístico em segundos.
 * Rótulos do app: papéis (server/terminals.js), estados (client/src/maestro-view.js), ferramentas MCP do Maestro (server/maestro.js), tipos de tarefa (server/harness.js).
 * Nomes de arquivo, branches, números e tempos são fictícios.
 */
const MAESTRO = [
  [-1, ['box', '✻ Claude Code']], [-1, ['dim', '  cwd: ~/dev/loja-api']], [-1, ['dim', '']],
  [0, ['cmd', 'Adicione cupom de desconto no checkout, com testes e revisão.']],
  [1.2, ['say', 'Vou ler o checkout e dividir em 5 tarefas.']],
  [2.2, ['tool', 'forge · list_routes (MCP)', '']], [3, ['res', '16 tipos de tarefa · 5 grupos']],
  [3.6, ['tool', 'forge · list_panes (MCP)', '']], [4.3, ['res', '5 terminais · 2 construtores, revisor, batedor, docs']],
  [5, ['tool', 'forge · send_task (MCP)', 'construtor-a1, new-feature']], [6.4, ['res', 'aprovada por você · entregue']],
  [6.8, ['tool', 'forge · send_task (MCP)', 'construtor-a2, write-tests']], [7.6, ['res', 'aprovada por você · entregue']],
  [8, ['tool', 'forge · send_task (MCP)', 'batedor, map-risks']], [8.7, ['res', 'aprovada por você · entregue']],
  [9.1, ['tool', 'forge · send_task (MCP)', 'docs, docs']], [9.8, ['res', 'aprovada por você · entregue']],
  [16, ['dim', '  ↳ batedor concluiu: 3 riscos mapeados']],
  [25, ['dim', '  ↳ construtor-a1 concluiu: 9 testes passando']],
  [26, ['tool', 'forge · send_task (MCP)', 'revisor, review-code']], [26.8, ['res', 'aprovada por você · entregue']],
  [31, ['dim', '  ↳ construtor-a2 concluiu: 14 testes passando']],
  [35, ['dim', '  ↳ revisor concluiu: 0 bloqueadores, 1 sugestão']],
  [35.8, ['say', 'Pronto: cupom, testes e revisão em branches separadas.']],
];
const A1 = [
  [-1, ['box', '✻ Claude Code']], [-1, ['dim', '  cwd: …/wt_4e1b']], [-1, ['dim', '']],
  [-1, ['dim', 'aguardando tarefa do Maestro']],
  [7, ['dim', 'tarefa task_7f2c · Fazer uma parte nova']],
  [7.8, ['tool', 'Read', 'src/checkout/total.ts']], [8.6, ['res', 'Read 84 lines']],
  [9.4, ['tool', 'Read', 'src/checkout/tipos.ts']], [10, ['res', 'Read 31 lines']],
  [11, ['tool', 'Edit', 'src/checkout/total.ts']], [12.2, ['res', 'Updated with 3 additions and 1 removal']],
  [12.4, ['ctx', 41, 'export function total(itens: Item[], cupom?: Cupom) {']],
  [12.5, ['del', 42, '  return soma(itens);']],
  [12.6, ['add', 42, '  const bruto = soma(itens);']],
  [12.7, ['add', 43, '  if (!cupom || expirou(cupom)) return bruto;']],
  [12.8, ['add', 44, '  return aplicaDesconto(bruto, cupom.pct);']],
  [14, ['tool', 'Bash', 'npm test -- checkout']],
  [15, ['bar', 'checkout · 4/9', 44]], [17, ['bar', 'checkout · 7/9', 78]], [19, ['bar', 'checkout · 9/9', 100]],
  [19.6, ['ok', '✓ 9 passed (1,8 s)']],
  [21, ['tool', 'Bash', 'git commit -m "feat: cupom no checkout"']], [22, ['res', '[forge/cupom-a1 4e1b9c2] 3 files changed']],
  [24.4, ['done', 'cupom criado, 9 testes passando']],
];
const A2 = [
  [-1, ['dim', '>_ OpenAI Codex']], [-1, ['dim', '   modelo: automático · esforço: médio']], [-1, ['dim', '   diretório: …/wt_7f31']], [-1, ['dim', '']], [-1, ['dim', 'aguardando tarefa do Maestro']],
  [8, ['dim', 'tarefa task_7f31 · Escrever testes']],
  [9, ['tool', 'Read', 'src/checkout/total.ts']], [9.8, ['res', 'Read 84 lines']],
  [11, ['say', 'Vou cobrir cupom expirado, 100% e arredondamento.']],
  [13, ['tool', 'Edit', 'tests/cupom.test.ts']], [14.4, ['res', 'Added 46 lines']],
  [14.6, ['add', 12, "it('ignora cupom expirado', () => {"]],
  [14.7, ['add', 13, '  expect(total(itens, vencido)).toBe(120);']],
  [14.8, ['add', 14, '});']],
  [16, ['tool', 'Ran', 'npm test -- cupom']],
  [17, ['fail', '✗ arredonda para 2 casas  (esperado 89.1, veio 89.1000001)']],
  [19, ['tool', 'Edit', 'tests/cupom.test.ts']], [20, ['res', 'toBeCloseTo(89.1, 2)']],
  [22, ['tool', 'Ran', 'npm test -- cupom']], [23.5, ['bar', 'cupom · 14/14', 100]],
  [24, ['ok', '✓ 14 passed']],
  [30.6, ['done', '14 testes, todos passando']],
];
const REV = [
  [-1, ['box', '✻ Claude Code']], [-1, ['dim', '  cwd: …/wt_4e1b']], [-1, ['dim', '']],
  [-1, ['dim', 'aguardando tarefa do Maestro']],
  [26.8, ['dim', 'tarefa task_80a4 · Revisar o trabalho de outro']],
  [27.4, ['tool', 'Bash', 'git diff main...forge/cupom-a1 --stat']],
  [28.2, ['res', 'src/checkout/total.ts  | 4 +++-']],
  [28.3, ['res', 'tests/total.test.ts    | 38 ++++++++']],
  [29, ['tool', 'Read', 'src/checkout/total.ts']], [29.8, ['res', 'Read 86 lines']],
  [31, ['say', 'Sem bloqueadores. 1 sugestão: validar pct entre 0 e 100.']],
  [34.6, ['done', '0 bloqueadores, 1 sugestão']],
];
const SCOUT = [
  [-1, ['box', '✻ Claude Code']], [-1, ['dim', '  cwd: ~/dev/loja-api']], [-1, ['dim', '']],
  [-1, ['dim', 'aguardando tarefa do Maestro']],
  [8.7, ['dim', 'tarefa task_7f39 · Mapear os riscos de uma mudança']],
  [9.4, ['tool', 'Grep', '"total(" in src/']], [10.2, ['res', 'Found 7 matches in 4 files']],
  [11, ['tool', 'Read', 'src/pedidos/fechar.ts']], [11.6, ['res', 'Read 120 lines']],
  [12.4, ['tool', 'Read', 'src/api/rotas/carrinho.ts']], [13, ['res', 'Read 64 lines']],
  [14, ['warn', '! fechar.ts chama total() sem cupom: ok']],
  [14.4, ['warn', '! carrinho.ts guarda o total em cache']],
  [15.6, ['done', '3 riscos mapeados']],
];
const DOCS = [
  [-1, ['box', '  ✦ Gemini CLI']], [-1, ['dim', '   diretório: …/wt_9a02']], [-1, ['dim', '']], [-1, ['dim', 'terminal conectado ao Maestro']],
  [9, ['dim', 'tarefa task_7f3d · Documentar']],
  [10, ['tool', 'ReadFile', 'docs/checkout.md']], [11, ['res', '62 linhas']],
  [12.5, ['tool', 'Shell', 'npm run docs:check']],
  [18.5, ['ok', '✓ links e exemplos conferidos']],
  [20, ['tool', 'Edit', 'docs/checkout.md']], [21, ['res', '+ seção "Cupons"']],
  [21.2, ['add', 58, '## Cupons de desconto']],
  [21.3, ['add', 59, 'Um cupom vale até a data de validade.']],
];

const ASK_AT = [13.2, 17.4]; // o pedido de permissão do terminal do Gemini fica na tela enquanto você não libera
const PANES = [
  { id: 'm', ai: 'claude', title: 'maestro', role: 'maestro', model: 'Opus 5.5 · Alto', branch: 'main', script: MAESTRO, from: 0, to: 36.5, tok: 9400 },
  { id: 'a1', ai: 'claude', title: 'construtor-a1', role: 'builder', model: 'Sonnet · Médio', branch: 'forge/cupom-a1', script: A1, from: 7, to: 24.4, tok: 31200 },
  { id: 'a2', ai: 'codex', title: 'construtor-a2', role: 'builder', model: 'automático · Médio', branch: 'forge/testes-cupom', script: A2, from: 8, to: 30.6, tok: 22800, flavor: 'codex' },
  { id: 'r', ai: 'claude', title: 'revisor', role: 'reviewer', model: 'Sonnet · Médio', branch: 'forge/cupom-a1', script: REV, from: 26.8, to: 34.6, tok: 12700 },
  { id: 's', ai: 'claude', title: 'batedor', role: 'scout', model: 'Sonnet · Médio', branch: 'main', script: SCOUT, from: 8.7, to: 15.6, tok: 8100 },
  { id: 'd', ai: 'gemini', title: 'docs', role: 'builder', model: 'modelo padrão', branch: 'forge/docs-cupom', script: DOCS, from: 9.8, to: 22, tok: 6900, ask: { at: ASK_AT, cmd: 'npm run docs:check' } },
];

const stateOf = (p, t) => {
  if (p.ask && t >= p.ask.at[0] && t < p.ask.at[1]) return 'wait';
  if (t >= p.to) return 'ok';
  if (t >= p.from) return 'work';
  return 'idle';
};
const tokAt = (p, t) => p.tok * Math.max(0, Math.min(1, (t - p.from) / (p.to - p.from)));
const secsAt = (p, t) => Math.max(0, Math.min(t, p.to) - p.from) + 0;

export default function Terminais({ t, compact }) {
  const list = compact ? PANES.slice(0, 4) : PANES; // estreito: 4 panes em 2x2 (ou 2 empilhados abaixo de 640 px, por container query em appui.css)
  const st = PANES.map((p) => stateOf(p, t)), run = st.filter((s) => s === 'work').length, waiting = st.filter((s) => s === 'wait').length;
  const tok = PANES.reduce((a, p) => a + tokAt(p, t), 0);
  const right = (
    <div className="px-2.5 py-2">
      <div className="mb-2 flex items-center gap-2" style={{ color: 'var(--dim)' }}>EQUIPE <b style={{ color: 'var(--tx)' }}>{PANES.length}</b><span className="grow" />{waiting > 0 && <Chip tone="wait">{waiting} aguardando</Chip>}</div>
      {PANES.map((p, i) => {
        const s = st[i], label = s === 'work' ? 'executando' : s === 'wait' ? 'aguardando você' : s === 'ok' ? (p.id === 'm' ? 'concluído' : 'concluído · report_done') : 'parado';
        return (
          <div key={p.id} className={`mb-2 ${s === 'ok' && t - p.to < 1.4 ? 'fw-flash rounded-md' : ''}`}>
            <div className="flex items-center gap-1.5"><Glyph state={s} size={11} /><Logo id={p.ai} size={12} /><span className="truncate font-medium">{p.title}</span><span className="grow" /><span className="mono" style={{ color: 'var(--dim)' }}>{fmt(secsAt(p, t))}</span></div>
            <div className="flex gap-1.5 truncate pl-[18px]" style={{ color: s === 'wait' ? 'var(--wait)' : s === 'ok' ? 'var(--ok)' : 'var(--dim)', fontSize: 10.5 }}><span className="truncate">{label}</span><span className="grow" /><span className="mono">{fmtTok(tokAt(p, t))}</span></div>
          </div>
        );
      })}
      <div className="mt-3 border-t pt-2" style={{ borderColor: 'var(--line)', color: 'var(--dim)', fontSize: 10.5 }}>
        <div className="flex"><span>Tokens da equipe</span><span className="grow" /><span className="mono" style={{ color: 'var(--tx2)' }}>{fmtTok(tok)}</span></div>
        <div className="mt-1 flex"><span>Tarefas</span><span className="grow" /><span className="mono" style={{ color: 'var(--tx2)' }}>{PANES.filter((p, i) => p.id !== 'm' && st[i] === 'ok').length}/5</span></div>
      </div>
    </div>
  );
  return (
    <AppWindow compact={compact} active="terminais" badge={run} sessions={[['claude', 'Cupom no checkout', run ? 'work' : 'ok', 'agora'], ['codex', 'Testes do cupom', st[2] === 'ok' ? 'ok' : 'work', '2 min']]}
      tabs={[['claude', 'Cupom no checkout', true], ['codex', 'Testes do cupom', false], [null, '+', false]]}
      top={<><b>loja-api</b><span className="mono">~/dev/loja-api</span><span className="grow" /><span>Worktree</span><Chip tone="ok">ligado</Chip><span className="mono">{fmtTok(tok)} tok</span>{!compact && <><span>Maestro</span><Chip>aprovando</Chip></>}</>}
      right={right} rightTitle="Equipe"
      status={<StatusBar compact={compact} running={run} used={PANES.length} limits={[['claude', 'janela de 5 h', 4 + (t / 10 | 0), 57, `${4 + (t / 10 | 0)}% 4h 30m · 57% 4d 15h`], ['codex', '', 12, 31, '12% 3h 10m · 31% 5d'], ['gemini', '', 8, 0, '8% hoje']].slice(0, compact ? 1 : 3)} />}>
      <div className={`grid h-full ${compact ? 'cl-grid-c' : ''}`} style={compact ? undefined : { gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gridTemplateRows: 'repeat(2, minmax(0,1fr))' }}>
        {list.map((p) => {
          const s = stateOf(p, t);
          return (
            <Pane key={p.id} ai={p.ai} title={p.title} role={p.role} model={p.model} branch={p.branch} state={s} secs={secsAt(p, t)} tokens={tokAt(p, t)} focus={p.id === 'm'}>
              <Cli script={p.script} t={t} rows={compact ? 11 : 12} flavor={p.flavor} thinking={s === 'work'} tokens={tokAt(p, t)}
                ask={p.ask && (s === 'wait' || (t >= p.ask.at[1] && t < p.ask.at[1] + 0.8)) ? { cmd: p.ask.cmd, ok: t >= p.ask.at[1] } : null} />
            </Pane>
          );
        })}
      </div>
    </AppWindow>
  );
}
