import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { fmtTokens } from '@forge/golem.js';
import Golem, { STAGES, METALS, alloyOf, MOOD_LABEL } from '../components/golem/Golem.jsx';
import EmberField from '../components/bg/EmberField.jsx';
import Button from '../components/ui/Button.jsx';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading, motion, useInView, useReducedMotion } from '../components/ui/motion.jsx';
import { AIS } from '../data.js';
import ForgeStage from './golem/ForgeStage.jsx';
import { AnimatedNumber, RadioGroup } from './golem/controls.jsx';

/** Nome curto de cada IA pelo catálogo (o mesmo de data.js). */
const AI_NAME = Object.fromEntries(AIS.map((a) => [a.id, a.short]));
/** Metais das demais IAs compatíveis: o visitante escolhe uma para entrar na liga junto com Claude e Codex. */
const SOON = Object.keys(METALS).filter((id) => id !== 'claude' && id !== 'codex');
/** Humores que o visitante pode escolher (o app passa por todos sozinho, conforme os agentes trabalham ou param). */
const MOODS = ['working', 'cheer', 'cooling', 'idle', 'sleep'];
/** Rajada: tokens subiram há menos de 3 s (BURST_MS do app). */
const BURST_MS = 3000;
const MAX_NAME = 20;

const metalFill = (m) => `linear-gradient(180deg, ${m.hi}, ${m.mid} 45%, ${m.base})`;

