import React from 'react';
import Boneco from '../cast/Boneco.jsx';
import { Reveal } from '../components/ui/motion.jsx';
import { useClock, typed, spin, between } from '../app/clock.js';
import { Glyph, Logo, Chip, Btn, EffortBar } from '../app/parts.jsx';
import { Cli } from '../app/cli.jsx';
import '../app/appui.css';

/*
 * Bots: agentes com nome e instrução própria (Seus agentes, client/src/components/harness/HarnessParts.jsx; até 20 no Pro), usados numa linha de
 * "Quem faz cada tarefa" (IA, modelo, esforço), em missões de automação com agenda (client/src/components/FlowForm.jsx: "Automação — roda sozinha pela agenda",
 * "Todo dia, num horário"; server/flow-schedule.js), passando trabalho pelo Maestro (send_task / report_done, server/maestro.js) e com as permissões do terminal
 * (client/src/workspace-menu.js: Perguntar sempre, Aceitar edições, Acesso total). Tudo roda no computador da pessoa, na pasta do workspace.
 * Cortado por não existir no app: conversa por WhatsApp/Telegram, loja de bots, controle do computador inteiro e execução com o app fechado.
 */

/** Bolha de fala presa a um boneco. */
function Bubble({ children, side = 'left', tone }) {
  return (
    <div className={`bt-bub ${side} fw-in`} style={tone ? { borderColor: tone } : undefined}>{children}</div>
  );
}
function Bot({ id, name, role, state, size = 64, say, side, narrow }) {
  return (
    <div className="flex min-w-0 flex-col items-center">
      <div className="relative">
        {say && <div className={`absolute bottom-[calc(100%+4px)] left-1/2 z-10 w-max -translate-x-1/2 ${narrow ? 'max-w-[96px]' : 'max-w-[190px]'}`}><Bubble side={side}>{say}</Bubble></div>}
        <Boneco id={id} state={state} size={size} />
      </div>
      <div className="mt-1 text-center leading-tight"><div className="mono text-[11px] font-semibold" style={{ color: 'var(--tx)' }}>{name}</div><div className="text-[10.5px]" style={{ color: 'var(--dim)' }}>{role}</div></div>
    </div>
  );
}

/* ---------- 1. Criar um bot ---------- */
const INSTR = 'Todo dia, leia os commits de ontem e escreva um resumo curto em relatorios/, em português. Nunca faça push.';
function Criar({ t }) {
  const name = typed('relatorio-diario', t, 0.6, 14), ins = typed(INSTR, t, 2.2, 34), created = t >= 6.6;
  const row = t >= 8, perm = t >= 11.5 ? 'Aceitar edições' : 'Perguntar sempre';
  return (
    <div className="grid h-full grid-cols-[88px_minmax(0,1fr)] gap-3 p-3 sm:grid-cols-[110px_minmax(0,1fr)]">
      <div className="flex flex-col items-center justify-end pb-2">
        <Bot id="claude" name={name || '…'} role="seu agente" state={created ? 'done' : t > 0.6 ? 'work' : 'idle'} size={74} narrow say={created ? 'Pronto!' : null} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="fw-card p-2.5">
          <div className="mb-1.5 flex items-center gap-2 font-semibold">{created ? <Glyph state="ok" size={11} /> : null}{created ? 'Agente criado' : 'Novo agente'}<span className="grow" /><Chip>meu</Chip></div>
          <div className="text-[10.5px]" style={{ color: 'var(--dim)' }}>Nome</div>
          <div className="mono mb-1.5 truncate rounded-md px-2 py-1" style={{ border: '1px solid var(--line2)', color: 'var(--tx)' }}>{name}{t < 2.2 && <span style={{ animation: 'blink 1s steps(1) infinite' }}>▍</span>}</div>
          <div className="text-[10.5px]" style={{ color: 'var(--dim)' }}>Instrução</div>
          <div className="h-[46px] overflow-hidden rounded-md px-2 py-1" style={{ border: '1px solid var(--line2)', color: 'var(--tx2)' }}>{ins}{between(t, 2.2, 6.6) && <span style={{ animation: 'blink 1s steps(1) infinite' }}>▍</span>}</div>
          {!created && <div className="mt-2 flex justify-end"><Btn pri press={t > 6.2 && t < 6.6}>Criar agente</Btn></div>}
        </div>
        {row && (
          <div className="fw-card fw-in p-2.5">
            <div className="mb-1 flex items-center gap-2"><span className="font-semibold">Escrever</span><span style={{ color: 'var(--dim)' }}>· Quem faz cada tarefa</span></div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="flex items-center gap-1.5"><Logo id="claude" size={12} />Claude</span><span style={{ color: 'var(--tx2)' }}>Sonnet</span><EffortBar effort="medium" /><Chip tone={t >= 9.4 ? 'ok' : ''}>Agente: {t >= 9.4 ? 'relatorio-diario' : 'Padrão do papel'}</Chip></div>
          </div>
        )}
        {t >= 10.5 && (
          <div className="fw-in flex flex-wrap items-center gap-2" style={{ color: 'var(--dim)' }}>Permissões<Chip tone={t >= 11.5 ? 'work' : ''}>{perm} ⌄</Chip><span className="truncate text-[10.5px]">{t >= 11.5 ? 'Altera arquivos sozinha e pergunta antes dos comandos.' : 'Pede antes de alterar arquivos e de rodar comandos.'}</span></div>
        )}
      </div>
    </div>
  );
}

