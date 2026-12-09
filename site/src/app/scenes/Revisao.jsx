import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, Btn, StatusBar } from '../parts.jsx';
import { Cli, Pane } from '../cli.jsx';


export const DURATION = 34, END = 30;

/*
 * Cena 3: cópia isolada (worktree do git), o diff da branch, a revisão por outra IA e a integração.
 * Rótulos do painel de worktree do app (client/src/components/WorktreePanel.jsx): "Este worktree tem trabalho que não está na branch de destino",
 * "Registrar snapshot", "Checar integração", "Integração checada (nada foi alterado).", "Integrar à branch de destino", "Integração concluída.".
 * Arquivos, branch, commits e números são fictícios.
 */
const FILE1 = [
  ['hunk', '@@ -39,6 +39,9 @@ export function total(itens: Item[], cupom?: Cupom)'],
  ['ctx', 39, ''], ['ctx', 40, '/** Total do pedido, com o cupom aplicado se ainda valer. */'],
  ['ctx', 41, 'export function total(itens: Item[], cupom?: Cupom) {'],
  ['del', 42, '  return soma(itens);'],
  ['add', 42, '  const bruto = soma(itens);'],
  ['add', 43, '  if (!cupom || expirou(cupom)) return bruto;'],
  ['add', 44, '  return aplicaDesconto(bruto, cupom.pct);'],
  ['ctx', 45, '}'],
];
const FILE2 = [
  ['hunk', '@@ -0,0 +1,38 @@'],
  ['add', 1, "import { total } from '../src/checkout/total';"],
  ['add', 2, ''],
  ['add', 3, "describe('cupom', () => {"],
  ['add', 4, "  it('aplica 10% no total', () => {"],
  ['add', 5, '    expect(total(itens, dez)).toBe(108);'],
];
const REVIEW = [
  [0.4, ['dim', 'tarefa task_80a4 · Revisar o trabalho de outro']],
  [1.2, ['tool', 'Ran', 'git diff main...forge/cupom-a1 --stat']],
  [2.2, ['res', '2 files changed, 41 insertions(+), 1 deletion(-)']],
  [3, ['tool', 'Read', 'src/checkout/total.ts']], [3.8, ['res', '86 linhas']],
  [4.6, ['tool', 'Ran', 'npm test -- checkout']], [6.4, ['ok', '✓ 9 passed']],
  [7.6, ['say', 'Sugestão na linha 44: validar pct entre 0 e 100.']],
  [9.6, ['say', 'Sem bloqueadores.']],
  [11, ['done', '0 bloqueadores, 1 sugestão']],
];

function Diff({ rows, note, t }) {
  return rows.map(([k, n, c], i) => k === 'hunk'
    ? <div key={i} className="dv-hunk">{n}</div>
    : (
      <React.Fragment key={i}>
        <div className={`dv-row ${k}`}><span className="n">{n}</span><span className="s">{k === 'add' ? '+' : k === 'del' ? '−' : ''}</span><span className="c">{c}</span></div>
        {note && k === 'add' && n === 44 && t >= 7.6 && (
          <div className="dv-note fw-in"><div className="mb-0.5 flex items-center gap-1.5"><Logo id="codex" size={12} /><b style={{ color: 'var(--tx)' }}>revisor</b><span style={{ color: 'var(--dim)' }}>· Codex · sugestão</span></div>Validar <span className="mono">cupom.pct</span> entre 0 e 100 antes de aplicar o desconto.</div>
        )}
      </React.Fragment>
    ));
}

