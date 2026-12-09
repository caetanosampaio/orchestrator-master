import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, Btn, StatusBar, EFFORT } from '../parts.jsx';
import { fmt, between, spin } from '../clock.js';
import { TASKS } from '../harnessData.js';

export const DURATION = 64, END = 60;
// Etapas da missão: papel/IA/modelo/esforço vêm das rotas de fábrica (server/harness.js); as dependências, a verificação e a decisão humana são os recursos de Missões (FlowWorkflow, FlowHeader, FlowForm).
const STEPS = [
  { id: 's1', title: 'Mapear o checkout', task: 'map-code', role: 'Batedor', dep: [], a: 1, b: 9, phase: 0 },
  { id: 's2', title: 'Criar o cupom', task: 'new-feature', role: 'Construtor', dep: ['s1'], a: 10, b: 25, phase: 1, verify: true },
  { id: 's3', title: 'Escrever os testes', task: 'write-tests', role: 'Construtor', dep: ['s1'], a: 10, b: 22, phase: 1 },
  { id: 's4', title: 'Revisar as alterações', task: 'review-code', role: 'Revisor', dep: ['s2', 's3'], a: 30, b: 40, phase: 2, decide: true },
];
const phases = [[STEPS[0]], [STEPS[1], STEPS[2]], [STEPS[3]]];

function state(s, t) {
  if (t < s.a) return 'queue';
  if (s.verify && t >= s.b && t < s.b + 4) return 'verifying';
  if (s.decide && t >= s.b && t < 45) return 'waiting';
  return t < s.b ? 'running' : 'done';
}
const LABEL = { queue: 'aguardando', running: 'executando', verifying: 'verificando…', waiting: 'aguardando você', done: 'concluída' };
const G = { queue: 'idle', running: 'work', verifying: 'work', waiting: 'wait', done: 'ok' };
const TONE = { queue: '', running: 'work', verifying: 'work', waiting: 'wait', done: 'ok' };

function Node({ s, t, sel, compact }) {
  const st = state(s, t), k = TASKS[s.task];
  const badge = st === 'done' ? 'integrada' : null; // cada etapa concluída é integrada na branch da missão (selo por etapa, modo Git)
  return (
    <div className="fw-card relative min-w-0 flex-1 px-3 py-2.5" style={{ borderColor: st === 'waiting' ? '#f08c3a99' : sel ? 'var(--line2)' : undefined, maxWidth: 260, minWidth: compact ? 0 : 200 }}>
      <div className="flex items-center gap-1.5"><Glyph state={G[st]} size={12} /><span className="truncate font-semibold">{s.title}</span><span className="grow" />{badge && !compact && <Chip tone={badge === 'integrada' ? 'ok' : ''}>{badge}</Chip>}</div>
      <div className="mt-0.5 flex items-center gap-1.5 truncate" style={{ color: 'var(--dim)', fontSize: 10.5 }}><Logo id={k.provider} size={11} />{s.role} · {k.modelLabel} · {EFFORT[k.effort][0]}</div>
      {st === 'running' && <i className="absolute bottom-0 left-0 h-[2px]" style={{ width: `${Math.min(100, ((t - s.a) / (s.b - s.a)) * 100)}%`, background: 'var(--work)' }} />}
    </div>
  );
}
const Link = () => <div className="mx-auto h-6 w-px" style={{ background: 'var(--line2)' }} />;