/** Slider de uma IA no misturador: rótulo com logo e metal, a parte na liga em % e o trilho na cor do metal. */
function MetalSlider({ id, value, onChange, share }) {
  const inputId = useId();
  const m = METALS[id];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3 text-[14px]">
        <label htmlFor={inputId} className="flex min-w-0 items-center gap-2 text-fg">
          <AiLogo id={id} className="size-4" />
          <span className="truncate">{AI_NAME[id] ?? id} <span className="text-fg-3">· {m.name}</span></span>
        </label>
        <output htmlFor={inputId} className="font-mono text-[13px] tabular-nums text-fg-2">{Math.round(share * 100)}%</output>
      </div>
      <input id={inputId} type="range" min="0" max="100" step="1" value={value} onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${Math.round(share * 100)}% da liga`} className="fgs-range"
        style={{ '--pct': `${value}%`, '--c-a': m.mid, '--c-hi': m.hi }} />
    </div>
  );
}

/**
 * Vitrine do golem de liga: o MESMO golem do app (grade e animações de client/src), interativo. Fases com flash de evolução,
 * misturador de liga (Claude = Cobre, Codex = Cobalto e um metal para cada outra IA), humores e um contador de tokens
 * que, ao subir, faz o golem martelar em rajada, como no app.
 */
export default function GolemShowcase() {
  const reduced = useReducedMotion();
  const area = useRef(null);
  const onScreen = useInView(area, { margin: '0px 0px -10% 0px' });
  const trailRef = useRef(null);
  const trailOnScreen = useInView(trailRef, { margin: '80px 0px' });

  const [stage, setStage] = useState(4);
  const [flash, setFlash] = useState(0);
  const [w, setW] = useState({ claude: 62, codex: 38 });
  const [soon, setSoon] = useState('none');
  const [soonW, setSoonW] = useState(30);
  const [mood, setMood] = useState('working');
  const [moodKey, setMoodKey] = useState(0);
  const [tokens, setTokens] = useState(0);
  const [burstAt, setBurstAt] = useState(0);
  const [burst, setBurst] = useState(false);
  const [name, setName] = useState('');

  // a liga: maiores primeiro, como o app (alloyOf usa as duas maiores no nome)
  const mix = useMemo(() => {
    const list = [{ id: 'claude', tokens: w.claude }, { id: 'codex', tokens: w.codex }];
    if (soon !== 'none') list.push({ id: soon, tokens: soonW });
    return list.filter((x) => x.tokens > 0).sort((a, b) => b.tokens - a.tokens);
  }, [w, soon, soonW]);
  const alloy = useMemo(() => alloyOf(mix), [mix]);
  const shareOf = (id) => alloy.parts.find((p) => p.id === id)?.share ?? 0;

  const pickStage = (i) => { if (i === stage) return; setStage(i); setFlash((k) => k + 1); };
  const pickMood = (m) => { setMood(m); setMoodKey((k) => k + 1); };

  // tokens subindo = rajada por 3 s (o golem martela mais rápido e solta mais faíscas)
  const spend = (min, max) => {
    setTokens((t) => t + Math.round(min + Math.random() * (max - min)));
    setBurstAt(Date.now());
  };
  useEffect(() => {
    if (!burstAt) return undefined;
    setBurst(true);
    const t = setTimeout(() => setBurst(false), BURST_MS);
    return () => clearTimeout(t);
  }, [burstAt]);
  // enquanto ele forja e a seção está na tela, os agentes "gastam" tokens de tempos em tempos
  useEffect(() => {
    if (!onScreen || reduced || mood !== 'working') return undefined;
    const id = setInterval(() => spend(1200, 9000), 4800);
    return () => clearInterval(id);
  }, [onScreen, reduced, mood]);

  const sendWork = () => { if (mood !== 'working') pickMood('working'); spend(15000, 60000); };

  const st = STAGES[stage];
  const shown = name.trim() || 'sem nome';
  const moodDot = mood === 'working' ? 'dot-work' : mood === 'cheer' ? 'dot-ok' : 'dot-idle';

  return (
    <section id="golem" aria-labelledby="golem-title" className="section overflow-hidden">
      {/* fundo da forja: brasas de baixa densidade e um brilho vindo de baixo */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 bottom-0 h-2/3" style={{ background: 'radial-gradient(ellipse 55% 60% at 50% 100%, rgb(255 122 46 / .06), transparent 70%)' }} />
        <EmberField density={0.1} intensity={0.55} className="opacity-60" />
      </div>

      <div className="wrap relative">
        <SectionHeading center kicker="Golem de liga" id="golem-title"
          title={<>Seu trabalho <span className="text-molten">forja um golem.</span></>}
          sub="Cada token que as suas IAs gastam vira metal na forja. O golem cresce de Faísca a Titã mítico, é feito da liga das IAs que você usa e martela enquanto os agentes trabalham. Experimente: é o mesmo golem do app." />

        {/* anúncio para leitor de tela: fase e liga, só quando mudam */}
        <p className="sr-only" aria-live="polite">{`${st.label}, fase ${stage + 1} de ${STAGES.length}. ${alloy.name}.`}</p>

        <div ref={area} className="mt-14 grid gap-5 lg:grid-cols-[1.12fr_1fr]">
          {/* ---------------------------------------------------------- palco */}
          <Reveal className="panel relative flex flex-col overflow-hidden p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[12px] uppercase tracking-[.14em] text-fg-4">Fase {stage + 1} de {STAGES.length} · a partir de {fmtTokens(st.min)} tokens</p>
                <h3 className="mt-1.5 text-[26px] sm:text-[30px]">{st.label}</h3>
                <p className="mt-1 max-w-[40ch] text-[14.5px] text-fg-3">{st.hint}</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-3 py-1.5 font-mono text-[12px] text-fg-2">
                <span className={`dot ${moodDot}`} aria-hidden="true" />{MOOD_LABEL[mood]}{burst && mood === 'working' ? ' · rajada' : ''}
              </span>
            </div>

            <div className="relative mt-6 flex flex-1 items-end justify-center pt-4">
              <ForgeStage stage={stage} mix={mix} mood={mood} burst={burst} quiet={false} maxH={400} flashKey={flash} golemKey={moodKey}
                plaque={shown} title={`Golem de exemplo: ${st.label}, ${alloy.name}, ${MOOD_LABEL[mood]}`} />
            </div>

            <div className="mt-5 grid gap-4 border-t border-white/[.06] pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="flex flex-col gap-1.5 text-[13px] text-fg-3">
                Dê um nome a ele
                <input type="text" value={name} maxLength={MAX_NAME} placeholder="Ex.: Brasinha" autoComplete="off" spellCheck="false"
                  onChange={(e) => setName(e.target.value.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, MAX_NAME))}
                  className="h-10 rounded-lg border border-white/10 bg-ink-950/60 px-3 font-mono text-[14px] text-fg placeholder:text-fg-4 focus:border-ember-400/60" />
              </label>
              <p className="font-mono text-[12px] text-fg-4 sm:text-right">até {MAX_NAME} caracteres · aparece na placa</p>
            </div>
          </Reveal>

          {/* ---------------------------------------------------------- controles */}
          <div className="flex flex-col gap-5">
            <Reveal delay={0.05} className="panel p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[17px] tracking-[-.02em]">Misturador de liga</h3>
                <span className="font-mono text-[11px] uppercase tracking-[.14em] text-fg-4">cada IA, um metal</span>
              </div>
              <p className="mt-3 text-[24px] font-[640] tracking-[-.03em] sm:text-[28px]">
                <span style={{ backgroundImage: `linear-gradient(100deg, ${alloy.colors.hi}, ${alloy.colors.mid} 60%, ${alloy.colors.hi})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
                  {alloy.name}
                </span>
              </p>

              {/* barra da liga: a parte de cada metal, nas cores dele */}
              <div aria-hidden="true" className="mt-3 flex h-3 overflow-hidden rounded-full bg-white/[.06] ring-1 ring-white/[.06]">
                {alloy.parts.map((p) => (
                  <motion.span key={p.id} layout className="h-full" animate={{ width: `${p.share * 100}%` }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
                    style={{ background: metalFill(METALS[p.id]) }} />
                ))}
              </div>

              <div className="mt-5 flex flex-col gap-3.5">
                <MetalSlider id="claude" value={w.claude} share={shareOf('claude')} onChange={(v) => setW((x) => ({ ...x, claude: v }))} />
                <MetalSlider id="codex" value={w.codex} share={shareOf('codex')} onChange={(v) => setW((x) => ({ ...x, codex: v }))} />
                {soon !== 'none' && <MetalSlider id={soon} value={soonW} share={shareOf(soon)} onChange={setSoonW} />}
              </div>
              {mix.length === 0 && <p className="mt-2 text-[13px] text-fg-3">Sem consumo, ele é de ferro puro.</p>}

              <p id="golem-soon" className="mt-5 text-[13px] text-fg-3">Adicionar outra IA à liga</p>
              <RadioGroup labelledBy="golem-soon" value={soon} onChange={setSoon} className="mt-2 flex flex-wrap gap-1.5"
                options={[{ value: 'none', label: 'Nenhum' }, ...SOON.map((id) => ({ value: id, label: AI_NAME[id] ?? id, ariaLabel: `${AI_NAME[id] ?? id}, ${METALS[id].name}` }))]}
                itemClass={(on) => `inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] transition-colors ${on ? 'border-ember-300/60 bg-ember-500/10 text-fg' : 'border-white/[.08] text-fg-3 hover:border-white/20 hover:text-fg-2'}`}
                renderItem={(o) => (
                  <>
                    {o.value !== 'none' && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: metalFill(METALS[o.value]) }} />}
                    {o.label}
                  </>
                )} />
            </Reveal>

            <Reveal delay={0.1} className="panel p-5 sm:p-6">
              <h3 id="golem-mood" className="text-[17px] tracking-[-.02em]">Humor</h3>
              <p className="mt-1 text-[13.5px] text-fg-3">No app ele muda sozinho: martela com os agentes, comemora quando um trabalho termina e esfria aos poucos até cochilar.</p>
              <RadioGroup labelledBy="golem-mood" value={mood} onChange={pickMood} className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
                options={MOODS.map((m) => ({ value: m, label: MOOD_LABEL[m] }))}
                itemClass={(on) => `h-10 rounded-lg border px-2 text-[13px] transition-colors ${on ? 'border-ember-300/60 bg-ember-500/10 text-fg' : 'border-white/[.08] text-fg-3 hover:border-white/20 hover:text-fg-2'}`} />

              <div className="mt-5 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-white/[.06] bg-ink-950/50 p-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[.14em] text-fg-4">tokens nesta visita</p>
                  <p className="mt-1 text-[30px] font-[640] leading-none tracking-[-.03em] text-fg">
                    <AnimatedNumber value={tokens} />
                  </p>
                  <p className="mt-1.5 font-mono text-[12px] text-fg-4">entrada + saída, sem cache</p>
                </div>
                <Button variant="ghost" size="sm" onClick={sendWork}><Icon name="bolt" className="size-4" />Mandar uma tarefa</Button>
              </div>
            </Reveal>
          </div>
        </div>

        {/* ---------------------------------------------------------- trilha das fases */}
        <Reveal delay={0.05} className="panel mt-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="golem-stages" className="text-[17px] tracking-[-.02em]">Do carvão ao titã</h3>
            <p className="font-mono text-[12px] text-fg-4">7 fases · tokens de todas as IAs, desde o primeiro dia</p>
          </div>
          <div ref={trailRef} className={`-mx-5 mt-4 overflow-x-auto px-5 pb-2 sm:-mx-6 sm:px-6 ${trailOnScreen ? '' : 'fgs-paused'}`}>
            <div className="relative min-w-[760px]">
              {/* trilho: avança até a fase escolhida */}
              {/* (altura: 8 px de respiro + 90 px da miniatura + 8 px de vão + metade do ponto) */}
              <div aria-hidden="true" className="absolute inset-x-[7.14%] top-[111px] h-px bg-white/10">
                <motion.div className="h-full bg-gradient-to-r from-ember-600 to-ember-300" animate={{ width: `${(stage / (STAGES.length - 1)) * 100}%` }}
                  transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} />
              </div>
              <RadioGroup labelledBy="golem-stages" value={stage} onChange={pickStage} className="relative grid grid-cols-7 gap-2"
                options={STAGES.map((s, i) => ({ value: i, label: s.label, ariaLabel: `${s.label}, a partir de ${fmtTokens(s.min)} tokens` }))}
                itemClass={(on) => `group flex flex-col items-center gap-2 rounded-xl px-1 pb-2.5 pt-2 transition-colors ${on ? 'bg-ember-500/[.08]' : 'hover:bg-white/[.03]'}`}
                renderItem={(o, on) => (
                  <>
                    <span className={`flex h-[90px] items-end justify-center transition-[filter,opacity] duration-300 ${on ? '' : 'opacity-70 saturate-50 group-hover:opacity-100 group-hover:saturate-100'}`}>
                      <Golem stage={o.value} mix={mix} mood="idle" quiet scale={2} />
                    </span>
                    <span aria-hidden="true" className={`size-2.5 rounded-full ring-4 ring-ink-850 transition-colors ${o.value <= stage ? 'bg-ember-400' : 'bg-ink-500'}`} />
                    <span className={`text-[13px] leading-tight ${on ? 'text-fg' : 'text-fg-3'}`}>{o.label}</span>
                    <span className="font-mono text-[11.5px] text-fg-4">{fmtTokens(STAGES[o.value].min)}</span>
                  </>
                )} />
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.05}>
          <p className="mx-auto mt-8 max-w-[72ch] text-center text-[14.5px] leading-relaxed text-fg-3">
            No FORGE, ele mora em <b className="font-[560] text-fg-2">Configurações &gt; Golem</b> e na barra lateral. Conta os tokens de entrada e saída (sem cache) de todas as IAs da sua máquina, escolhe a forma já desbloqueada que você quiser exibir e leva o nome que você der. Nada de cuidar: ele nunca adoece nem some.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
