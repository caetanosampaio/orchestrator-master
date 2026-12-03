import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import { VERSION_TAG } from '../data.js';
import AppDemo from './hero/AppDemo.jsx';

const EASE = [0.2, 0.8, 0.2, 1];

/** Topo: título, chamada para baixar e, como peça central, a janela do FORGE com a grade de agentes trabalhando. */
export default function Hero() {
  const reduced = useReducedMotion();
  const enter = (delay, y = 14) => (reduced ? {} : { initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay, ease: EASE } });
  return (
    <section id="topo" aria-labelledby="hero-title" className="relative overflow-x-clip pb-16 pt-[116px] md:pb-24 md:pt-[148px]">
      <div aria-hidden="true" className="bg-grid pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="glow" />
      <div className="wrap flex flex-col items-center text-center">
        <motion.p {...enter(0)} className="kicker !self-center text-center !text-[12.5px]"><span className="dot dot-ok" aria-hidden="true" />{VERSION_TAG}</motion.p>
        <motion.h1 id="hero-title" {...enter(0.08)} className="mt-7 max-w-[17ch] text-[clamp(38px,6.4vw,76px)] font-[650] leading-[1.02] tracking-[-.048em]">
          Sua equipe de agentes de&nbsp;IA, <span className="text-molten">forjando em paralelo.</span>
        </motion.h1>
        <motion.p {...enter(0.18)} className="lede mt-6 max-w-[58ch]">
          Peça uma vez. O Maestro divide o trabalho entre Claude Code, Codex e mais de 8 IAs, cada uma na sua cópia do código, e a entrega chega testada e revisada.
        </motion.p>
        <motion.div {...enter(0.28)} className="mt-8"><DownloadButtons align="center" /></motion.div>
      </div>
      <motion.div {...enter(0.4, 36)} className="wrap mt-8 md:mt-12">
        <AppDemo />
        <p className="mt-4 text-center text-[13px] text-fg-4">Demonstração simulada, com o visual do app. Nada roda de verdade nesta página.</p>
      </motion.div>
    </section>
  );
}
