import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { steps } from '../components/ui/motion.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { valleyScene } from '../pixel/scenes/dawn.js';
import { VERSION_TAG } from '../data.js';

/** O topo: o vale da forja à noite, com o título no céu e o ferreiro do app martelando ao luar. */
export default function Hero() {
  const reduced = useReducedMotion();
  const enter = (delay) => (reduced ? {} : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay, ease: steps(6) } });
  return (
    <section id="topo" aria-labelledby="hero-title" className="relative flex min-h-[max(100svh,960px)] flex-col overflow-clip sm:min-h-[max(100svh,780px)]">
      <PixelScene scene={valleyScene} label="Um vale em pixel art à noite: a lua brilha sobre um lago entre montanhas, um moinho gira e um ferreiro martela na bigorna ao lado da forja acesa." />
      <div className="wrap pt-[104px] md:pt-[120px]">
        <motion.p {...enter(0)} className="kicker max-sm:!text-[18px]"><PixelIcon name="moon" size={24} />{VERSION_TAG}</motion.p>
        <motion.h1 id="hero-title" {...enter(0.1)} className="t-hero mt-6 text-[clamp(58px,7.4vw,124px)] leading-[.84] [text-wrap:wrap]">
          Sua equipe de agentes<br className="max-lg:hidden" /> de IA, <span className="text-molten">forjando</span><br className="max-lg:hidden" /> em paralelo.
        </motion.h1>
        <motion.p {...enter(0.22)} className="lede t-soft mt-6 max-w-[46ch] font-[520] text-fg md:text-[20px]">
          Peça uma vez. O Maestro divide o trabalho entre Claude Code, Codex e mais de 8 IAs, cada uma na sua cópia do código, e a entrega chega testada e revisada.
        </motion.p>
        <motion.div {...enter(0.32)} className="mt-8"><DownloadButtons /></motion.div>
      </div>
    </section>
  );
}
