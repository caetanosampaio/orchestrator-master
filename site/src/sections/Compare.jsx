import React from 'react';
import { ForgeGlyph } from '../components/ui/Icon.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { starsScene } from '../pixel/scenes/night.js';
import { COMPARE } from '../data.js';

/** FORGE x IDEs e chats com IA, numa placa sob as estrelas. No celular, a tabela rola de lado dentro da própria região. */
export default function Compare() {
  return (
    <Chapter id="comparar" labelledBy="comparar-title" scene={starsScene}>
      <div className="wrap">
        <SectionHeading center icon="star" kicker="Comparação" id="comparar-title"
          title={<span className="t-hard">Feito para agentes, <span className="text-molten">não adaptado para eles.</span></span>}
          sub="IDEs e chats com IA foram pensados para uma conversa por vez. O FORGE foi feito para vários agentes trabalharem juntos, cada um na sua cópia do código." />
        <Reveal className="mt-12">
          <div className="parch light p-3 sm:p-6">
            <div tabIndex={0} role="region" aria-label="Tabela de comparação" className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[16px]">
                <caption className="sr-only">Comparação entre o FORGE e IDEs ou chats com IA</caption>
                <colgroup><col className="w-[31%]" /><col className="w-[38%]" /><col className="w-[31%]" /></colgroup>
                <thead>
                  <tr className="font-pixel text-[27px]">
                    <th scope="col" className="px-4 py-4 font-[600] text-fg-3">Recurso</th>
                    <th scope="col" className="border-x-[3px] border-t-[3px] border-[#ffc95c] bg-[#ffc95c] px-5 py-4 font-[700] text-[#24123c]"><span className="inline-flex items-center gap-2.5"><ForgeGlyph className="size-7" />FORGE</span></th>
                    <th scope="col" className="px-5 py-4 font-[600] text-fg-2">IDEs e chats com IA</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([what, us, them], i) => (
                    <tr key={what}>
                      <th scope="row" className="border-t-[3px] border-[#3a2d70] px-4 py-4 font-[560] text-fg">{what}</th>
                      <td className={`border-x-[3px] border-t-[3px] border-x-[#ffc95c] border-t-[#4c3c8a] bg-[#2c2258] px-5 py-4 text-fg ${i === COMPARE.length - 1 ? 'border-b-[3px] border-b-[#ffc95c]' : ''}`}><span className="flex items-start gap-2.5"><PixelIcon name="check" size={22} className="mt-0.5" />{us}</span></td>
                      <td className="border-t-[3px] border-[#3a2d70] px-5 py-4 text-fg-2">{them}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-4 text-center text-[13px] text-fg-3 sm:hidden" aria-hidden="true">deslize a tabela para o lado →</p>
        </Reveal>
      </div>
    </Chapter>
  );
}
