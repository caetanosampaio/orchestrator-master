import React from 'react';
import { AiLogo } from '../components/ui/Icon.jsx';
import Marquee from '../components/ui/Marquee.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal } from '../components/ui/motion.jsx';
import { soilScene } from '../pixel/scenes/night.js';
import { AIS } from '../data.js';
import AppDemo from './hero/AppDemo.jsx';

/** Os três motivos para testar (ícone, título, texto). */
const WHY = [
  ['key', 'Sua assinatura, seus agentes', 'Claude Code, Codex e mais de 8 IAs com o plano que você já paga. Sem chave de API.'],
  ['lanes', 'Cada agente na sua cópia', 'Worktrees do git isolados: ninguém pisa no código do outro.'],
  ['seal', 'O comando é seu', 'O Maestro divide e cobra as entregas. Você decide o que aprovar e quanta autonomia dar.'],
];
const CLOTH = ['#6e2a2c', '#0e4a48', '#1a3f72', '#202e76', '#382276', '#54266c', '#2c3c58', '#42305e', '#523624', '#2a4836'];

/** Embaixo do vale: os estandartes das IAs, a janela do app em ação e os três motivos. */
export default function Underground() {
  return (
    <Chapter scene={soilScene} beam={false} labelledBy="ias-title" className="!pt-0 !pb-28">
      <h2 id="ias-title" className="sr-only">O FORGE em ação</h2>
      <div className="relative h-[10px] bg-[#2c2258]" style={{ boxShadow: 'inset 0 3px 0 #4c3c8a, inset 0 -3px 0 #140d26, 0 3px 0 #140d26' }} aria-hidden="true" />
      <ul className="sr-only">{AIS.map((ai) => <li key={ai.id}>{ai.name}</li>)}</ul>
      <div aria-hidden="true" style={{ '--gap': '1.75rem' }}>
        <Marquee duration={60} className="!justify-center">
          {AIS.map((ai, i) => (
            <span key={ai.id} className="pennant flex w-[104px] shrink-0 flex-col items-center gap-2.5 pb-9 pt-5" style={{ background: CLOTH[i % CLOTH.length], boxShadow: 'inset 5px 0 0 #ffffff26, inset -5px 0 0 #00000033, inset 0 5px 0 #140d26', animationDelay: `${-i * 0.7}s` }}>
              <span className="grid size-11 place-items-center bg-[#120c2a]" style={{ boxShadow: '0 -3px 0 #120c2a, 0 3px 0 #120c2a, -3px 0 0 #120c2a, 3px 0 0 #120c2a' }}><AiLogo id={ai.id} className="size-7 text-fg" /></span>
              <span className="font-pixel text-[20px] text-white">{ai.short}</span>
            </span>
          ))}
        </Marquee>
      </div>
      <div className="wrap mt-6">
        <Reveal><p className="text-center font-pixel text-[27px] text-ember-200 t-hard">Funciona com as assinaturas que você já tem: mais de 8 IAs</p></Reveal>
        <Reveal delay={0.08} className="mt-10"><AppDemo /></Reveal>
        <p className="mt-5 text-center text-[13.5px] text-fg-3">Demonstração simulada, com o visual do app. Nada roda de verdade nesta página.</p>
        <ul className="mt-14 grid gap-7 md:grid-cols-3">
          {WHY.map(([icon, t, d], i) => (
            <Reveal as="li" key={t} delay={i * 0.08} className="flex gap-4">
              <span className="pix grid size-16 shrink-0 place-items-center bg-[#3a226e]" style={{ '--p': '4px' }}><PixelIcon name={icon} size={48} /></span>
              <span><b className="block font-pixel text-[30px] font-[600] leading-tight text-fg">{t}</b><span className="mt-1.5 block text-[15.5px] text-fg-2">{d}</span></span>
            </Reveal>
          ))}
        </ul>
      </div>
    </Chapter>
  );
}
