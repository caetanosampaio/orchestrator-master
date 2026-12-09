import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, Btn, Stack, StatusBar, EFFORT } from '../parts.jsx';
import { fmt, between, typed, spin } from '../clock.js';
import { TASKS } from '../harnessData.js';

export const DURATION = 58, END = 55;
const ASK = 'Adicione cupom de desconto no checkout, com testes e revisão.';
// Tarefas que o Maestro envia: tipos e rotas REAIS de server/harness.js (padrão de fábrica).
const SEND = [['new-feature', 'Dashboard do cupom', 18, 33], ['write-tests', 'Testes do cupom', 18, 41], ['review-code', 'Revisão do cupom', 18, 49], ['docs', 'Docs do checkout', 18, 36]].map(([id, title, from, to]) => ({ ...TASKS[id], title, from, to }));
const REPORT = ['construtor-a1 concluiu: cupom criado, 9 testes passando.', 'docs concluiu: README do checkout atualizado.', 'construtor-a2 concluiu: 14 testes, todos passando.', 'revisor concluiu: 0 bloqueadores, 1 sugestão.'];

const Row = ({ children, dim }) => <div className="fw-in mb-3 flex items-center gap-2" style={{ color: dim ? 'var(--dim)' : 'var(--tx2)' }}>{children}</div>;

