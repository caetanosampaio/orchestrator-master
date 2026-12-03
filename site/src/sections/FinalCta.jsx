import React from 'react';
import DownloadButtons from '../components/ui/DownloadButtons.jsx';
import Smith from '../components/smith/Smith.jsx';
import { Chapter, Reveal } from '../components/ui/motion.jsx';

const REQS = ['Windows 10 e 11', 'macOS (Intel; Apple Silicon em validação)', 'Git instalado', 'Uma assinatura de IA'];

/** Chamada final (#baixar, alvo dos botões de download): o ferreiro, o título grande e o calor da forja vindo de baixo. */
export default function FinalCta() {
  return (
    <Chapter id="baixar" labelledBy="baixar-title" className="!py-28 md:!py-40">
      <div aria-hidden="true" className="forge-heat" />
      <div className="wrap flex flex-col items-center text-center">
        <Reveal><Smith stage={4} mood="working" scale={3} /></Reveal>
        <Reveal delay={0.05}><h2 id="baixar-title" className="mt-8 text-[clamp(44px,8vw,96px)] font-[650] leading-[1] tracking-[-.05em]">Acenda a sua forja.</h2></Reveal>
        <Reveal delay={0.1}><p className="lede mx-auto mt-6 max-w-[46ch]">Baixe o FORGE, conecte a assinatura de IA que você já usa e escolha a pasta do projeto.</p></Reveal>
        <Reveal delay={0.14} className="mt-10"><DownloadButtons align="center" /></Reveal>
        <ul aria-label="Requisitos" className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] text-fg-4">
          {REQS.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
    </Chapter>
  );
}
