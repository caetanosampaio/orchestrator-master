import React, { Fragment, useState } from 'react';
import Button from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal, motion, useReducedMotion, EASE } from '../components/ui/motion.jsx';
import { PLANOS } from '../data.js';
import Billing from './pricing/Billing.jsx';
import { MATRIX } from './pricing/matrix.js';

/** Célula da matriz: incluído, não incluído ou o texto de como está incluído. */
function Cell({ v }) {
  if (v === true) return <><Icon name="check" className="mx-auto size-4" /><span className="sr-only">incluído</span></>;
  if (v === false) return <><span aria-hidden="true">—</span><span className="sr-only">não incluído</span></>;
  return <span>{v}</span>;
}

/** Um plano: o preço troca entre mensal e anual. O destaque (Pro) vem em tinta, a única superfície escura dos cartões. */
function Plan({ p, bill, i }) {
  const reduced = useReducedMotion(), price = p[bill] ?? p.mensal, hl = !!p.destaque;
  return (
    <Reveal as="li" delay={i * 0.08} className="flex">
      <article aria-labelledby={`plano-${i}`} className={`flex w-full flex-col rounded-2xl border p-6 sm:p-8 ${hl ? 'border-ink bg-ink text-bg' : 'border-line bg-card'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`plano-${i}`} className={`text-[28px] ${hl ? '!text-bg' : ''}`}>{p.nome}</h3>
          {p.selo && <span className="rounded-full bg-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink">{p.selo}</span>}
        </div>
        <p className={`mt-2 min-h-[52px] text-[15px] ${hl ? 'text-bg/80' : 'text-ink-2'}`}>{p.descricao}</p>
        <p className="mt-4 flex h-[64px] items-end gap-1.5 overflow-hidden">
          <motion.span key={price.preco} className="text-[54px] font-[620] leading-none tracking-[-.05em] tabular-nums" initial={reduced ? false : { y: 28, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: EASE }}>{price.preco}</motion.span>
          {price.periodo && <span className={`mb-1.5 text-[15px] ${hl ? 'text-bg/75' : 'text-ink-3'}`}>{price.periodo}</span>}
        </p>
        <p className={`mt-1.5 min-h-[40px] text-[13.5px] ${hl ? 'text-bg/75' : 'text-ink-3'}`}>{price.nota ?? ''}</p>
        <a href={p.link || '#baixar'} className={`mt-3 inline-flex h-12 items-center justify-center rounded-xl px-5 text-[16px] font-[580] no-underline transition-colors ${hl ? 'bg-bg text-ink hover:bg-white' : 'border border-ink/80 text-ink hover:bg-ink hover:text-bg'}`}>{p.botao}</a>
        <ul className={`mt-6 flex flex-col gap-3 border-t pt-6 ${hl ? 'border-bg/20' : 'border-line'}`}>
          {p.itens.map((it) => <li key={it.t} className="flex gap-2.5 text-[15px]"><Icon name="check" className="mt-1 size-4" /><span className={hl ? 'text-bg/85' : 'text-ink-2'}><b className={`font-semibold ${hl ? 'text-bg' : 'text-ink'}`}>{it.t}</b>{it.d && `: ${it.d}`}</span></li>)}
        </ul>
      </article>
    </Reveal>
  );
}

export default function Pricing() {
  const reduced = useReducedMotion(), [bill, setBill] = useState('mensal'), [open, setOpen] = useState(false);
  const proCol = Math.max(0, PLANOS.findIndex((p) => p.destaque));
  return (
    <section id="planos" aria-labelledby="planos-t" className="section">
      <div className="wrap">
        <Reveal><h2 id="planos-t" className="giant max-w-[12ch]">Preço simples, em reais.</h2></Reveal>
        <Reveal delay={0.05}><p className="lede mt-6 max-w-[46ch]">A assinatura de IA continua a sua, com o provedor. O plano do FORGE é o que coordena a equipe.</p></Reveal>
        <Reveal delay={0.1} className="mt-8"><Billing value={bill} onChange={setBill} /></Reveal>
        <ul className="mt-10 grid gap-4 lg:grid-cols-3 lg:items-stretch">{PLANOS.map((p, i) => <Plan key={p.nome} p={p} bill={bill} i={i} />)}</ul>
        <p className="mt-6 text-[14.5px] text-ink-3">Preços em reais. A assinatura de IA (Claude, ChatGPT ou outra das mais de 8 compatíveis) é contratada à parte, com o próprio provedor.</p>
        <div className="mt-6">
          <Button variant="ghost" size="sm" aria-expanded={open} aria-controls="planos-matriz" onClick={() => setOpen((x) => !x)}>{open ? 'Esconder a comparação' : 'Ver todos os recursos'}<Icon name="chev" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} /></Button>
        </div>
        <div id="planos-matriz">
          {open && (
            <motion.div initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
              <h3 className="mt-12 text-[32px]">Compare os planos</h3>
              <div className="card mt-5 overflow-hidden">
                <div tabIndex={0} role="region" aria-label="Compare os planos" className="overflow-x-auto outline-offset-[-3px]">
                  <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-[15px]">
                    <caption className="sr-only">Recursos de cada plano do FORGE: {PLANOS.map((p) => p.nome).join(', ')}</caption>
                    <thead><tr><th scope="col" className="w-[40%] px-4 py-4 font-semibold text-ink-3">Recurso</th>{PLANOS.map((p, i) => <th key={p.nome} scope="col" className={`w-[20%] px-3 py-4 text-center font-semibold ${i === proCol ? 'bg-line/60' : ''}`}>{p.nome}</th>)}</tr></thead>
                    <tbody>
                      {MATRIX.map((g) => (
                        <Fragment key={g.cat}>
                          <tr><th scope="rowgroup" colSpan={PLANOS.length + 1} className="border-t border-line bg-bg px-4 py-2.5 text-[13px] font-semibold uppercase tracking-[.1em] text-ink-3"><span className="inline-flex items-center gap-2"><Icon name={g.icon} className="size-4" />{g.cat}</span></th></tr>
                          {g.rows.map((r) => (
                            <tr key={r.t}>
                              <th scope="row" className="border-t border-line px-4 py-3 font-medium">{r.t}<small className="mt-0.5 block text-[13px] font-normal text-ink-3">{r.d}</small></th>
                              {r.v.slice(0, PLANOS.length).map((v, i) => <td key={i} className={`border-t border-line px-3 py-3 text-center text-[14px] text-ink-2 ${i === proCol ? 'bg-line/40' : ''}`}><Cell v={v} /></td>)}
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
        </div>
      </div>
    </section>
  );
}
