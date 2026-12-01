import React, { Fragment, useState } from 'react';
import Button from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import { Chapter, Reveal, SectionHeading, motion, steps, useReducedMotion } from '../components/ui/motion.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { awning, marketScene } from '../pixel/scenes/night.js';
import { PLANOS } from '../data.js';
import { RadioGroup } from './smith/controls.jsx';
import { MATRIX } from './pricing/matrix.js';

const BILLS = [{ value: 'mensal', label: 'Mensal' }, { value: 'anual', label: 'Anual', ariaLabel: 'Anual, economize 20%' }];
/** As cores do toldo de cada barraca (clara/escura de cada listra). */
const CLOTH = [
  { a: '#1d6484', a2: '#113e5c', b: '#8d96bc', b2: '#5a6290' },
  { a: '#b8782c', a2: '#7e4420', b: '#8a2f58', b2: '#561c40' },
  { a: '#4c36a0', a2: '#30216e', b: '#8d96bc', b2: '#5a6290' },
];

/** Célula da matriz: incluído, não incluído ou o texto de como está incluído. */
function Cell({ v }) {
  if (v === true) return <><PixelIcon name="check" size={22} className="mx-auto" /><span className="sr-only">incluído</span></>;
  if (v === false) return <><span aria-hidden="true">—</span><span className="sr-only">não incluído</span></>;
  return <span>{v}</span>;
}

/** Uma barraca da feira: toldo listrado, preço que troca entre mensal e anual e o que vem no plano. */
function Plan({ p, bill, i }) {
  const reduced = useReducedMotion(), price = p[bill] ?? p.mensal, hl = !!p.destaque;
  return (
    <Reveal as="li" delay={i * 0.07} className={`flex ${hl ? 'lg:-mt-5' : ''}`}>
      <article aria-labelledby={`plano-${i}`} className="parch light flex w-full flex-col px-6 pb-9 pt-[74px] sm:px-7">
        <div aria-hidden="true" className="absolute -inset-x-4 -top-5 h-[78px]"><PixelScene scene={awning} scale={3} props={CLOTH[i % CLOTH.length]} fps={1} /></div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`plano-${i}`} className="text-[44px] font-[700]">{p.nome}</h3>
          {p.selo && <span className="pix pix-sm inline-flex items-center gap-1.5 bg-[#d0487f] px-2.5 py-0.5 font-pixel text-[21px] text-white"><PixelIcon name="star" size={18} />{p.selo}</span>}
        </div>
        <p className="mt-1.5 min-h-[48px] text-[15px] text-fg-2">{p.descricao}</p>
        <p className="mt-4 flex h-[58px] items-end gap-1.5 overflow-hidden">
          <motion.span key={price.preco} className="font-pixel text-[76px] font-[700] leading-none text-fg" initial={reduced ? false : { y: 30 }} animate={{ y: 0 }} transition={{ duration: 0.25, ease: steps(5) }}>{price.preco}</motion.span>
          {price.periodo && <span className="mb-1 text-[15px] text-fg-3">{price.periodo}</span>}
        </p>
        <p className="mt-1.5 min-h-[40px] text-[13.5px] text-fg-3">{price.nota ?? ''}</p>
        <Button variant={hl ? 'molten' : 'ghost'} href={p.link || '#baixar'} className="mt-4">{p.botao}</Button>
        <ul className="mt-6 flex flex-col gap-3 border-t-[3px] border-dashed border-[#4c3c8a] pt-6">
          {p.itens.map((it) => <li key={it.t} className="flex gap-2.5 text-[15px]"><PixelIcon name="check" size={20} className="mt-0.5" /><span><b className="font-[620] text-fg">{it.t}</b>{it.d && <span className="text-fg-2">: {it.d}</span>}</span></li>)}
        </ul>
      </article>
    </Reveal>
  );
}

