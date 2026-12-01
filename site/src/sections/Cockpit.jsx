import React, { useEffect, useMemo, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import PixelIcon from '../components/ui/PixelIcon.jsx';
import Smith from '../components/smith/Smith.jsx';
import { Chapter, Reveal, SectionHeading, motion } from '../components/ui/motion.jsx';
import { islandsScene } from '../pixel/scenes/world.js';
import { useLive } from './features/useLive.js';
import { Spinner, fmtTokens } from './hero/shared.jsx';
import { Chip, Frame, Meter, Note, Pills, ROLE, ROLE_COLOR, Switch } from './demos/ui.jsx';
import { WORKSPACES, paneAt } from './demos/panes.js';

const COUNTS = [4, 6, 9, 12];
const LAYOUTS = [{ id: 'grade', label: 'Grade' }, { id: 'colunas', label: 'Colunas' }, { id: 'foco', label: 'Foco' }];
const ST = { work: ['dot-work', 'executando'], wait: ['dot-wait', 'aguardando você'], ok: ['dot-ok', 'concluído'], idle: ['dot-idle', 'ocioso'] };
const LINE = { cmd: 'text-fg', tool: 'text-fg-2', out: 'text-fg-2', add: 'text-[#7fe0a4]', del: 'text-[#ff9a9a]', ok: 'text-st-ok', dim: 'text-fg-4', wait: 'text-st-wait', done: 'text-ember-300' };
const FACTS = [['lanes', 'Até 50 terminais', 'PTY de verdade, lado a lado, em quantos projetos quiser.'], ['flag', 'IAs misturadas', 'Claude revisa o Codex, o Gemini confere os dois.'], ['bell', 'Estado em tempo real', 'Na grade, na barra lateral e no ícone do app.'], ['hourglass', 'Consumo por terminal', 'Tokens por agente e os limites de cada conta.']];

function Pane({ p, v, big, focus, max, onFocus, onMax, onAllow, dense, lines }) {
  const [dot, label] = ST[v.state], n = big ? 26 : lines, last = v.lines[v.lines.length - 1];
  return (
    <section aria-label={`Terminal ${p.name}, ${label}`} className={`relative flex min-h-0 min-w-0 flex-col border-2 bg-ink-950 ${v.state === 'wait' ? 'border-st-wait' : focus ? 'border-[#6f55bd]' : 'border-[#2c2258]'}`}>
      <header className="flex h-8 shrink-0 items-center gap-1.5 border-b border-[#2c2258] bg-ink-850 pl-2 text-[12px]">
        <span className={`dot ${dot}`} aria-hidden="true" /><AiLogo id={p.ai} className="size-3.5" />
        <button type="button" onClick={onFocus} className="min-w-0 truncate font-[600] text-fg outline-offset-[-2px] hover:text-ember-300">{p.name}</button>
        {p.role && <span className="hidden shrink-0 px-1 text-[10.5px] font-[600] leading-4 text-ink-950 sm:inline" style={{ background: ROLE_COLOR[p.role] }}>{ROLE[p.role]}</span>}
        <span className={`ml-auto truncate text-[11px] text-fg-4 ${dense ? 'hidden xl:inline' : 'max-sm:hidden'}`}>{p.model}</span>
        <button type="button" onClick={onMax} aria-label={max ? `Restaurar ${p.name}` : `Ampliar ${p.name}`} className="grid size-8 shrink-0 place-items-center text-fg-3 hover:bg-[#2c2258] hover:text-fg"><span aria-hidden="true" className={`block border-2 border-current ${max ? 'size-2' : 'size-3'}`} /></button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-2.5 py-1.5 font-mono text-[11.5px] leading-[1.5]">
        {v.lines.slice(-n).map((l, i, a) => <p key={`${v.lines.length - a.length + i}`} className={`truncate whitespace-pre ${LINE[l[0]]}`}>{l[0] === 'tool' ? <><Spinner active={v.state === 'work' && l === last} /> </> : ''}{l[1]}</p>)}
      </div>
      <footer className="flex h-7 shrink-0 items-center gap-2 px-2.5 text-[11px] text-fg-4">
        {v.state === 'wait' ? <><span className="text-st-wait">aguardando você</span><button type="button" onClick={onAllow} className="ml-auto bg-[#ffb83d] px-2 font-[600] leading-5 text-[#2a0f2e] hover:bg-[#ffcb63]">Permitir</button></> : <><span className="truncate">{p.branch ? <><Icon name="branch" className="mr-1 inline size-3" />{p.branch}</> : label}</span><span className="ml-auto shrink-0 tabular-nums">{fmtTokens(v.tokens)} tok</span></>}
      </footer>
    </section>
  );
}

/** O Cockpit: um mural de terminais vivos. Troque o workspace, quantos terminais, o layout, amplie um, permita quem espera e abra o painel Live. */
export default function Cockpit() {
  const [ref, tick, live] = useLive(760);
  const [ws, setWs] = useState('loja-api'), [count, setCount] = useState(9), [layout, setLayout] = useState('grade'), [focus, setFocus] = useState('a1'), [max, setMax] = useState(null), [allowed, setAllowed] = useState({}), [panel, setPanel] = useState(false), [worktree, setWorktree] = useState(true);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 720);
  useEffect(() => { const on = () => setNarrow(window.innerWidth < 720); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  const t = live || tick ? tick : 8, W = WORKSPACES.find((x) => x.id === ws), list = W.panes.slice(0, narrow ? Math.min(count, 4) : count);
  const view = useMemo(() => Object.fromEntries(list.map((p) => [p.id, paneAt(p, t, allowed[`${ws}:${p.id}`])])), [list, t, allowed, ws]);
  const counts = (w) => { const s = { work: 0, wait: 0, ok: 0, idle: 0 }; for (const p of w.panes) s[paneAt(p, t, allowed[`${w.id}:${p.id}`]).state]++; return s; };
  const here = counts(W), total = WORKSPACES.reduce((a, w) => a + counts(w).work, 0), tokens = list.reduce((a, p) => a + view[p.id].tokens, 0);
  const pick = (id) => { setWs(id); setMax(null); setFocus(id === 'loja-api' ? 'a1' : 'm'); };
  const shown = max ? list.filter((p) => p.id === max) : layout === 'foco' ? [...list].sort((a, b) => (b.id === focus) - (a.id === focus)) : list;
  const n = list.length, cols = narrow ? 1 : layout === 'colunas' ? Math.min(n, 4) : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const grid = max ? { gridTemplateColumns: '1fr' } : layout === 'foco' && !narrow ? { gridTemplateColumns: 'minmax(0,1.9fr) repeat(2, minmax(0,1fr))', gridAutoRows: 'minmax(0,1fr)' } : { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gridAutoRows: 'minmax(0,1fr)' };
  return (
    <Chapter id="cockpit" labelledBy="cockpit-title" scene={islandsScene} light className="!pb-52">
      <div className="wrap !max-w-[1360px]">
        <SectionHeading center icon="lanes" kicker="Cockpit" id="cockpit-title" title={<>Sua frota inteira, <span className="text-molten">numa tela só.</span></>}
          sub="Cada quadro é um terminal de verdade com um agente dentro. Mexa à vontade: troque de projeto, aumente a equipe, amplie um terminal e responda a quem espera por você." />
        <Reveal delay={0.08} className="mt-10">
          <div ref={ref}>
            <Frame label="Cockpit de demonstração" title={<><Icon name="grid" className="size-4" />Cockpit</>} right={<><span className="max-sm:hidden"><b className="text-fg">{W.id}</b> / {W.path}</span><span className="tabular-nums">{n} terminais · {fmtTokens(tokens)} tokens</span></>}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b-2 border-black/40 bg-ink-850 px-3.5 py-2">
                <span className="flex items-center gap-2 text-[13px] text-fg-3">Terminais <Pills label="Quantos terminais" value={count} options={(narrow ? [4] : COUNTS).map((c) => ({ id: c, label: String(c) }))} onChange={(c) => { setCount(c); setMax(null); }} /></span>
                {!narrow && <span className="flex items-center gap-2 text-[13px] text-fg-3">Layout <Pills label="Layout dos terminais" value={layout} options={LAYOUTS} onChange={(l) => { setLayout(l); setMax(null); }} /></span>}
                <span className="ml-auto flex flex-wrap items-center gap-4"><Switch on={worktree} onChange={setWorktree} label="Worktree por agente">Worktree</Switch><Switch on={panel} onChange={setPanel} label="Painel Live">Live</Switch></span>
              </div>
              <div className="flex">
                <aside className="hidden w-[214px] shrink-0 flex-col border-r-2 border-black/40 bg-ink-950 lg:flex">
                  <p className="px-3.5 pb-1 pt-3 font-pixel text-[19px] text-fg-3">Workspaces</p>
                  {WORKSPACES.map((w) => { const c = counts(w); return (
                    <button key={w.id} type="button" aria-pressed={w.id === ws} onClick={() => pick(w.id)} className={`flex flex-col gap-1 border-l-4 px-3 py-2 text-left outline-offset-[-3px] ${w.id === ws ? 'border-[#ffc95c] bg-[#2c2258]' : 'border-transparent hover:bg-ink-850'}`}>
                      <span className="flex items-center gap-2 text-[14px] font-[600] text-fg"><span className={`dot ${c.wait ? 'dot-wait' : c.work ? 'dot-work' : 'dot-ok'}`} aria-hidden="true" />{w.id}</span>
                      <span className="text-[11.5px] text-fg-3">{c.work} executando{c.wait ? ` · ${c.wait} aguardando` : ''}</span>
                    </button>); })}
                  <ul className="mt-1 flex flex-col px-2">{list.map((p) => <li key={p.id}><button type="button" onClick={() => setFocus(p.id)} className={`flex w-full items-center gap-2 px-2 py-[3px] text-left text-[12px] ${focus === p.id ? 'bg-ink-800 text-fg' : 'text-fg-3 hover:text-fg'}`}><span className={`dot !size-1.5 ${ST[view[p.id].state][0]}`} aria-hidden="true" /><AiLogo id={p.ai} className="size-3" /><span className="truncate">{p.name}</span></button></li>)}</ul>
                  <div className="mt-auto border-t-2 border-black/40 px-3 pb-2 pt-3"><Smith stage={4} mood={here.work ? 'working' : here.wait ? 'idle' : 'cheer'} alert={here.wait > 0} quiet={false} burst={here.work >= 5} scale={2} /></div>
                </aside>
                <div className="grid min-w-0 flex-1 gap-1.5 bg-[#0a0718] p-1.5" style={{ ...grid, height: narrow ? 4 * 190 : n > 9 ? 720 : 660 }}>
                  {shown.map((p, i) => { const big = !!max || (layout === 'foco' && !narrow && i === 0); return <div key={p.id} className="grid min-h-0 min-w-0" style={big && !max ? { gridRow: `1 / span ${Math.max(2, Math.ceil((n - 1) / 2))}` } : undefined}><Pane p={worktree ? p : { ...p, branch: null }} v={view[p.id]} big={big} dense={n > 6 && !big} lines={narrow ? 6 : layout === 'foco' ? 4 : n <= 4 ? 14 : n <= 6 ? 13 : n <= 9 ? 8 : layout === 'colunas' ? 8 : 8} focus={focus === p.id} max={max === p.id} onFocus={() => setFocus(p.id)} onMax={() => setMax(max === p.id ? null : p.id)} onAllow={() => setAllowed((a) => ({ ...a, [`${ws}:${p.id}`]: true }))} /></div>; })}
                </div>
                {panel && (
                  <aside aria-label="Painel Live de demonstração" className="hidden w-[250px] shrink-0 flex-col border-l-2 border-black/40 bg-ink-900 md:flex">
                    <p className="flex items-center gap-2 border-b-2 border-black/40 px-3 py-2 font-mono text-[12px] text-fg-2"><span className="dot dot-ok" aria-hidden="true" />localhost:5173</p>
                    <div className="m-2 bg-[#1d1640] p-3 text-fg"><p className="font-pixel text-[22px] leading-none">Carrinho</p>{[['Caneca', '48,00'], ['Caderno', '32,00']].map(([a, b]) => <p key={a} className="mt-2 flex justify-between text-[12px]"><span>{a}</span><span>{b}</span></p>)}<motion.p key={t % 24 > 9 ? 'on' : 'off'} initial={{ opacity: 0.2 }} animate={{ opacity: 1 }} className="mt-2 flex justify-between border-t-2 border-[#3a2d70] pt-2 text-[12px] font-[600]">{t % 24 > 9 ? <><span className="text-ember-300">Cupom FORJA15</span><span className="text-ember-300">-12,00</span></> : <span className="opacity-60">sem cupom</span>}</motion.p><p className="mt-1 flex justify-between font-pixel text-[24px] leading-none"><span>Total</span><span>{t % 24 > 9 ? '68,00' : '80,00'}</span></p></div>
                    <p className="px-3 pt-1 font-pixel text-[19px] text-fg-3">Mudanças agora</p>
                    <ul className="flex flex-col gap-1 px-3 py-1 font-mono text-[11.5px]">{[['src/checkout/coupon.ts', '+48'], ['src/checkout/total.ts', '+6 -2'], ['test/coupon.test.ts', '+61'], ['src/pages/Cart.tsx', '+17 -3']].slice(0, 1 + (t % 8 > 1) + (t % 8 > 3) + (t % 8 > 5)).map(([f, d]) => <li key={f} className="flex justify-between gap-2"><span className="truncate text-fg-2">{f}</span><span className="text-[#7fe0a4]">{d}</span></li>)}</ul>
                  </aside>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t-2 border-black/40 bg-ink-950 px-3.5 py-2 text-[12px] text-fg-3">
                {[['claude', 42, 18], ['codex', 27, 31], ['gemini', 12, 8]].map(([ai, a, b]) => { const pct = Math.min(96, a + (t % 40)); return <span key={ai} className="flex items-center gap-2"><AiLogo id={ai} className="size-3.5" /><Meter pct={pct} blocks={8} /><span className="tabular-nums">{pct}% · {b}%</span></span>; })}
                <span className="ml-auto flex flex-wrap gap-2"><Chip tone="border-st-work/50 text-st-work">{total} executando</Chip>{here.wait > 0 && <Chip tone="border-st-wait/60 text-st-wait">{here.wait} aguardando você</Chip>}<Chip>{WORKSPACES.reduce((a, w) => a + w.panes.length, 0)}/50 terminais</Chip></span>
              </div>
            </Frame>
          </div>
        </Reveal>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{FACTS.map(([icon, a, b], i) => <Reveal as="li" key={a} delay={i * 0.06} className="parch light flex items-start gap-3 px-4 pb-5 pt-4"><PixelIcon name={icon} size={40} /><span><b className="block font-pixel text-[26px] leading-none text-fg">{a}</b><span className="mt-1.5 block text-[14px] text-fg-2">{b}</span></span></Reveal>)}</ul>
        <Note>Demonstração simulada. No app real, quem espera por você espera de verdade: nada segue sozinho.</Note>
      </div>
    </Chapter>
  );
}
