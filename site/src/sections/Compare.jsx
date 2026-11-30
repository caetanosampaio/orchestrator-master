import React, { useLayoutEffect, useRef, useState } from 'react';
import { ForgeGlyph, Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { COMPARE } from '../data.js';

/**
 * FORGE x IDEs e chats com IA. A coluna do FORGE ganha um fundo claro e um contorno fino, desenhados numa camada
 * medida sobre a coluna (uma <table> não aceita borda contínua por coluna). No celular, a tabela rola de lado dentro da própria região.
 */
export default function Compare() {
  const reduced = useReducedMotion();
  const inner = useRef(null);
  const forgeTh = useRef(null);
  const [col, setCol] = useState(null);

  useLayoutEffect(() => {
    const box = inner.current, th = forgeTh.current; if (!box || !th) return undefined;
    const measure = () => { const a = box.getBoundingClientRect(), b = th.getBoundingClientRect(); setCol({ x: b.left - a.left, w: b.width }); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  return (
    <section id="comparar" aria-labelledby="comparar-title" className="section">
      <div className="wrap">
        <SectionHeading center kicker="Comparação" id="comparar-title"
          title={<>Feito para agentes, <span className="text-molten">não adaptado para eles.</span></>}
          sub="IDEs e chats com IA foram pensados para uma conversa por vez. O FORGE foi feito para vários agentes trabalharem juntos, cada um na sua cópia do código, com você decidindo o que entra." />

        <Reveal className="mt-12">
          <div tabIndex={0} role="region" aria-label="Tabela de comparação" className="overflow-x-auto rounded-2xl border border-white/[.07] bg-ink-850/60 [scrollbar-width:thin]">
            <div ref={inner} className="relative min-w-[620px] px-2 py-2 sm:px-3">
              {/* fundo claro e contorno fino da coluna FORGE */}
              {col && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-y-2 rounded-xl"
                  style={{ left: col.x, width: col.w, background: 'rgb(255 255 255 / .035)', boxShadow: 'inset 0 0 0 1px rgb(255 255 255 / .1)' }} />
              )}
              <table className="relative w-full border-separate border-spacing-0 text-left text-[15px]">
                <caption className="sr-only">Comparação entre o FORGE e IDEs ou chats com IA</caption>
                <colgroup><col className="w-[34%]" /><col className="w-[36%]" /><col className="w-[30%]" /></colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="px-4 py-4 font-mono text-[11.5px] font-normal uppercase tracking-[.14em] text-fg-4">Recurso</th>
                    <th scope="col" ref={forgeTh} className="px-5 py-4">
                      <span className="inline-flex items-center gap-2 text-[15px] font-[650] tracking-[.08em] text-fg">
                        <span aria-hidden="true" className="grid size-6 place-items-center rounded-md bg-paper text-paper-ink"><ForgeGlyph className="size-[17px]" /></span>FORGE
                      </span>
                    </th>
                    <th scope="col" className="px-4 py-4 text-[14px] font-[550] text-fg-3">IDEs e chats com IA</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map(([what, us, them], i) => (
                    <tr key={what} className="group">
                      <th scope="row" className="border-t border-white/[.06] px-4 py-3.5 font-[520] text-fg-2">{what}</th>
                      <td className="border-t border-ember-300/[.12] px-5 py-3.5 text-fg">
                        <span className="flex items-start gap-2.5">
                          <motion.span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-ember-500/20 text-ember-200 ring-1 ring-ember-400/40"
                            initial={reduced ? false : { scale: 0, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true, margin: '0px 0px -10% 0px' }}
                            transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.15 + i * 0.07 }}>
                            <Icon name="check" className="size-3.5" />
                          </motion.span>
                          <span>{us}</span>
                        </span>
                      </td>
                      <td className="border-t border-white/[.06] px-4 py-3.5 text-fg-3">{them}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-center font-mono text-[12px] text-fg-4 sm:hidden" aria-hidden="true">deslize a tabela para o lado →</p>
        </Reveal>
      </div>
    </section>
  );
}