/** Cena 3: missão em etapas. Dependências, ramos em paralelo, verificação, decisão humana (Aceitar/Continuar/Recusar) e entrega com integração. */
export default function Missoes({ t, compact }) {
  const sts = STEPS.map((s) => state(s, t)), doneN = sts.filter((x) => x === 'done').length; // só as etapas da definição: a Entrega é um nó à parte (flows-view: total = etapas da definição)
  const deliveryReady = t >= 45 && t < 51, integrating = t >= 51 && t < 54, delivered = t >= 54;
  const cur = [...STEPS].reverse().find((s) => t >= s.a) ?? STEPS[0];
  const pct = Math.round((doneN / STEPS.length) * 100);
  const ckState = t >= 25 ? 'passou' : t >= 22 ? 'rodando' : null;
  const right = (
    <div className="px-3 py-2.5" style={{ fontSize: 11.5 }}>
      <div className="mb-2 font-semibold">{cur.title}</div>
      {[['depende de', cur.dep.length ? cur.dep.map((d) => STEPS.find((x) => x.id === d).title).join(', ') : 'nada (pode começar já)'], ['agente', `${cur.role} · ${TASKS[cur.task].modelLabel}`], ['esforço', EFFORT[TASKS[cur.task].effort][0]], ['verificação', cur.verify ? 'npm test' : 'sem comando'], ['integração', cur.verify && state(cur, t) === 'done' ? 'integrada' : 'pendente'], ['conflitos', 'nenhum']].map(([k, v]) => (
        <div key={k} className="mb-1.5 flex justify-between gap-2"><span style={{ color: 'var(--dim)' }}>{k}</span><span className="truncate text-right" style={{ color: 'var(--tx2)' }}>{v}</span></div>
      ))}
      {t >= 25 && <div className="mono mt-3 rounded-md p-2" style={{ background: 'var(--card)', border: '1px solid var(--line)', fontSize: 10.5 }}><div style={{ color: 'var(--dim)' }}>alterações da etapa</div><div style={{ color: '#79d6a0' }}>+48 <span style={{ color: '#f28b8b' }}>−3</span> · 3 arquivos</div></div>}
    </div>
  );
  return (
    <AppWindow compact={compact} active="missoes" sessions={[['claude', 'Cupom no checkout', delivered ? 'ok' : 'work', 'missão']]}
      top={<><b>Missões</b><span>/</span><span>Cupom no checkout</span><span className="grow" /><Chip tone={delivered ? 'ok' : 'work'}>{delivered ? 'integrada' : 'executando'}</Chip><Chip>Agenda: seg 09:00</Chip></>}
      right={right} rightTitle="Etapa" rightIcon="flow"
      status={<StatusBar compact={compact} running={sts.filter((x) => x === 'running').length} used={sts.filter((x) => x === 'running').length + 1} limits={[['claude', 'janela de 5 h', 9, 57, '9% 3h 50m · 57% 4d 15h']]} />}>
      <div className="flex h-full flex-col px-4 py-3">
        <div className="mb-3 flex items-center gap-3"><span className="font-semibold">{doneN} de {STEPS.length} etapas</span><span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: '#2a2c2f' }}><i className="block h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--ok)', transition: 'width .6s' }} /></span><span className="mono" style={{ color: 'var(--dim)' }}>{fmt(Math.min(t, 59) * 2)}</span></div>
        <div className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden">
          {phases.map((ph, i) => (
            <React.Fragment key={i}>
              {i > 0 && <Link />}
              <div className="flex items-stretch gap-2.5"><span className="mono grid w-4 place-items-center" style={{ color: 'var(--dim)' }}>{i + 1}</span>{ph.map((s) => <Node key={s.id} s={s} t={t} sel={cur.id === s.id} compact={compact} />)}{ph.length === 1 && !compact && <span className="flex-1" />}</div>
              {ph[0].verify && ckState && <div className="fw-in my-1 ml-6 flex items-center gap-2" style={{ fontSize: 11, color: 'var(--dim)' }}>Verificação antes de integrar <span className="mono" style={{ color: 'var(--tx2)' }}>npm test</span><Chip tone={ckState === 'passou' ? 'ok' : 'work'}>{ckState === 'passou' ? 'passou' : `${spin(t)} verificando…`}</Chip></div>}
            </React.Fragment>
          ))}
          {sts[3] === 'waiting' && (
            <div className="fw-in mt-2 flex flex-wrap items-center gap-2 rounded-lg px-2.5 py-1.5" style={{ border: '1px solid #f08c3a66', background: '#2a2014' }}>
              <span style={{ color: 'var(--wait)' }}>O agente parou sem confirmar. Decida:</span><span className="grow" />
              <Btn>Recusar</Btn><Btn>Pedir para continuar</Btn><Btn pri press={t > 43 && t < 45}>Aceitar como concluída</Btn>
            </div>
          )}
          <Link />
          <div className="flex items-stretch gap-2.5"><span className="mono grid w-4 place-items-center" style={{ color: 'var(--dim)' }}>⚑</span>
            <div className="fw-card flex flex-1 flex-wrap items-center gap-2 px-3 py-2.5" style={{ maxWidth: 520, borderColor: deliveryReady ? '#f08c3a99' : undefined }}>
              <Glyph state={delivered ? 'ok' : integrating ? 'work' : deliveryReady ? 'wait' : 'idle'} size={12} /><span className="font-semibold">Entrega</span>
              <span style={{ color: 'var(--dim)' }}>{delivered ? 'integrada na main · sem conflito' : integrating ? 'integrando…' : deliveryReady ? 'pronta para integrar · sem conflitos' : 'aguardando as etapas'}</span>
              <span className="grow" />{deliveryReady && <Btn pri press={t > 50 && t < 51}>Confirmar a integração</Btn>}
            </div>
          </div>
        </div>
      </div>
    </AppWindow>
  );
}
