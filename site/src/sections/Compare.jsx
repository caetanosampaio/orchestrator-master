import React from 'react';
import { ForgeGlyph, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading } from '../components/ui/motion.jsx';
import { COMPARE } from '../data.js';

const cell = 'border-t border-white/[.08] px-5 py-5';

/** FORGE x IDEs e chats com IA. No celular, a tabela rola de lado dentro da própria região. */
export default function Compare() {
  return (
    <Chapter id="comparar" labelledBy="comparar-title">
      <div className="wrap">
        <SectionHeading center kicker="Comparação" id="comparar-title" title="Feito para agentes, não adaptado para eles."
          sub="IDEs e chats com IA foram pensados para uma conversa por vez. O FORGE foi feito para vários agentes trabalharem juntos." />
        <Reveal className="mx-auto mt-14 max-w-[980px]">
          <div className="overflow-hidden rounded-2xl border border-white/[.08]">
            <div tabIndex={0} role="region" aria-label="Tabela de comparação" className="overflow-x-auto rounded-2xl outline-offset-[-3px]">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[15px]">
                <caption className="sr-only">Comparação entre o FORGE e IDEs ou chats com IA</caption>
                <colgroup><col className="w-[32%]" /><col className="w-[36%]" /><col className="w-[32%]" /></colgroup>
                <thead>
                  <tr>
                    <td className="px-5 py-5" />
                    <th scope="col" className="bg-white/[.05] px-5 py-5 text-[17px] font-semibold text-fg"><span className="inline-flex items-center gap-2.5"><ForgeGlyph className="size-6" />FORGE</span></th>
                    <th scope="col" className="px-5 py-5 font-medium text-fg-3">IDEs e chats com IA</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([what, us, them]) => (
                    <tr key={what}>
                      <th scope="row" className={`${cell} font-medium text-fg-2`}>{what}</th>
                      <td className={`${cell} bg-white/[.05] text-fg`}><span className="flex items-start gap-2.5"><Icon name="check" className="mt-1 size-4 text-st-ok" />{us}</span></td>
                      <td className={`${cell} text-fg-3`}><span className="flex items-start gap-2.5"><span aria-hidden="true" className="w-4 text-center text-fg-4">–</span>{them}</span></td>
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
