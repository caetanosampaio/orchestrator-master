import React from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import Marquee from '../components/ui/Marquee.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal } from '../components/ui/motion.jsx';
import { AIS } from '../data.js';

/** Os três motivos para testar (ícone, título, texto). */
const WHY = [
  ['key', 'Sua assinatura, seus agentes', 'Claude Code, Codex e mais de 8 IAs com o plano que você já paga. Sem chave de API.'],
  ['lanes', 'Cada agente na sua cópia', 'Worktrees do git isolados: ninguém pisa no código do outro.'],
  ['seal', 'O comando é seu', 'O Maestro divide e cobra as entregas. Você decide o que aprovar e quanta autonomia dar.'],
];

/** Logo abaixo do topo: a faixa das IAs compatíveis e os três motivos. */
export default function Underground() {
  return (
    <Chapter labelledBy="ias-title" className="!pt-14 !pb-16">
      <div className="wrap">
        <h2 id="ias-title" className="text-center text-[15px] font-[500] tracking-normal text-fg-3">Funciona com as assinaturas que você já tem: mais de 8 IAs</h2>
      </div>
      <ul className="sr-only">{AIS.map((ai) => <li key={ai.id}>{ai.name}</li>)}</ul>
      <div aria-hidden="true" className="mt-7" style={{ '--gap': '3rem' }}>
        <Marquee duration={50}>
          {AIS.map((ai) => (
            <span key={ai.id} className="flex shrink-0 items-center gap-2.5 text-[15px] font-[500] text-fg-3"><AiLogo id={ai.id} className="size-6 text-fg-2" />{ai.short}</span>
          ))}
        </Marquee>
      </div>
      <ul className="wrap mt-16 grid gap-4 md:grid-cols-3">
        {WHY.map(([icon, t, d], i) => (
          <Reveal as="li" key={t} delay={i * 0.08} className="panel p-6">
            <span className="grid size-11 place-items-center rounded-xl border border-white/10 bg-white/[.03]"><PixelIcon name={icon} size={26} /></span>
            <h3 className="mt-5 text-[18px]">{t}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-fg-3">{d}</p>
          </Reveal>
        ))}
      </ul>
    </Chapter>
  );
}