/** Cena 2: o Maestro no chat. Pedido, plano, "Rodou 3 comandos", aprovação das tarefas (tipo, IA, modelo, esforço), espera pelos 4 agentes e o resumo. */
export default function MaestroChat({ t, compact }) {
  const wait = between(t, 18, 50), approved = t >= 14.5, working = SEND.filter((s) => t >= s.from && t < s.to).length;
  const doneN = SEND.filter((s) => t >= s.to).length, reports = [34, 37, 42, 49].filter((x) => t >= x).length;
  const cmds = t >= 8.5 ? 3 : t >= 7.4 ? 2 : t >= 6.4 ? 1 : 0;
  const right = (
    <div className="px-2.5 py-2">
      <div className="mb-2 flex items-center gap-2" style={{ color: 'var(--dim)' }}>EQUIPE <b style={{ color: 'var(--tx)' }}>{approved ? 4 : 0}</b></div>
      {!approved && <div style={{ color: 'var(--dim)' }}>Nenhum agente ainda.</div>}
      {approved && SEND.map((s) => {
        const st = t < s.from ? 'wait' : t < s.to ? 'work' : 'ok', secs = Math.max(0, Math.min(t, s.to) - s.from);
        return <div key={s.id} className="mb-2"><div className="flex items-center gap-1.5"><Glyph state={st} size={11} /><Logo id={s.provider} size={12} /><span className="truncate font-medium">{s.title}</span></div>
          <div className="flex gap-1.5 pl-[18px]" style={{ fontSize: 10.5, color: st === 'ok' ? 'var(--ok)' : 'var(--dim)' }}><span>{st === 'wait' ? 'aguardando envio' : st === 'work' ? 'executando' : 'concluído · report_done'}</span><span className="grow" /><span className="mono">{fmt(secs)}</span></div></div>;
      })}
    </div>
  );
  return (
    <AppWindow compact={compact} active="terminais" badge={working} sessions={[['claude', 'Cupom no checkout', wait ? 'work' : t > 50 ? 'ok' : 'wait', 'agora']]}
      tabs={[['claude', 'Cupom no checkout', true], [null, '+', false]]}
      top={<><b>loja-api</b><span>~/dev/loja-api</span><span className="grow" /><span>Worktree</span><Chip tone="ok">ligado</Chip><span>Maestro</span><Chip>aprovando</Chip></>}
      right={right} rightTitle="Equipe"
      status={<StatusBar compact={compact} running={working} used={approved ? 5 : 1} limits={[['claude', 'janela de 5 h', 6, 57, '6% 4h 12m · 57% 4d 15h']]} />}>
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1 overflow-hidden px-4 pt-3 sm:px-6" style={{ maskImage: 'linear-gradient(to bottom, transparent, #000 6%)' }}>
          <div className="flex h-full flex-col justify-end">
            <div className="mb-3 ml-auto max-w-[88%] rounded-2xl px-3 py-2" style={{ background: 'var(--raise)' }}>{typed(ASK, t, 0.6, 30)}{t < 2.7 && <span className="fw-in">▍</span>}</div>
            {t >= 3.2 && <Row><span style={{ color: 'var(--tx)' }}>Vou olhar o checkout e dividir em 4 partes: o cupom, os testes, a revisão e a documentação.</span></Row>}
            {cmds > 0 && <Row dim><Glyph state={cmds === 3 && t >= 9 ? 'ok' : 'work'} size={11} />Rodou {cmds} {cmds === 1 ? 'comando' : 'comandos'} ›</Row>}
            {t >= 9.5 && (
              <div className="fw-in fw-card mb-3 p-2.5">
                <div className="mb-1.5 flex items-center gap-2 font-semibold"><Glyph state={approved ? 'ok' : 'wait'} size={11} />{approved ? 'Tarefas enviadas' : 'Enviar 4 tarefas aos agentes?'}</div>
                {SEND.map((s) => (
                  <div key={s.id} className="flex items-center gap-2 py-[3px]" style={{ borderTop: '1px solid var(--line)' }}>
                    <Logo id={s.provider} size={13} /><span className="min-w-0 flex-1 truncate">{s.label}</span>
                    {!compact && <span className="mono truncate" style={{ color: 'var(--dim)', maxWidth: 70 }}>{s.id}</span>}
                    <span style={{ color: 'var(--tx2)' }}>{s.modelLabel}</span><span style={{ color: 'var(--dim)' }}>{EFFORT[s.effort][0]}</span>
                  </div>
                ))}
                {!approved && <div className="mt-2 flex justify-end gap-2"><Btn>Negar</Btn><Btn pri press={t > 14 && t < 14.5}>Permitir</Btn></div>}
              </div>
            )}
            {wait && (
              <div className="fw-in mb-3 flex items-center gap-2.5 rounded-lg px-2.5 py-1.5" style={{ border: '1px solid var(--line)' }}>
                <Stack ids={['claude', 'codex', 'claude', 'claude']} /><span><b>{4 - doneN} {4 - doneN === 1 ? 'agente' : 'agentes'}</b> <span style={{ color: 'var(--work)' }}>{working} trabalhando</span></span>
                <span className="grow" /><span style={{ color: 'var(--dim)' }}>{spin(t)} Aguardando</span><Btn>Parar</Btn>
              </div>
            )}
            {REPORT.slice(0, reports).map((r) => <Row key={r}><Glyph state="ok" size={11} /><span style={{ color: 'var(--tx2)' }}>{r}</span></Row>)}
            {t >= 51 && <div className="fw-in mb-2" style={{ color: 'var(--tx)' }}>Pronto. As 4 entregas estão em branches separadas, testadas e revisadas. Quando quiser, você integra.</div>}
          </div>
        </div>
        <div className="mx-3 mb-3 rounded-xl p-2.5 sm:mx-6" style={{ border: '1px solid var(--line2)', background: 'var(--card)' }}>
          <div style={{ color: 'var(--dim)' }}>Escreva para o agente…</div>
          <div className="mt-2 flex items-center gap-2"><Chip><Logo id="claude" size={11} />Claude Code</Chip><Chip>Opus 5.5 ⌄</Chip>{!compact && <Chip>Esforço Alto ⌄</Chip>}<span className="grow" /><span className="grid size-5 place-items-center rounded-full" style={{ background: '#ecebe6', color: '#111' }}>↑</span></div>
        </div>
      </div>
    </AppWindow>
  );
}
