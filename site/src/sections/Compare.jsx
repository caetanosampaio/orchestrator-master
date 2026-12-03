import React from 'react';
import { ForgeGlyph, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { Accent, card } from './demos/ui.jsx';
import { COMPARE } from '../data.js';

/** FORGE x IDEs e chats com IA. No celular, a tabela rola de lado dentro da própria região. */
export default function Compare() {
  return (
    <Chapter id="comparar" labelledBy="comparar-title">
      <div className="wrap">
        <SectionHeading center kicker="Comparação" id="comparar-title"
          title={<>Feito para agentes, <Accent>não adaptado para eles.</Accent></>}
          sub="IDEs e chats com IA foram pensados para uma conversa por vez. O FORGE foi feito para vários agentes trabalharem juntos, cada um na sua cópia do código." />
        <Reveal className="mt-12">
          <div className={`${card} overflow-hidden`}>
            <div tabIndex={0} role="region" aria-label="Tabela de comparação" className="overflow-x-auto rounded-2xl outline-offset-[-3px]">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[15px]">
                <caption className="sr-only">Comparação entre o FORGE e IDEs ou chats com IA</caption>
                <colgroup><col className="w-[31%]" /><col className="w-[38%]" /><col className="w-[31%]" /></colgroup>
                <thead>
                  <tr className="text-[14px]">
                    <th scope="col" className="px-5 py-4 font-semibold text-fg-3">Recurso</th>
                    <th scope="col" className="bg-ember-300/10 px-5 py-4 font-semibold text-ember-200"><span className="inline-flex items-center gap-2.5"><ForgeGlyph className="size-6" />FORGE</span></th>
                    <th scope="col" className="px-5 py-4 font-semibold text-fg-2">IDEs e chats com IA</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([what, us, them]) => (
                    <tr key={what}>
                      <th scope="row" className="border-t border-white/10 px-5 py-4 font-medium text-fg">{what}</th>
                      <td className="border-t border-white/10 bg-ember-300/[.06] px-5 py-4 text-fg"><span className="flex items-start gap-2.5"><Icon name="check" className="mt-1 size-4 text-ember-300" />{us}</span></td>
                      <td className="border-t border-white/10 px-5 py-4 text-fg-3">{them}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-center text-[13px] text-fg-3 sm:hidden" aria-hidden="true">deslize a tabela para o lado →</p>
        </Reveal>
      </div>
    </Chapter>
  );
}
