import React, { useRef, useState } from 'react';
import { useScroll, useMotionValueEvent } from 'motion/react';
import Boneco from '../cast/Boneco.jsx';
import { useStill } from '../components/ui/motion.jsx';

const C = [50, 56]; // o Maestro, no centro (% da área)
const SATS = [
  { ai: 'codex', task: 'testes', at: [14, 30] },
  { ai: 'gemini', task: 'revisão', at: [86, 30] },
  { ai: 'cursor', task: 'telas', at: [50, 11] },
  { ai: 'copilot', task: 'docs', at: [20, 86] },
  { ai: 'grok', task: 'pesquisa', at: [80, 86] },
];
const GO = 0.05, STEP = 0.15, OUT = 0.05, WORK = 0.06, BACK = 0.05; // linha do tempo (fração da rolagem)
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x) => Math.max(0, Math.min(1, x));

/** Estado de cada IA pela rolagem p (0..1): parada, recebendo o balão, trabalhando, devolvendo o ✓, concluída. */
function satAt(i, p) {
  const s = GO + STEP * i, o = s + OUT, w = o + WORK, b = w + BACK;
  if (p < s) return { mood: 'idle', balloon: null, back: null, done: false };
  if (p < o) return { mood: 'idle', balloon: clamp((p - s) / OUT), back: null, done: false };
  if (p < w) return { mood: 'work', balloon: null, back: null, done: false };
  if (p < b) return { mood: 'work', balloon: null, back: clamp((p - w) / BACK), done: false };
  return { mood: 'done', balloon: null, back: null, done: true };
}

/** O Maestro: ao rolar, o Claude lança tarefas para outras IAs; cada uma trabalha, volta com ✓ e ele junta o resultado. */
export default function Maestro() {
  const ref = useRef(null), still = useStill();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [p, setP] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (v) => setP(Math.round(v * 200) / 200));
  const prog = still ? 1 : p;
  const sats = SATS.map((s, i) => satAt(i, prog));
  const all = sats.every((s) => s.done), maestroMood = all ? 'done' : prog > GO - 0.01 ? 'work' : 'idle';
  const doneN = sats.filter((s) => s.done).length;
  return (
    <section id="maestro" ref={ref} aria-labelledby="maestro-t" className={`relative bg-bg ${still ? 'section' : 'h-[300svh]'}`}>
      <div className={`${still ? '' : 'sticky top-0 h-[100svh] overflow-hidden pt-20'} flex flex-col`}>
        <div className="wrap">
          <h2 id="maestro-t" className="giant max-w-[15ch] text-[clamp(2.4rem,7.4vw,6.2rem)]">Um Maestro divide. O resto faz.</h2>
          <p className="sr-only">O Maestro, que é o Claude, divide o pedido em tarefas e envia a Codex, Gemini, Cursor, Copilot e Grok. Cada um trabalha e devolve a tarefa concluída, e o Maestro junta o resultado. Você aprova cada envio.</p>
        </div>
        <div className="wrap relative min-h-0 w-full flex-1 pb-4 md:pb-6" aria-hidden="true">
          <div className={`relative mx-auto w-full ${still ? 'mt-10 aspect-[4/3] max-w-[860px]' : 'h-full max-h-[620px] max-w-[860px]'}`}>
            {SATS.map((s, i) => (
              <div key={s.ai} className="absolute w-[17%] min-w-[58px] max-w-[110px]" style={{ left: `${s.at[0]}%`, top: `${s.at[1]}%`, translate: '-50% -50%' }}>
                <div className="relative"><Boneco id={s.ai} size={0} state={sats[i].mood} delay={i * 0.13} />{sats[i].done && <span className="m-check">✓</span>}</div>
              </div>
            ))}
            <div className="absolute w-[26%] min-w-[84px] max-w-[170px]" style={{ left: `${C[0]}%`, top: `${C[1]}%`, translate: '-50% -50%' }}><Boneco id="claude" size={0} state={maestroMood} look /></div>
            {SATS.map((s, i) => {
              const st = sats[i];
              if (st.balloon != null) return <span key={s.ai} className="m-balloon" style={{ left: `${lerp(C[0], s.at[0], st.balloon)}%`, top: `${lerp(C[1], s.at[1], st.balloon)}%` }}>{s.task}</span>;
              if (st.back != null) return <span key={s.ai} className="m-balloon" style={{ left: `${lerp(s.at[0], C[0], st.back)}%`, top: `${lerp(s.at[1], C[1], st.back)}%`, background: 'var(--color-st-ok)', color: '#06210f' }}>✓ {s.task}</span>;
              return null;
            })}
            <p className="absolute inset-x-0 bottom-0 text-center font-mono text-[13px] text-ink-2">{all ? 'Resultado reunido: 5 entregas ✓' : prog < GO ? 'Role a página: o Maestro recebe o pedido.' : `${doneN} de 5 entregas`}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
