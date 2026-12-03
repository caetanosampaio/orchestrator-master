import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AiLogo, Icon } from '../components/ui/Icon.jsx';
import { Chapter, Reveal, SectionHeading, motion, useReducedMotion } from '../components/ui/motion.jsx';
import { useLive } from './features/useLive.js';
import { Accent, Btn, Chip, DrawPath, Dot, EASE, Frame, Highlights, Meter, Note, Pills, ROLE, ROLE_COLOR, STATES, Spinner, Switch, card, fmtTokens, pill } from './demos/ui.jsx';
import { WORKSPACES, paneAt } from './demos/panes.js';

const COUNTS = [4, 6, 9, 12];
const LAYOUTS = [{ id: 'grade', label: 'Grade' }, { id: 'colunas', label: 'Colunas' }, { id: 'foco', label: 'Foco' }];
const LINE = { cmd: 'text-fg', tool: 'text-fg-2', out: 'text-fg-2', add: 'text-st-ok', del: 'text-st-err', ok: 'text-st-ok', dim: 'text-fg-4', wait: 'text-st-wait', done: 'text-ember-300' };
const FACTS = [['grid', 'Até 50 terminais', 'PTY de verdade, lado a lado, em quantos projetos quiser.'], ['users', 'IAs misturadas', 'Claude revisa o Codex, o Gemini confere os dois.'], ['live', 'Estado em tempo real', 'Na grade, na barra lateral e no ícone do app.'], ['chart', 'Consumo por terminal', 'Tokens por agente e os limites de cada conta.']];

function Pane({ p, v, big, focus, max, onFocus, onMax, onAllow, dense, lines }) {
  const label = STATES[v.state].label, n = big ? 26 : lines, last = v.lines[v.lines.length - 1], reduced = useReducedMotion();
  // "Permitir" some (clique ou a demonstração segue sozinha): se o foco estava nele, vai para o nome do terminal
  const nameRef = useRef(null), held = useRef(false);
  useLayoutEffect(() => { if (v.state !== 'wait' && held.current) { held.current = false; nameRef.current?.focus({ preventScroll: true }); } }, [v.state]);
  return (
    <motion.section layout={!reduced} transition={{ duration: 0.35, ease: EASE }} aria-label={`Terminal ${p.name}, ${label}`} className={`relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-ink-950 ${v.state === 'wait' ? 'border-st-wait/70' : focus ? 'border-ember-300/55' : 'border-white/10'}`}>
      <header className="flex h-9 shrink-0 items-center gap-1.5 border-b border-white/10 bg-white/[.03] pl-2.5 text-[12px]">
        <Dot state={v.state} /><AiLogo id={p.ai} className="size-3.5" />
        <button ref={nameRef} type="button" onClick={onFocus} aria-pressed={focus} className="min-w-0 truncate rounded font-semibold text-fg outline-offset-[-2px] hover:text-ember-300">{p.name}</button>
        {p.role && <span className="hidden shrink-0 items-center gap-1 rounded-md border border-white/10 px-1.5 text-[10.5px] leading-4 text-fg-2 sm:inline-flex"><i aria-hidden="true" className="size-1.5 rounded-[999px]" style={{ background: ROLE_COLOR[p.role] }} />{ROLE[p.role]}</span>}
        <span className={`ml-auto truncate text-[11px] text-fg-4 ${dense ? 'hidden xl:inline' : 'max-sm:hidden'}`}>{p.model}</span>
        <button type="button" onClick={onMax} aria-label={max ? `Restaurar ${p.name}` : `Ampliar ${p.name}`} className="grid size-9 shrink-0 place-items-center text-fg-3 outline-offset-[-3px] hover:bg-white/10 hover:text-fg max-sm:ml-auto"><span aria-hidden="true" className={`block rounded-[3px] border-[1.5px] border-current ${max ? 'size-2' : 'size-3'}`} /></button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-2.5 py-1.5 font-mono text-[11.5px] leading-[1.55]">
        {v.lines.slice(-n).map((l, i, a) => <p key={`${v.lines.length - a.length + i}`} className={`truncate whitespace-pre ${LINE[l[0]]}`}>{l[0] === 'tool' ? <><Spinner active={v.state === 'work' && l === last} /> </> : ''}{l[1]}</p>)}
      </div>
      <footer className="flex h-8 shrink-0 items-center gap-2 border-t border-white/[.06] px-2.5 text-[11px] text-fg-4">
        {v.state === 'wait' ? <><span className="truncate text-st-wait">aguardando você</span><Btn className="ml-auto !min-h-6 !rounded-md !px-2 !text-[11px]" onFocus={() => { held.current = true; }} onBlur={(e) => { if (e.relatedTarget) held.current = false; }} onClick={onAllow}>Permitir</Btn></> : <><span className="truncate">{label}{p.branch ? <> · <Icon name="branch" className="mr-0.5 inline size-3" />{p.branch}</> : null}</span><span className="ml-auto shrink-0 tabular-nums">{fmtTokens(v.tokens)} tok</span></>}
      </footer>
    </motion.section>
  );
}