export default function Pricing() {
  const [bill, setBill] = useState('mensal'), [open, setOpen] = useState(false);
  const proCol = Math.max(0, PLANOS.findIndex((p) => p.destaque));
  return (
    <Chapter id="planos" labelledBy="planos-title" scene={marketScene} className="!pb-[300px] !pt-40">
      <div className="wrap">
        <SectionHeading center icon="lantern" kicker="Planos" id="planos-title"
          title={<span className="t-hard">Escolha a sua <span className="text-molten">barraca.</span></span>}
          sub="A assinatura de IA continua a sua, com o provedor. O plano do FORGE é o que coordena a equipe." />
        <Reveal delay={0.1} className="mt-8 flex justify-center">
          <RadioGroup label="Forma de cobrança" value={bill} onChange={setBill} options={BILLS} className="pix inline-flex bg-[#24154a]"
            itemClass={(on) => `flex h-12 items-center gap-2.5 px-5 font-pixel text-[25px] outline-offset-[-5px] ${on ? 'bg-[#ffb83d] text-[#2a0f2e]' : 'text-fg-2 hover:text-fg'}`}
            renderItem={(o, on) => <>{o.label}{o.value === 'anual' && <span className={`px-2 text-[20px] leading-tight ${on ? 'bg-[#8a2560] text-white' : 'bg-[#d0487f] text-white'}`}>economize 20%</span>}</>} />
        </Reveal>
        <ul className="mt-20 grid gap-x-8 gap-y-16 lg:grid-cols-3 lg:items-stretch">{PLANOS.map((p, i) => <Plan key={p.nome} p={p} bill={bill} i={i} />)}</ul>
        <p className="mt-9 text-center text-[14.5px] text-fg-2 t-soft">Preços em reais. A assinatura de IA (Claude, ChatGPT ou outra das mais de 8 compatíveis) é contratada à parte, com o próprio provedor.</p>
        <div className="mt-8 flex justify-center">
          <Button variant="ghost" aria-expanded={open} aria-controls="planos-matriz" onClick={() => setOpen((x) => !x)}>{open ? 'Esconder a comparação' : 'Ver todos os recursos'}<Icon name="chev" className={`size-4 ${open ? 'rotate-180' : ''}`} /></Button>
        </div>
        <div id="planos-matriz" hidden={!open}>
          <h3 className="t-hard mt-10 text-center text-[40px]">Compare os planos</h3>
          <div className="parch light mt-6 p-3 sm:p-5">
            <div tabIndex={0} role="region" aria-label="Compare os planos" className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-left text-[15px]">
                <caption className="sr-only">Recursos de cada plano do FORGE: {PLANOS.map((p) => p.nome).join(', ')}</caption>
                <thead><tr className="font-pixel text-[27px]"><th scope="col" className="w-[40%] px-4 py-4 font-[600] text-fg-3">Recurso</th>{PLANOS.map((p, i) => <th key={p.nome} scope="col" className={`w-[20%] px-3 py-4 text-center font-[700] text-fg ${i === proCol ? 'bg-[#4a3286]' : ''}`}>{p.nome}</th>)}</tr></thead>
                <tbody>
                  {MATRIX.map((g) => (
                    <Fragment key={g.cat}>
                      <tr><th scope="rowgroup" colSpan={PLANOS.length + 1} className="bg-[#2c2258] px-4 py-2 font-pixel text-[24px] font-[600] text-fg"><span className="inline-flex items-center gap-2"><Icon name={g.icon} className="size-4" />{g.cat}</span></th></tr>
                      {g.rows.map((r) => (
                        <tr key={r.t}>
                          <th scope="row" className="border-t-2 border-[#3a2d70] px-4 py-3 font-[560] text-fg">{r.t}<small className="mt-0.5 block text-[13px] font-normal text-fg-3">{r.d}</small></th>
                          {r.v.slice(0, PLANOS.length).map((v, i) => <td key={i} className={`border-t-2 border-[#3a2d70] px-3 py-3 text-center text-[14px] text-fg-2 ${i === proCol ? 'bg-[#2c2258]' : ''}`}><Cell v={v} /></td>)}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Chapter>
  );
}