/* ---------- 2. Rotina agendada ---------- */
function Rotina({ t }) {
  const clock = t < 3 ? `08:59:${String(57 + Math.floor(t)).padStart(2, '0')}` : `09:00:${String(Math.floor(t - 3)).padStart(2, '0')}`;
  const s1 = t < 3 ? 'idle' : t < 10 ? 'work' : 'ok', s2 = t < 10 ? 'idle' : t < 17 ? 'work' : 'ok', done = t >= 17;
  const steps = [
    ['claude', 'etapa 1', 'Resumo dos commits de ontem', s1, 3, 10],
    ['codex', 'etapa 2', 'Rodar a suíte e anotar falhas', s2, 10, 17],
  ];
  return (
    <div className="flex h-full flex-col p-3">
      <div className="fw-card mb-3 flex flex-wrap items-center gap-2 px-2.5 py-2">
        <b>Rotina da manhã</b><Chip>Automação</Chip><span style={{ color: 'var(--dim)' }}>roda sozinha pela agenda</span><span className="grow" />
        <span className="flex items-center gap-1.5"><span style={{ color: 'var(--dim)' }}>Todo dia, num horário</span><Chip tone="work">09:00</Chip></span>
      </div>
      <div className="flex min-h-0 flex-1 items-end justify-around gap-2 pb-1">
        {steps.map(([ai, name, what, st]) => <Bot key={name} id={ai} name={name} role={what} state={st === 'ok' ? 'done' : st} size={62}
          say={st === 'work' ? (ai === 'claude' ? `${spin(t)} lendo 23 commits…` : `${spin(t)} 212 testes…`) : st === 'ok' && !done ? 'Feito!' : st === 'ok' && done ? (ai === 'claude' ? 'relatorios/09-12.md' : '212 passaram') : null} />)}
      </div>
      <div className="mt-2 grid gap-1">
        {steps.map(([ai, name, what, st, a, b]) => (
          <div key={name} className="flex items-center gap-2 rounded-md px-2 py-1" style={{ background: 'var(--card)', border: '1px solid var(--line)' }}>
            <Glyph state={st} size={11} /><Logo id={ai} size={12} /><span className="truncate">{what}</span><span className="grow" />
            {name === 'etapa 2' && <span className="hidden sm:inline" style={{ color: 'var(--dim)', fontSize: 10.5 }}>depende da etapa 1</span>}
            <span className="relative h-[4px] w-12 overflow-hidden rounded" style={{ background: '#2a2c2f' }}><i className="absolute inset-y-0 left-0" style={{ width: `${Math.max(0, Math.min(1, (t - a) / (b - a))) * 100}%`, background: st === 'ok' ? 'var(--ok)' : 'var(--work)' }} /></span>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2 text-[10.5px]" style={{ color: 'var(--dim)' }}><span className="mono" style={{ color: 'var(--tx2)' }}>{clock}</span><span className="grow" />{done ? 'Próxima: amanhã, 09:00' : 'Executando a rotina'}</div>
      </div>
    </div>
  );
}

/* ---------- 3. Passando trabalho ---------- */
function Passa({ t }) {
  // 0-3 Maestro pensa; 3-5 send_task viaja ->; 5-11 construtor trabalha; 11-13 report_done volta <-; 13-15 send_task ao revisor; 15-20 revisor; 20-22 report_done
  const pk = (a, b) => (t >= a && t < b ? (t - a) / (b - a) : null);
  const go1 = pk(3, 5), back1 = pk(11, 13), go2 = pk(13.5, 15.5), back2 = pk(20, 22);
  const sB = t < 5 ? 'idle' : t < 11 ? 'work' : 'done', sR = t < 15.5 ? 'idle' : t < 20 ? 'work' : 'done', sM = t < 3 ? 'work' : t >= 22 ? 'done' : 'wait';
  const sayM = t < 3 ? 'Vou dividir isto.' : t < 5 ? 'send_task → construtor' : between(t, 13, 15.5) ? 'send_task → revisor' : t >= 22 ? 'Tudo entregue.' : null;
  const sayB = between(t, 5, 11) ? `${spin(t)} editando o cupom…` : between(t, 11, 13.5) ? 'report_done: feito, 9 testes' : null;
  const sayR = between(t, 15.5, 20) ? `${spin(t)} lendo o diff…` : between(t, 20, 23) ? 'report_done: 0 bloqueadores' : null;
  const Packet = ({ p, from, to, label, ok }) => p === null ? null : (
    <div className="bt-pkt" style={{ left: `${from + (to - from) * p}%`, borderColor: ok ? '#4fbf7f88' : '#9fb6ff88', color: ok ? 'var(--ok)' : '#9fb6ff' }}>{label}</div>
  );
  return (
    <div className="flex h-full flex-col justify-end p-3">
      <div className="relative mb-auto mt-auto pt-10">
        <svg className="pointer-events-none absolute left-[16.6%] top-[75px] h-[2px] w-[66.8%] overflow-visible" aria-hidden="true"><line x1="0" y1="1" x2="100%" y2="1" stroke="#3a3d42" strokeWidth="1.5" strokeDasharray="3 5" className="bt-dash" /></svg>
        <Packet p={go1} from={16.6} to={50} label="send_task" />
        <Packet p={back1} from={50} to={16.6} label="report_done" ok />
        <Packet p={go2} from={16.6} to={83.4} label="send_task" />
        <Packet p={back2} from={83.4} to={16.6} label="report_done" ok />
        <div className="relative grid grid-cols-3 items-end gap-1">
          <Bot id="claude" name="maestro" role="Maestro" state={sM} size={70} say={sayM} />
          <Bot id="codex" name="construtor" role="Construtor" state={sB} size={70} say={sayB} />
          <Bot id="gemini" name="revisor" role="Revisor" state={sR} size={70} say={sayR} />
        </div>
      </div>
      <div className="mono mt-3 grid gap-0.5 rounded-md px-2 py-1.5 text-[10.5px]" style={{ background: 'var(--card)', border: '1px solid var(--line)', color: 'var(--dim)' }}>
        <div className="truncate"><span style={{ color: t >= 3 ? 'var(--ok)' : 'var(--dim)' }}>{t >= 3 ? '✓' : '·'}</span> task_91c2 · Fazer uma parte nova · {t >= 11 ? <span style={{ color: 'var(--ok)' }}>concluída</span> : t >= 5 ? 'em andamento' : 'aguardando aprovação'}</div>
        <div className="truncate"><span style={{ color: t >= 13.5 ? 'var(--ok)' : 'var(--dim)' }}>{t >= 13.5 ? '✓' : '·'}</span> task_91c9 · Revisar o trabalho de outro · {t >= 20 ? <span style={{ color: 'var(--ok)' }}>concluída</span> : t >= 15.5 ? 'em andamento' : 'na fila do Maestro'}</div>
      </div>
    </div>
  );
}

/* ---------- 4. Na pasta do projeto ---------- */
const LOCAL = [
  [0.4, ['cmd', 'Gere o relatório de hoje.']],
  [1.4, ['tool', 'Bash', 'git log --since=yesterday --oneline']], [2.4, ['res', '23 commits · 4 autores']],
  [3.2, ['tool', 'Read', 'CHANGELOG.md']], [3.9, ['res', 'Read 140 lines']],
  [4.8, ['tool', 'Write', 'relatorios/2026-12-09.md']], [6, ['res', 'Wrote 38 lines']],
  [6.2, ['add', 1, '# Relatório de 09/12']], [6.3, ['add', 2, '- Cupom no checkout (9 testes novos)']], [6.4, ['add', 3, '- Correção no cálculo do frete']],
  [7.6, ['tool', 'Bash', 'npm run lint -- relatorios/']], [9, ['ok', '✓ sem problemas']],
  [10, ['say', 'Relatório salvo. Nada foi enviado ao remoto.']],
];
function Local({ t }) {
  return (
    <div className="grid h-full grid-cols-[82px_minmax(0,1fr)] gap-2 p-3 sm:grid-cols-[100px_minmax(0,1fr)]">
      <div className="flex flex-col items-center justify-end pb-2"><Bot id="claude" name="relatorio-diario" role="no seu PC" state={t < 10 ? 'work' : 'done'} size={66} narrow say={t >= 10 ? 'Salvei!' : null} /></div>
      <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg" style={{ border: '1px solid var(--line)', background: '#0f1011' }}>
        <div className="flex items-center gap-1.5 px-2 py-1" style={{ background: 'var(--card)', borderBottom: '1px solid var(--line)', fontSize: 10.5 }}>
          <Glyph state={t < 10 ? 'work' : 'ok'} size={11} /><Logo id="claude" size={12} /><span className="mono truncate" style={{ color: 'var(--tx2)' }}>~/dev/loja-api</span><span className="grow" /><Chip tone="work">Aceitar edições</Chip>
        </div>
        <Cli script={LOCAL} t={t} rows={11} thinking={t < 10} tokens={Math.min(1, t / 10) * 7400} />
      </div>
    </div>
  );
}

const CARDS = [
  { id: 'criar', n: '1', title: 'Crie um bot', text: 'Dê um nome e uma instrução própria. Escolha a IA, o modelo e o esforço na tabela, e a permissão do terminal.', C: Criar, d: 15, e: 13,
    label: 'Criando o agente relatorio-diario: nome, instrução, a linha Escrever da tabela usando esse agente e a permissão Aceitar edições.' },
  { id: 'rotina', n: '2', title: 'Ponha numa rotina', text: 'Uma missão de automação roda sozinha pela agenda: todo dia às 09:00, uma etapa escreve o relatório e a seguinte roda os testes.', C: Rotina, d: 21, e: 19,
    label: 'Às 09:00 a rotina começa: a etapa do relatório roda, depois a dos testes, e a próxima execução fica para amanhã às 09:00.' },
  { id: 'passa', n: '3', title: 'Eles passam o trabalho', text: 'O Maestro envia a tarefa com send_task; quem termina devolve com report_done. Com o seu sinal, ou no modo autônomo.', C: Passa, d: 25, e: 23,
    label: 'O Maestro envia uma tarefa ao construtor, que responde com report_done; depois envia a revisão ao revisor, que também responde.' },
  { id: 'local', n: '4', title: 'Trabalha na sua pasta', text: 'O bot roda no seu computador, na pasta do projeto, com as permissões que você deu. O código não passa por servidor do FORGE.', C: Local, d: 15, e: 12,
    label: 'O bot relatorio-diario lê o git log na pasta do projeto, escreve relatorios/2026-12-09.md e passa no lint, num terminal ao lado.' },
];

function Card({ c }) {
  const { ref, t } = useClock(c.d, c.e, c.id);
  return (
    <Reveal as="li" className="flex min-w-0 flex-col">
      <div className="flex items-baseline gap-3"><span className="font-mono text-[13px] text-ink-3">0{c.n}</span><h3 className="text-[clamp(1.6rem,2.6vw,2.1rem)] leading-[1]">{c.title}</h3></div>
      <p className="mt-2 max-w-[52ch] text-[16px] text-ink-2">{c.text}</p>
      <div ref={ref} role="img" aria-label={`Demonstração ilustrativa: ${c.label}`} className="mt-4">
        <div aria-hidden="true" className="fw bt-card"><c.C t={t} /></div>
      </div>
    </Reveal>
  );
}

/** Bots: os bonecos voltam aqui. Agentes com instrução própria, em rotina, passando trabalho um ao outro e mexendo na pasta do projeto, no seu PC. */
export default function Bots() {
  return (
    <section id="bots" aria-labelledby="bots-t" className="section">
      <div className="wrap">
        <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <Reveal><p className="kicker">Bots</p></Reveal>
            <Reveal delay={0.04}><h2 id="bots-t" className="giant mt-4 max-w-[13ch]">Bots que trabalham por você.</h2></Reveal>
            <Reveal delay={0.08}><p className="lede mt-6 max-w-[54ch]">No FORGE, um bot é um agente com nome e instrução própria, rodando a CLI da sua IA. Ponha o trabalho numa rotina com agenda; os agentes recebem tarefas do Maestro, devolvem o relatório e trabalham na pasta do projeto, no seu computador.</p></Reveal>
          </div>
          <Reveal delay={0.1} className="hidden lg:block" aria-hidden="true"><div className="flex items-end gap-1"><Boneco id="claude" size={58} state="work" /><Boneco id="codex" size={50} state="idle" delay={0.2} /><Boneco id="gemini" size={54} state="done" delay={0.4} /><Boneco id="opencode" size={46} state="wait" delay={0.6} /></div></Reveal>
        </div>
        <ul className="mt-12 grid gap-x-8 gap-y-14 lg:grid-cols-2">{CARDS.map((c) => <Card key={c.id} c={c} />)}</ul>
        <p className="mt-10 max-w-[90ch] text-[14px] text-ink-3">Até 20 agentes com instrução própria e missões de automação com agenda no Pro. As rotinas rodam com o FORGE aberto: horário perdido é pulado e fica registrado. Demonstração ilustrativa; nomes e números são fictícios.</p>
      </div>
    </section>
  );
}
