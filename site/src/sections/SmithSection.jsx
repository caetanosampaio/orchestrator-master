import React, { useEffect, useMemo, useState } from 'react';
import { fmtTokens } from '@forge/smith.js';
import Smith, { STAGES, MOOD_LABEL } from '../components/smith/Smith.jsx';
import Button from '../components/ui/Button.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { emberWall, forgeRoom } from '../pixel/scenes/inside.js';
import { RadioGroup } from './smith/controls.jsx';

/** Humores que o visitante pode escolher (o app passa por todos sozinho, conforme os agentes trabalham ou param). */
const MOODS = ['working', 'cheer', 'idle', 'sleep'];
/** Rajada: tokens subiram há menos de 3 s (BURST_MS do app). */
const BURST_MS = 3000;

/** Escala da sala: inteira, para o ferreiro ficar grande sem perder a grade de pixels. */
const useRoomScale = () => {
  const read = () => (window.innerWidth >= 1024 ? 5 : window.innerWidth >= 640 ? 5 : 3);
  const [s, set] = useState(read);
  useEffect(() => { const on = () => set(read()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return s;
};

/** O ferreiro: o MESMO do app, dentro da forja. O visitante troca o nível, o humor e manda trabalho. */
export default function SmithSection() {
  const [stage, setStage] = useState(4), [mood, setMood] = useState('working'), [burstAt, setBurstAt] = useState(0), [tokens, setTokens] = useState(0);
  const scale = useRoomScale(), burst = burstAt > 0;
  useEffect(() => { if (!burstAt) return undefined; const t = setTimeout(() => setBurstAt(0), BURST_MS); return () => clearTimeout(t); }, [burstAt]);
  const props = useMemo(() => ({ stage, mood, burst }), [stage, mood, burst]);
  const work = () => { setMood('working'); setTokens((n) => n + Math.round(15000 + Math.random() * 45000)); setBurstAt(Date.now()); };
  const st = STAGES[stage];
  return (
    <Chapter id="ferreiro" labelledBy="ferreiro-title" scene={emberWall}>
      <div className="wrap">
        <SectionHeading center icon="fire" kicker="O ferreiro" id="ferreiro-title"
          title={<span className="t-hard">Seu trabalho <span className="text-molten">acende a forja.</span></span>}
          sub="Cada token que as suas IAs gastam é um golpe na bigorna. Ele sobe de Aprendiz a Lenda da forja, ganha roupa, joias e martelo novos, e martela enquanto os agentes trabalham. É o mesmo ferreiro do app: experimente." />
        <p className="sr-only" aria-live="polite">{`${st.label}, nível ${stage + 1} de ${STAGES.length}.`}</p>
        <Reveal delay={0.08} className="mt-12 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="pix wood relative h-[270px] bg-ink-900 sm:h-[460px]">
            <PixelScene scene={forgeRoom} scale={scale} props={props} fps={24} label={`Ferreiro de exemplo na forja: ${st.label}, ${MOOD_LABEL[mood]}`} />
            <span className="kicker absolute right-3 top-3 !text-[20px]">{MOOD_LABEL[mood]}{burst && mood === 'working' ? ' · rajada' : ''}</span>
          </div>
          <div className="parch light flex flex-col p-6 sm:p-7">
            <p className="font-pixel text-[23px] text-ember-300">Nível {stage + 1} de {STAGES.length} · {fmtTokens(st.min)} tokens</p>
            <h3 className="mt-1 text-[46px] font-[700]">{st.label}</h3>
            <p className="mt-2 text-[16px] text-fg-2 lg:min-h-[72px]">{st.hint}</p>
            <h4 id="ferreiro-mood" className="mt-5 text-[19px]">Humor</h4>
            <RadioGroup labelledBy="ferreiro-mood" value={mood} onChange={setMood} className="mt-2 grid grid-cols-2 gap-2" options={MOODS.map((m) => ({ value: m, label: MOOD_LABEL[m] }))}
              itemClass={(on) => `h-11 border-[3px] border-[#4c3c8a] px-2 font-pixel text-[21px] ${on ? 'bg-[#ffb83d] text-[#24123c]' : 'bg-[#2c2258] text-fg-2 hover:bg-[#3a2d70]'}`} />
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
              <Button onClick={work}><PixelIcon name="scroll" size={24} />Mandar uma tarefa</Button>
              <p className="font-pixel text-[23px] text-fg-2"><b className="text-[31px] tabular-nums text-fg">{tokens.toLocaleString('pt-BR')}</b> tokens</p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={0.05} className="panel mt-8 overflow-x-auto p-4 sm:p-5">
          <h3 id="ferreiro-stages" className="sr-only">Níveis do ferreiro</h3>
          <RadioGroup labelledBy="ferreiro-stages" value={stage} onChange={setStage} className="grid min-w-[860px] grid-cols-7 gap-2"
            options={STAGES.map((s, i) => ({ value: i, label: s.label, ariaLabel: `${s.label}, a partir de ${fmtTokens(s.min)} tokens` }))}
            itemClass={(on) => `flex flex-col items-center gap-1 px-1 pb-3 pt-3 outline-offset-[-4px] ${on ? 'bg-[#4a3286] shadow-[inset_0_-5px_0_0_#ffc95c]' : 'hover:bg-[#2c2258]'}`}
            renderItem={(o, on) => (
              <>
                <span className="flex h-[112px] items-end"><Smith stage={o.value} mood={on ? 'cheer' : 'idle'} quiet mini still={!on} scale={3} /></span>
                <span className={`mt-1 font-pixel text-[23px] leading-tight ${on ? 'text-ember-300' : 'text-fg-2'}`}>{o.label}</span>
                <span className="text-[13px] text-fg-3">{fmtTokens(STAGES[o.value].min)}</span>
              </>
            )} />
        </Reveal>
        <p className="mx-auto mt-7 max-w-[72ch] text-center text-[15px] text-fg-2 t-soft">No FORGE ele mora na barra lateral e em Configurações &gt; Ferreiro. Conta os tokens de entrada e saída, sem cache. Nada de cuidar: ele nunca adoece nem some.</p>
      </div>
    </Chapter>
  );
}
