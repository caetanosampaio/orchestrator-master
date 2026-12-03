import React, { useEffect, useRef } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import '../flows/flow.css';
import { useAnimPaused } from '../demos/ui.jsx';

/**
 * Diagrama "Sua máquina": FORGE -> Claude Code / Codex CLI -> Anthropic / OpenAI, com pacotes viajando pelos fios (animated beam).
 * Dois desenhos com os mesmos dados: deitado (telas médias e grandes) e em pé (celular), para o texto não ficar minúsculo.
 * Os pacotes usam SMIL (animateMotion), pausados fora da tela; com movimento reduzido não aparecem.
 */
const LAYOUTS = {
  wide: {
    vb: [560, 262],
    box: { x: 8, y: 14, w: 318, h: 226 }, cap: [26, 40],
    nodes: {
      forge: { x: 24, y: 100, w: 124, h: 58 },
      claude: { x: 190, y: 54, w: 128, h: 54 },
      codex: { x: 190, y: 150, w: 128, h: 54 },
      anthropic: { x: 414, y: 54, w: 140, h: 54 },
      openai: { x: 414, y: 150, w: 140, h: 54 },
    },
    wires: {
      fc: 'M148 118 C170 118 168 81 190 81', fx: 'M148 140 C170 140 168 177 190 177',
      ca: 'M318 81 H414', xo: 'M318 177 H414',
    },
    note: [440, 236],
  },
  tall: {
    vb: [320, 470],
    box: { x: 8, y: 8, w: 304, h: 300 }, cap: [24, 32],
    nodes: {
      forge: { x: 98, y: 50, w: 124, h: 58 },
      claude: { x: 16, y: 166, w: 136, h: 54 },
      codex: { x: 168, y: 166, w: 136, h: 54 },
      anthropic: { x: 16, y: 372, w: 136, h: 54 },
      openai: { x: 168, y: 372, w: 136, h: 54 },
    },
    wires: {
      fc: 'M138 108 C138 138 84 136 84 166', fx: 'M182 108 C182 138 236 136 236 166',
      ca: 'M84 220 V372', xo: 'M236 220 V372',
    },
    note: [160, 456],
  },
};

const NODES = {
  forge: { t: 'FORGE', s: '127.0.0.1', glyph: true },
  claude: { t: 'Claude Code', s: 'CLI oficial', logo: 'claude' },
  codex: { t: 'Codex CLI', s: 'CLI oficial', logo: 'openai' },
  anthropic: { t: 'Anthropic', s: 'sua assinatura', logo: 'anthropic', cloud: true },
  openai: { t: 'OpenAI', s: 'sua assinatura', logo: 'openai', cloud: true },
};

function Node({ id, r }) {
  const n = NODES[id];
  return (
    <g transform={`translate(${r.x} ${r.y})`}>
      <rect width={r.w} height={r.h} rx={n.cloud ? r.h / 2 : 12}
        className={id === 'forge' ? 'fill-ink-850 stroke-ember-400/60' : n.cloud ? 'fill-ink-900 stroke-white/15' : 'fill-ink-850 stroke-white/15'} strokeWidth="1" />
      {n.glyph
        ? <svg x="10" y={r.h / 2 - 14} width="28" height="28" viewBox="29 36 44 44" className="text-ember-200" style={{ strokeWidth: 4.4 }}><use href="#logo-glyph" /></svg>
        : <svg x={n.cloud ? 16 : 10} y={r.h / 2 - 11} width="22" height="22" className="text-fg"><use href={`#i-${n.logo}`} /></svg>}
      <text x={n.cloud ? 46 : n.glyph ? 46 : 40} y={r.h / 2 - 2} className="fill-fg text-[13px] font-[620]">{n.t}</text>
      <text x={n.cloud ? 46 : n.glyph ? 46 : 40} y={r.h / 2 + 13} className="fill-fg-3 font-mono text-[10px]">{n.s}</text>
    </g>
  );
}

function Drawing({ L, svgRef, reduced, className }) {
  const [w, h] = L.vb;
  const wire = (d, hot) => (
    <>
      <path d={d} fill="none" className="stroke-white/15" strokeWidth="1.5" />
      {!reduced && <path d={d} pathLength="1" fill="none" strokeWidth="2" strokeLinecap="round" className={`fx-flow ${hot}`} style={{ '--fx-dur': '2.2s' }} />}
    </>
  );
  // pacote: `back` = volta do provedor para a CLI (a resposta); begin negativo = já começa no meio do caminho
  const pk = (d, cls, begin, back = false, r = 3) => (
    <circle r={r} className={cls}>
      <animateMotion dur="1.8s" begin={begin} repeatCount="indefinite" path={d} {...(back ? { keyPoints: '1;0', keyTimes: '0;1', calcMode: 'linear' } : {})} />
    </circle>
  );
  return (
    <svg ref={svgRef} viewBox={`0 0 ${w} ${h}`} className={`h-auto w-full ${className}`} role="img" aria-labelledby={`sec-diag-${w}`}>
      <title id={`sec-diag-${w}`}>Na sua máquina, o FORGE coordena o Claude Code e o Codex CLI. Cada CLI fala direto com o seu provedor, Anthropic ou OpenAI. Seu código não passa por servidor do FORGE.</title>
      <rect x={L.box.x} y={L.box.y} width={L.box.w} height={L.box.h} rx="18" className="fill-white/[.02] stroke-white/15" strokeWidth="1" strokeDasharray="5 5" />
      <text x={L.cap[0]} y={L.cap[1]} className="fill-fg-3 font-mono text-[10.5px] tracking-[.14em]">SUA MÁQUINA</text>
      {wire(L.wires.fc, 'stroke-ember-300/70')}
      {wire(L.wires.fx, 'stroke-ember-300/70')}
      {wire(L.wires.ca, 'stroke-claude/80')}
      {wire(L.wires.xo, 'stroke-codex/70')}
      {Object.entries(L.nodes).map(([id, r]) => <Node key={id} id={id} r={r} />)}
      {!reduced && (
        <g aria-hidden="true">
          {pk(L.wires.fc, 'fill-ember-200', '-0.3s')}
          {pk(L.wires.fx, 'fill-ember-200', '-1.1s')}
          {pk(L.wires.ca, 'fill-claude', '0s')}
          {pk(L.wires.ca, 'fill-fg-2', '-0.9s', true, 2.4)}
          {pk(L.wires.xo, 'fill-codex', '-0.6s')}
          {pk(L.wires.xo, 'fill-fg-2', '-1.5s', true, 2.4)}
        </g>
      )}
      <text x={L.note[0]} y={L.note[1]} textAnchor="middle" className="fill-fg-3 font-mono text-[10.5px]">nenhum servidor do FORGE no caminho</text>
    </svg>
  );
}

export default function Diagram() {
  const reduced = useReducedMotion(), paused = useAnimPaused();
  const ref = useRef(null), wide = useRef(null), tall = useRef(null);
  const inView = useInView(ref, { amount: 0.1 });
  useEffect(() => {
    for (const s of [wide.current, tall.current]) {
      if (!s?.pauseAnimations) continue;
      if (inView && !reduced && !paused) s.unpauseAnimations(); else s.pauseAnimations();
    }
  }, [inView, reduced, paused]);
  return (
    <div ref={ref} className={inView && !paused ? '' : 'fx-paused'}>
      <Drawing L={LAYOUTS.wide} svgRef={wide} reduced={reduced} className="hidden sm:block" />
      <Drawing L={LAYOUTS.tall} svgRef={tall} reduced={reduced} className="mx-auto max-w-[360px] sm:hidden" />
    </div>
  );
}
