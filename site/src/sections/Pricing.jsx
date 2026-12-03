import React, { Fragment, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import Button from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { PLANOS } from '../data.js';
import { Accent, Btn, EASE, card } from './demos/ui.jsx';
import Billing from './pricing/Billing.jsx';
import { MATRIX } from './pricing/matrix.js';

/** Célula da matriz: incluído, não incluído ou o texto de como está incluído. */
function Cell({ v }) {
  if (v === true) return <><Icon name="check" className="mx-auto size-4 text-ember-300" /><span className="sr-only">incluído</span></>;
  if (v === false) return <><span aria-hidden="true">—</span><span className="sr-only">não incluído</span></>;
  return <span>{v}</span>;
}

/** Um plano: preço que troca entre mensal e anual e o que vem nele. */
function Plan({ p, bill, i }) {
  const reduced = useReducedMotion(), price = p[bill] ?? p.mensal, hl = !!p.destaque;
  return (
    <Reveal as="li" delay={i * 0.08} className="flex">
      <article aria-labelledby={`plano-${i}`} className={`flex w-full flex-col rounded-2xl border p-6 sm:p-7 ${hl ? 'border-ember-300/55 bg-ember-300/[.06]' : 'border-white/10 bg-ink-900/70'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`plano-${i}`} className="text-[22px] font-semibold text-fg">{p.nome}</h3>
          {p.selo && <span className="rounded-[999px] border border-ember-300/50 bg-ember-300/15 px-2.5 py-0.5 text-[12px] font-semibold text-ember-200">{p.selo}</span>}
        </div>
        <p className="mt-2 min-h-[48px] text-[14.5px] text-fg-2">{p.descricao}</p>
        <p className="mt-4 flex h-[52px] items-end gap-1.5 overflow-hidden">
          <motion.span key={price.preco} className="text-[42px] font-semibold leading-none tabular-nums text-fg" initial={reduced ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: EASE }}>{price.preco}</motion.span>
          {price.periodo && <span className="mb-1 text-[14px] text-fg-3">{price.periodo}</span>}
        </p>
        <p className="mt-1.5 min-h-[40px] text-[13px] text-fg-3">{price.nota ?? ''}</p>
        <Button variant={hl ? 'molten' : 'ghost'} href={p.link || '#baixar'} className="mt-3">{p.botao}</Button>
        <ul className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-6">
          {p.itens.map((it) => <li key={it.t} className="flex gap-2.5 text-[14.5px]"><Icon name="check" className="mt-1 size-4 text-ember-300" /><span className="text-fg-2"><b className="font-semibold text-fg">{it.t}</b>{it.d && `: ${it.d}`}</span></li>)}
        </ul>
      </article>
    </Reveal>
  );
}

export default function Pricing() {
  const reduced = useReducedMotion(), [bill, setBill] = useState('mensal'), [open, setOpen] = useState(false);
  const proCol = Math.max(0, PLANOS.findIndex((p) => p.destaque));
  return (
    <Chapter id="planos" labelledBy="planos-title">
      <div className="wrap">
        <SectionHeading center kicker="Planos" id="planos-title"
          title={<>Escolha o seu <Accent>plano.</Accent></>}
          sub="A assinatura de IA continua a sua, com o provedor. O plano do FORGE é o que coordena a equipe." />
        <Reveal delay={0.1} className="mt-8 flex justify-center"><Billing value={bill} onChange={setBill} /></Reveal>
        <ul className="mt-10 grid gap-4 lg:grid-cols-3 lg:items-stretch">{PLANOS.map((p, i) => <Plan key={p.nome} p={p} bill={bill} i={i} />)}</ul>
        <p className="mt-6 text-center text-[14px] text-fg-3">Preços em reais. A assinatura de IA (Claude, ChatGPT ou outra das mais de 8 compatíveis) é contratada à parte, com o próprio provedor.</p>
        <div className="mt-6 flex justify-center">
          <Btn variant="ghost" className="!min-h-10" aria-expanded={open} aria-controls="planos-matriz" onClick={() => setOpen((x) => !x)}>{open ? 'Esconder a comparação' : 'Ver todos os recursos'}<Icon name="chev" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} /></Btn>
        </div>
        <div id="planos-matriz">
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE }}>
                <h3 className="mt-10 text-center text-[24px] font-semibold text-fg">Compare os planos</h3>
                <div className={`${card} mt-5 overflow-hidden`}>
                  <div tabIndex={0} role="region" aria-label="Compare os planos" className="overflow-x-auto rounded-2xl outline-offset-[-3px]">
                    <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-[14.5px]">
                      <caption className="sr-only">Recursos de cada plano do FORGE: {PLANOS.map((p) => p.nome).join(', ')}</caption>
                      <thead><tr><th scope="col" className="w-[40%] px-4 py-4 font-semibold text-fg-3">Recurso</th>{PLANOS.map((p, i) => <th key={p.nome} scope="col" className={`w-[20%] px-3 py-4 text-center font-semibold text-fg ${i === proCol ? 'bg-ember-300/10' : ''}`}>{p.nome}</th>)}</tr></thead>
                      <tbody>
                        {MATRIX.map((g) => (
                          <Fragment key={g.cat}>
                            <tr><th scope="rowgroup" colSpan={PLANOS.length + 1} className="border-t border-white/10 bg-ink-950 px-4 py-2.5 text-[13px] font-semibold text-ember-300"><span className="inline-flex items-center gap-2"><Icon name={g.icon} className="size-4" />{g.cat}</span></th></tr>
                            {g.rows.map((r) => (
                              <tr key={r.t}>
                                <th scope="row" className="border-t border-white/10 px-4 py-3 font-medium text-fg">{r.t}<small className="mt-0.5 block text-[13px] font-normal text-fg-3">{r.d}</small></th>
                                {r.v.slice(0, PLANOS.length).map((v, i) => <td key={i} className={`border-t border-white/10 px-3 py-3 text-center text-[13.5px] text-fg-2 ${i === proCol ? 'bg-ember-300/[.06]' : ''}`}><Cell v={v} /></td>)}
                              </tr>
                            ))}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Chapter>
  );
}