/** O Maestro ligado aos agentes: as linhas se desenham quando aparecem. */
function MaestroMap() {
  const TEAM = [['Batedor', 'claude', 'Haiku', 'mapeia os riscos'], ['Construtor', 'claude', 'Sonnet', 'implementa na própria cópia'], ['Construtor', 'codex', 'GPT-5 Codex', 'escreve os testes'], ['Revisor', 'gemini', 'Pro', 'confere as branches']];
  return (
    <Reveal className={`${card} mt-4 p-5 sm:p-7`}>
      <p className="mx-auto flex w-fit items-center gap-2.5 rounded-xl border border-ember-300/50 bg-ember-300/10 px-4 py-2.5 text-[14px] font-semibold text-fg"><AiLogo id="claude" className="size-4" />Maestro · divide o pedido e envia as tarefas</p>
      <svg aria-hidden="true" viewBox="0 0 1000 70" preserveAspectRatio="none" className="hidden h-[70px] w-full text-ember-300/60 lg:block">
        {[125, 375, 625, 875].map((x, i) => <DrawPath key={x} d={`M500 0 C500 40 ${x} 30 ${x} 70`} delay={i * 0.12} stroke="currentColor" strokeWidth="1.5" />)}
      </svg>
      <ul className="grid gap-3 max-lg:mt-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {TEAM.map(([role, ai, model, what], i) => <Reveal as="li" key={what} delay={0.2 + i * 0.1} className="rounded-xl border border-white/10 bg-ink-950 px-4 py-3 text-center"><p className="flex items-center justify-center gap-2 text-[14px] font-semibold text-fg"><AiLogo id={ai} className="size-4" />{role}</p><p className="mt-0.5 text-[12px] text-fg-3">{model}</p><p className="mt-1 text-[13px] text-fg-2">{what}</p></Reveal>)}
      </ul>
    </Reveal>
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
    <Chapter id="cockpit" labelledBy="cockpit-title">
      <div className="wrap !max-w-[1360px]">
        <SectionHeading center kicker="Cockpit" id="cockpit-title" title={<>Sua frota inteira, <Accent>numa tela só.</Accent></>}
          sub="Cada quadro é um terminal de verdade com um agente dentro. Mexa à vontade: troque de projeto, aumente a equipe, amplie um terminal e responda a quem espera por você." />
        <Reveal delay={0.08} className="mt-10">
          <div ref={ref}>
            <Frame label="Cockpit de demonstração" title={<><Icon name="grid" className="size-4" />Cockpit</>} right={<><span className="max-sm:hidden"><b className="text-fg">{W.id}</b> / {W.path}</span><span className="tabular-nums">{n} terminais · {fmtTokens(tokens)} tokens</span></>}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-[13px] text-fg-3">Terminais <Pills label="Quantos terminais" value={narrow ? 4 : count} options={(narrow ? [4] : COUNTS).map((c) => ({ id: c, label: String(c) }))} onChange={(c) => { setCount(c); setMax(null); }} /></span>
                {!narrow && <span className="flex items-center gap-2 text-[13px] text-fg-3">Layout <Pills label="Layout dos terminais" value={layout} options={LAYOUTS} onChange={(l) => { setLayout(l); setMax(null); }} /></span>}
                <span className="ml-auto flex flex-wrap items-center gap-4"><Switch on={worktree} onChange={setWorktree} label="Worktree por agente">Worktree</Switch><span className="max-md:hidden"><Switch on={panel} onChange={setPanel} label="Painel Live">Live</Switch></span></span>
              </div>
              <div role="group" aria-label="Workspaces" className="flex flex-wrap gap-1.5 border-b border-white/10 px-3.5 py-2 lg:hidden">{WORKSPACES.map((w) => <button key={w.id} type="button" aria-pressed={w.id === ws} onClick={() => pick(w.id)} className={pill(w.id === ws)}>{w.id}</button>)}</div>
              <div className="flex">
                <aside className="hidden w-[214px] shrink-0 flex-col border-r border-white/10 bg-ink-950/60 pb-3 lg:flex">
                  <p className="px-3.5 pb-1.5 pt-3 text-[12px] font-semibold uppercase tracking-wider text-fg-4">Workspaces</p>
                  {WORKSPACES.map((w) => { const c = counts(w); return (
                    <button key={w.id} type="button" aria-pressed={w.id === ws} onClick={() => pick(w.id)} className={`mx-2 flex flex-col gap-0.5 rounded-lg px-3 py-2 text-left outline-offset-[-2px] ${w.id === ws ? 'bg-white/[.08]' : 'hover:bg-white/[.04]'}`}>
                      <span className="flex items-center gap-2 text-[13.5px] font-semibold text-fg"><Dot state={c.wait ? 'wait' : c.work ? 'work' : 'ok'} />{w.id}</span>
                      <span className="text-[11.5px] text-fg-3">{c.wait ? `${c.wait} aguardando · ` : ''}{c.work} executando</span>
                    </button>); })}
                  <ul className="mt-2 flex flex-col border-t border-white/10 px-2 pt-2">{list.map((p) => <li key={p.id}><button type="button" onClick={() => setFocus(p.id)} aria-label={`${p.name}, ${STATES[view[p.id].state].label}`} className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[12px] outline-offset-[-2px] ${focus === p.id ? 'bg-white/[.08] text-fg' : 'text-fg-3 hover:text-fg'}`}><Dot state={view[p.id].state} className="!size-1.5" /><AiLogo id={p.ai} className="size-3" /><span className="truncate">{p.name}</span><span aria-hidden="true" className="ml-auto shrink-0 pl-1 text-[10.5px] text-fg-3">{STATES[view[p.id].state].label.replace(' você', '')}</span></button></li>)}</ul>
                </aside>
                <div className="grid min-w-0 flex-1 gap-2 bg-ink-950/40 p-2" style={{ ...grid, height: narrow ? 4 * 200 : n > 9 ? 720 : 660 }}>
                  {shown.map((p, i) => { const big = !!max || (layout === 'foco' && !narrow && i === 0); return <div key={`${ws}-${p.id}`} className="min-h-0 min-w-0" style={big && !max ? { gridRow: `1 / span ${Math.max(2, Math.ceil((n - 1) / 2))}` } : undefined}><Pane p={worktree ? p : { ...p, branch: null }} v={view[p.id]} big={big} dense={n > 6 && !big} lines={narrow ? 6 : layout === 'foco' ? 4 : n <= 4 ? 14 : n <= 6 ? 13 : 8} focus={focus === p.id} max={max === p.id} onFocus={() => setFocus(p.id)} onMax={() => setMax(max === p.id ? null : p.id)} onAllow={() => setAllowed((a) => ({ ...a, [`${ws}:${p.id}`]: true }))} /></div>; })}
                </div>
                {panel && (
                  <aside aria-label="Painel Live de demonstração" className="hidden w-[250px] shrink-0 flex-col border-l border-white/10 md:flex">
                    <p className="flex items-center gap-2 border-b border-white/10 px-3 py-2 font-mono text-[12px] text-fg-2"><Dot state="ok" />localhost:5173 no ar</p>
                    <div className="m-2.5 rounded-xl border border-white/10 bg-ink-850 p-3 text-fg"><p className="text-[15px] font-semibold">Carrinho</p>{[['Caneca', '48,00'], ['Caderno', '32,00']].map(([a, b]) => <p key={a} className="mt-2 flex justify-between text-[12px]"><span>{a}</span><span>{b}</span></p>)}<p className="mt-2 flex justify-between border-t border-white/10 pt-2 text-[12px] font-semibold">{t % 24 > 9 ? <><span className="text-ember-300">Cupom FORJA15</span><span className="text-ember-300">-12,00</span></> : <span className="text-fg-3">sem cupom</span>}</p><p className="mt-1 flex justify-between text-[15px] font-semibold"><span>Total</span><span>{t % 24 > 9 ? '68,00' : '80,00'}</span></p></div>
                    <p className="px-3 pt-1 text-[12px] font-semibold text-fg-3">Mudanças agora</p>
                    <ul className="flex flex-col gap-1 px-3 py-1.5 font-mono text-[11.5px]">{[['src/checkout/coupon.ts', '+48'], ['src/checkout/total.ts', '+6 -2'], ['test/coupon.test.ts', '+61'], ['src/pages/Cart.tsx', '+17 -3']].slice(0, 1 + (t % 8 > 1) + (t % 8 > 3) + (t % 8 > 5)).map(([f, d]) => <li key={f} className="flex justify-between gap-2"><span className="truncate text-fg-2">{f}</span><span className="text-st-ok">{d}</span></li>)}</ul>
                  </aside>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-white/10 bg-ink-950/70 px-3.5 py-2.5 text-[12px] text-fg-3">
                {[['claude', 'Claude', 42, 18], ['codex', 'Codex', 27, 31], ['gemini', 'Gemini', 12, 8]].map(([ai, name, a, b]) => { const pct = Math.min(96, a + (t % 40)); return <span key={ai} className="flex items-center gap-2"><AiLogo id={ai} className="size-3.5" title={name} /><Meter pct={pct} /><span className="tabular-nums">5 h {pct}% · semana {b}%</span></span>; })}
                <span className="ml-auto flex flex-wrap gap-2"><Chip tone="border-st-work/50 text-st-work">{total} executando</Chip>{here.wait > 0 && <Chip tone="border-st-wait/60 text-st-wait">{here.wait} aguardando você</Chip>}<Chip>{WORKSPACES.reduce((a, w) => a + w.panes.length, 0)}/50 terminais</Chip></span>
              </div>
            </Frame>
          </div>
        </Reveal>
        <MaestroMap />
        <Highlights items={FACTS} className="mt-4" />
        <Note>Demonstração simulada. No app real, quem espera por você espera de verdade: nada segue sozinho.</Note>
      </div>
    </Chapter>
  );
}
