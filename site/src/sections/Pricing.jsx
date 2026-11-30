import React, { Fragment, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import Button from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { PLANOS } from '../data.js';
import { RadioGroup } from './smith/controls.jsx';
import { MATRIX } from './pricing/matrix.js';

const ease = [0.2, 0.8, 0.2, 1];
const BILLS = [{ value: 'mensal', label: 'Mensal' }, { value: 'anual', label: 'Anual', ariaLabel: 'Anual, economize 20%' }];

/** Célula da matriz: incluído (check), não incluído (traço) ou o texto de como está incluído. */
function Cell({ v }) {
  if (v === true) return <><Icon name="check" className="mx-auto size-4 text-ember-300" /><span className="sr-only">incluído</span></>;
  if (v === false) return <><span aria-hidden="true" className="text-fg-4">—</span><span className="sr-only">não incluído</span></>;
  return <span>{v}</span>;
}

/** Cartão de plano: preço que troca com animação entre mensal e anual; o destaque ganha moldura em feixe e selo. */
function Plan({ p, bill, i }) {
  const reduced = useReducedMotion();
  const price = p[bill] ?? p.mensal;
  const hl = !!p.destaque;
  return (
    <Reveal as="li" delay={i * 0.07} className="flex">
      <article aria-labelledby={`plano-${i}`}
        className={`relative flex w-full flex-col rounded-2xl border p-6 sm:p-7 ${hl
          ? 'border-white/25 bg-ink-800'
          : 'border-white/[.08] bg-ink-850/80'}`}>
        {p.selo && (
          <span className="absolute -top-3 left-6 z-[2] rounded-full bg-paper px-3 py-1 font-mono text-[11px] font-[600] uppercase tracking-[.12em] text-paper-ink">
            {p.selo}
          </span>
        )}
        <h3 id={`plano-${i}`} className="text-[20px] tracking-[-.02em]">{p.nome}</h3>
        <p className="mt-1.5 min-h-[44px] text-[14.5px] text-fg-3">{p.descricao}</p>

        <div className="mt-5 flex h-[54px] items-end gap-1.5 overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={price.preco} className="text-[44px] font-[650] leading-none tracking-[-.045em] text-fg"
              initial={reduced ? false : { y: 28, opacity: 0, filter: 'blur(6px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
              exit={reduced ? undefined : { y: -28, opacity: 0, filter: 'blur(6px)' }} transition={{ duration: 0.4, ease }}>
              {price.preco}
            </motion.span>
          </AnimatePresence>
          {price.periodo && <span className="mb-1 text-[14px] text-fg-3">{price.periodo}</span>}
        </div>
        <p className="mt-1.5 min-h-[36px] font-mono text-[12px] leading-[18px] text-fg-4">{price.nota ?? ''}</p>

        <Button variant={hl ? 'molten' : 'ghost'} href={p.link || '#baixar'} className="mt-6 w-full">{p.botao}</Button>

        <ul className="mt-7 flex flex-col gap-3 border-t border-white/[.07] pt-6">
          {p.itens.map((it) => (
            <li key={it.t} className="flex gap-3 text-[14.5px]">
              <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${hl ? 'bg-ember-500/20 text-ember-200' : 'bg-white/[.06] text-fg-2'}`}>
                <Icon name="check" className="size-3.5" />
              </span>
              <span><b className="font-[560] text-fg">{it.t}</b>{it.d && <span className="text-fg-3"> · {it.d}</span>}</span>
            </li>
          ))}
        </ul>
      </article>
    </Reveal>
  );
}

export default function Pricing() {
  const reduced = useReducedMotion();
  const [bill, setBill] = useState('mensal');
  const [open, setOpen] = useState(false);
  const proCol = Math.max(0, PLANOS.findIndex((p) => p.destaque));

  return (
    <section id="planos" aria-labelledby="planos-title" className="section">
      <div className="wrap">
        <SectionHeading center kicker="Planos" id="planos-title"
          title={<>Escolha o plano <span className="text-molten">da sua rotina.</span></>}
          sub="A assinatura de IA continua a sua, com o provedor. O plano do FORGE é o que coordena a equipe." />

        {/* mensal / anual: indicador que desliza entre as opções */}
        <Reveal delay={0.1} className="mt-8 flex justify-center">
          <RadioGroup label="Forma de cobrança" value={bill} onChange={setBill} options={BILLS}
            className="inline-flex gap-1 rounded-full border border-white/[.08] bg-ink-950/60 p-1"
            itemClass={(on) => `relative h-10 rounded-full px-5 text-[14px] font-[550] transition-colors ${on ? 'text-ink-950' : 'text-fg-3 hover:text-fg'}`}
            renderItem={(o, on) => (
              <>
                {on && <motion.span layoutId="planos-bill-pill" className="absolute inset-0 rounded-full bg-paper shadow-[0_6px_24px_-8px_rgb(255_255_255/.35)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative inline-flex items-center gap-2">
                  {o.label}
                  {o.value === 'anual' && (
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-wider ${on ? 'bg-ember-600 text-white' : 'bg-ember-500/15 text-ember-200'}`}>economize 20%</span>
                  )}
                </span>
              </>
            )} />
        </Reveal>

        <ul className="mt-12 grid gap-5 lg:grid-cols-3 lg:items-stretch">
          {PLANOS.map((p, i) => <Plan key={p.nome} p={p} bill={bill} i={i} />)}
        </ul>

        <p className="mt-6 text-center text-[13.5px] text-fg-4">Preços em reais. A assinatura de IA (Claude, ChatGPT ou outra das mais de 8 compatíveis) é contratada à parte, com o próprio provedor.</p>

        {/* matriz completa, recolhida por padrão */}
        <Reveal className="mt-10 flex flex-col items-center">
          <button type="button" aria-expanded={open} aria-controls="planos-matriz" onClick={() => setOpen((x) => !x)}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[.03] px-5 text-[15px] font-[550] text-fg transition-colors hover:border-white/20 hover:bg-white/[.06]">
            {open ? 'Esconder a comparação' : 'Ver todos os recursos'}
            <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3, ease }} className="inline-flex"><Icon name="chev" className="size-4" /></motion.span>
          </button>
        </Reveal>
        <div id="planos-matriz">
          <AnimatePresence initial={false}>
            {open && (
              <motion.div key="m" className="overflow-hidden"
                initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.45, ease }}>
                <h3 className="mt-10 text-center text-[22px] tracking-[-.03em]">Compare os planos</h3>
                <div tabIndex={0} role="region" aria-label="Compare os planos" className="mt-6 overflow-x-auto rounded-2xl border border-white/[.07] bg-ink-850/60">
                  <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-[14px]">
                    <caption className="sr-only">Recursos de cada plano do FORGE: {PLANOS.map((p) => p.nome).join(', ')}</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="w-[40%] px-4 py-4 font-mono text-[11.5px] font-normal uppercase tracking-[.14em] text-fg-4">Recurso</th>
                        {PLANOS.map((p, i) => (
                          <th key={p.nome} scope="col" className={`w-[20%] px-3 py-4 text-center text-[15px] font-[600] ${i === proCol ? 'bg-ember-500/[.08] text-ember-200' : 'text-fg'}`}>{p.nome}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {MATRIX.map((g) => (
                        <Fragment key={g.cat}>
                          <tr>
                            <th scope="rowgroup" colSpan={PLANOS.length + 1} className="border-t border-white/[.08] bg-white/[.025] px-4 py-2.5 text-[13px] font-[600] text-fg">
                              <span className="inline-flex items-center gap-2"><Icon name={g.icon} className="size-4 text-ember-300" />{g.cat}</span>
                            </th>
                          </tr>
                          {g.rows.map((r) => (
                            <tr key={r.t}>
                              <th scope="row" className="border-t border-white/[.05] px-4 py-3 font-[500] text-fg-2">
                                {r.t}<small className="mt-0.5 block text-[12.5px] font-normal text-fg-4">{r.d}</small>
                              </th>
                              {r.v.slice(0, PLANOS.length).map((v, i) => (
                                <td key={i} className={`border-t border-white/[.05] px-3 py-3 text-center text-[13.5px] ${i === proCol ? 'bg-ember-500/[.05] text-fg' : 'text-fg-2'}`}><Cell v={v} /></td>
                              ))}
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
