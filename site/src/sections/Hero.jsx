import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Backdrop from '../components/bg/Backdrop.jsx';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { VERSION_TAG } from '../data.js';
import AppDemo from './hero/AppDemo.jsx';

// Título revelado palavra a palavra; `hot` = a palavra em tom suave; `br` = quebra só em telas largas.
const WORDS = [['Sua'], ['equipe'], ['de'], ['agentes'], ['de'], ['IA,', false, true], ['forjando', true], ['em'], ['paralelo.']];
const EASE = [0.2, 0.8, 0.2, 1];

/** Os três motivos para testar, logo abaixo da janela (ícone, título, texto). */
const WHY = [
  ['key', 'Sua assinatura, seus agentes', 'Claude Code, Codex e mais de 8 IAs com o plano que você já paga. Sem chave de API.'],
  ['branch', 'Cada agente na sua cópia', 'Worktrees isolados: ninguém pisa no código do outro, nem na sua main.'],
  ['approve', 'Você decide o que entra', 'O Maestro divide e cobra as entregas. Plano e merge só com o seu sinal.'],
];

/** Topo: anúncio, título, chamada para baixar e a janela do FORGE com uma sessão rodando, seguida dos três motivos. */
export default function Hero() {
  const reduced = useReducedMotion();
  const enter = (delay, y = 12) => (reduced ? {} : {
    initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay, ease: EASE },
  });

  return (
    <section id="topo" aria-labelledby="hero-title" className="relative overflow-x-clip pb-16 pt-[124px] md:pb-24 md:pt-[156px]">
      <Backdrop variant="hero" />

      <div className="wrap relative flex flex-col items-center text-center">
        <motion.p {...enter(0)} className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-ink-900/60 px-4 py-1.5 font-mono text-[11.5px] text-fg-2 md:text-[12px]">
          <span className="dot dot-ok" aria-hidden="true" />{VERSION_TAG}
        </motion.p>

        <h1 id="hero-title" className="mt-7 max-w-[17ch] text-[clamp(40px,7vw,86px)] font-[660] leading-[.98] tracking-[-.05em] text-fg md:max-w-none">
          {WORDS.map(([w, hot, br], i) => (
            <React.Fragment key={i}>
              <motion.span className={`inline-block ${hot ? 'text-molten pb-[.08em]' : ''}`}
                {...(reduced ? {} : { initial: { opacity: 0, y: '0.3em' }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay: 0.1 + i * 0.05, ease: EASE } })}>
                {w}
              </motion.span>
              {br ? <br className="hidden md:inline" /> : null}
              {i < WORDS.length - 1 ? ' ' : ''}
            </React.Fragment>
          ))}
        </h1>

        <motion.p {...enter(0.55)} className="lede mt-6 max-w-[56ch]">
          Peça uma vez. O Maestro divide o trabalho entre <strong className="font-[600] text-fg-2">Claude Code</strong>, <strong className="font-[600] text-fg-2">Codex</strong> e
          mais de 8 IAs, cada uma na sua cópia do código, e a entrega chega testada e revisada para você aprovar.
        </motion.p>

        <motion.div {...enter(0.7)} className="mt-9">
          <DownloadButtons align="center" />
        </motion.div>
      </div>

      {/* A peça central: o app com uma sessão de verdade rodando (simulada) */}
      <div className="wrap relative mt-10 md:mt-16">
        <motion.div className="mx-auto max-w-[1180px]"
          {...(reduced ? {} : { initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 }, transition: { duration: 1, delay: 0.45, ease: EASE } })}>
          <AppDemo />
          <p className="mt-4 text-center font-mono text-[12px] text-fg-4">
            Demonstração simulada de uma sessão real. Clique em Aprovar e Integrar, ou deixe seguir sozinha.
          </p>
        </motion.div>

        <ul className="mx-auto mt-14 grid max-w-[1040px] gap-8 text-left sm:grid-cols-3 md:mt-20">
          {WHY.map(([ic, t, d]) => (
            <li key={t} className="flex gap-3">
              <Icon name={ic} className="mt-1 size-[18px] text-fg-3" />
              <div>
                <p className="text-[16px] font-[600] tracking-[-.01em] text-fg">{t}</p>
                <p className="mt-1 text-[14.5px] leading-relaxed text-fg-3">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