export default function Revisao({ t, compact }) {
  const reviewing = t < 11, checked = t >= 16, merged = t >= 21.5;
  const msg = merged ? 'Integração concluída.' : checked ? 'Integração checada (nada foi alterado).' : null;
  const wt = (
    <div className="px-3 py-2.5" style={{ fontSize: 11.5 }}>
      <div className="flex items-center gap-1.5 font-semibold"><Glyph state={merged ? 'ok' : 'idle'} size={12} /><span className="mono truncate">forge/cupom-a1</span></div>
      <div className="mt-0.5 truncate" style={{ color: 'var(--dim)', fontSize: 10.5 }}>base main · ponta 4e1b9c2{merged ? ' · integrado em 9d03f7a' : ''}</div>
      <div className="mono mt-0.5 truncate" style={{ color: 'var(--dim)', fontSize: 10 }}>~/dev/loja-api.orch-worktrees/wt_4e1b</div>
      {[['terminal', 'construtor-a1 · Claude'], ['alterações', '2 arquivos · +41 −1'], ['commits', '2 à frente da main'], ['conflitos', checked ? 'nenhum' : '—'], ['revisão', reviewing ? 'em andamento' : '0 bloqueadores']].map(([k, v]) => (
        <div key={k} className="mt-1.5 flex justify-between gap-2"><span style={{ color: 'var(--dim)' }}>{k}</span><span className="truncate text-right" style={{ color: k === 'revisão' && !reviewing ? 'var(--ok)' : 'var(--tx2)' }}>{v}</span></div>
      ))}
      {!merged && <div className="mt-3 rounded-md px-2 py-1.5" style={{ border: '1px solid #e3b34155', color: 'var(--work)', fontSize: 10.5 }}>Este worktree tem trabalho que não está na branch de destino</div>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Btn press={t > 14.6 && t < 15}>Checar integração</Btn>
        <Btn>Registrar snapshot</Btn>
        {checked && !merged && <Btn pri press={t > 20.6 && t < 21}>Integrar à branch de destino</Btn>}
      </div>
      {msg && <div key={msg} className="fw-in mt-2.5 flex items-center gap-1.5" style={{ color: 'var(--ok)' }}><Glyph state="ok" size={11} />{msg}</div>}
    </div>
  );
  return (
    <AppWindow compact={compact} active="terminais" sessions={[['claude', 'Cupom no checkout', merged ? 'ok' : 'work', 'agora']]}
      tabs={[['claude', 'Cupom no checkout', true], [null, '+', false]]}
      top={<><b>loja-api</b><span>/</span><span className="mono">forge/cupom-a1</span><span className="grow" /><Chip tone="ok">+41</Chip><Chip tone="err">−1</Chip>{!compact && <><span>Worktree</span><Chip tone="ok">ligado</Chip></>}</>}
      right={wt} rightTitle="Worktrees" rightIcon="branch"
      status={<StatusBar compact={compact} running={reviewing ? 1 : 0} used={4} limits={[['claude', 'janela de 5 h', 11, 57, '11% 3h 40m · 57% 4d 15h'], ['codex', '', 14, 31, '14% 3h 02m · 31% 5d']].slice(0, compact ? 1 : 2)} />}>
      <div className="flex h-full flex-col">
        <div className="dv min-h-0 flex-1 overflow-hidden">
          <div className="dv-file"><span style={{ color: 'var(--tx)' }}>src/checkout/total.ts</span><span className="grow" /><span style={{ color: '#6fd39a' }}>+3</span><span style={{ color: '#f28b8b' }}>−1</span></div>
          <Diff rows={FILE1} note t={t} />
          <div className="dv-file" style={{ borderTop: '1px solid var(--line)' }}><span style={{ color: 'var(--tx)' }}>tests/total.test.ts</span><Chip>novo</Chip><span className="grow" /><span style={{ color: '#6fd39a' }}>+38</span></div>
          <Diff rows={FILE2} t={t} />
        </div>
        <div style={{ height: compact ? 170 : 196, borderTop: '1px solid var(--line2)' }} className="flex flex-none flex-col">
          <Pane ai="codex" title="revisor" role="reviewer" model="Codex · automático · Médio · outra IA" branch="forge/cupom-a1" state={reviewing ? 'work' : 'ok'} secs={Math.min(t, 11)} tokens={Math.min(1, t / 11) * 11800}>
            <Cli script={REVIEW} t={t} rows={compact ? 7 : 8} flavor="codex" thinking={reviewing} tokens={Math.min(1, t / 11) * 11800} />
          </Pane>
        </div>
        {compact && <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5" style={{ borderTop: '1px solid var(--line)' }}>{checked && !merged ? <Btn pri press={t > 20.6 && t < 21}>Integrar à branch de destino</Btn> : <Btn press={t > 14.6 && t < 15}>Checar integração</Btn>}{msg && <span className="truncate" style={{ color: 'var(--ok)' }}>{msg}</span>}</div>}
      </div>
    </AppWindow>
  );
}

