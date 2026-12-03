import React from 'react';
import { AiLogo, Icon } from '../../components/ui/Icon.jsx';
import './visuals.css';

/** Uma miniatura animada do app por recurso. */
const delay = (s) => ({ animationDelay: `${s}s` });
const Panel = ({ title, right, children }) => (
  <div className="w-[290px] overflow-hidden rounded-xl border border-white/10 bg-ink-900 font-mono text-[11px] text-fg-3">
    <p className="flex items-center justify-between border-b border-white/[.07] px-3 py-2 text-fg-2"><span>{title}</span><span className="text-fg-4">{right}</span></p>
    {children}
  </div>
);

/** A IA certa: o destaque passa pela tabela de quem faz cada tarefa. */
export const Route = () => (
  <Panel title="Quem faz cada tarefa" right="harness">
    <div className="p-1.5">
      <ul className="relative">
        <li aria-hidden="true" className="fv-pick absolute inset-x-0 top-0 h-8 rounded-md border border-white/15 bg-white/[.07]" />
        {[['Ler o código', 'claude', 'Haiku'], ['Escrever', 'codex', 'Codex'], ['Revisar', 'claude', 'Opus'], ['Textos', 'gemini', 'Gemini']].map(([task, ai, model]) => (
          <li key={task} className="relative flex h-8 items-center gap-2 px-2.5"><span className="text-fg-2">{task}</span><AiLogo id={ai} className="ml-auto size-3.5" /><span className="w-12">{model}</span></li>
        ))}
      </ul>
    </div>
  </Panel>
);

/** Cópias isoladas: dois ramos saem da main, cada um com os seus commits. */
export const Branches = () => (
  <Panel title="loja-api" right="2 cópias">
    <svg viewBox="0 0 290 128" className="block w-full font-mono text-[10px]" fill="none" strokeWidth="1.5">
      <path d="M14 106H276" className="stroke-white/20" />
      <path d="M34 106C60 106 56 32 84 32H270M64 106C90 106 86 70 114 70H270" className="stroke-white/35" />
      {[110, 150].map((x) => <circle key={x} cx={x} cy="32" r="4" className="fill-ink-900 stroke-white/60" />)}
      <circle cx="140" cy="70" r="4" className="fill-ink-900 stroke-white/40" />
      <circle cx="190" cy="32" r="5" className="fv-run fill-fg" />
      <circle cx="178" cy="70" r="5" className="fv-run fill-fg-3" style={delay(-1.8)} />
      <text x="96" y="20" className="fill-fg-2">forge/cupom-a1</text><text x="236" y="20" className="fill-st-ok">+54</text>
      <text x="126" y="58" className="fill-fg-3">forge/cupom-a2</text><text x="236" y="58" className="fill-st-ok">+61</text>
      <text x="14" y="122" className="fill-fg-4">main · intacta</text>
    </svg>
  </Panel>
);

/** Revisão: a leitura percorre o diff e termina no parecer. */
export const Review = () => (
  <Panel title="total.ts" right="revisor">
    <div className="relative py-2">
      <i aria-hidden="true" className="fv-scan absolute inset-x-0 top-2 h-5 border-y border-white/15 bg-white/[.06]" />
      <ul className="relative leading-5">
        {[['', 'const base = soma(itens)'], ['-', 'return base'], ['+', 'const off = cupom(base)'], ['+', 'if (off < 0) return 0'], ['+', 'return centavos(base - off)']].map(([sign, code]) => (
          <li key={code} className={`flex h-5 gap-2 px-3 ${sign === '+' ? 'text-st-ok' : sign === '-' ? 'text-st-err' : ''}`}><span className="w-2">{sign}</span>{code}</li>
        ))}
      </ul>
    </div>
    <p className="flex items-center gap-2 border-t border-white/[.07] px-3 py-2 text-fg-2"><AiLogo id="gemini" className="size-3.5" />Revisado<Icon name="check" className="ml-auto size-3.5 text-st-ok" /><span className="text-st-ok">0 bloqueadores</span></p>
  </Panel>
);

/** Missões: as etapas acendem na ordem, duas delas juntas. */
const NODES = [[10, 52, 'Mapear', 0], [108, 16, 'Criar', 1.2], [108, 88, 'Testar', 1.2], [206, 52, 'Revisar', 2.4]];
export const Steps = () => (
  <Panel title="Missão: exportar CSV" right="4 etapas">
    <svg viewBox="0 0 290 128" className="block w-full font-mono text-[10.5px]" strokeWidth="1.5">
      <path d="M84 66C100 66 92 30 108 30M84 66C100 66 92 102 108 102M182 30C198 30 190 66 206 66M182 102C198 102 190 66 206 66" fill="none" className="fv-flow stroke-white/40" />
      {NODES.map(([x, y, label, d]) => (
        <g key={label} className="fv-lit" style={delay(d)}>
          <rect x={x} y={y} width="74" height="28" rx="7" className="fill-ink-800 stroke-white/25" />
          <circle cx={x + 13} cy={y + 14} r="3" className="fill-st-ok" />
          <text x={x + 23} y={y + 18} className="fill-fg-2">{label}</text>
        </g>
      ))}
    </svg>
  </Panel>
);

/** Limites: o uso de cada assinatura, na janela de 5 h e na semana. */
export const Limits = () => (
  <Panel title="Suas contas" right="5 h · semana">
    <ul className="flex flex-col gap-3.5 px-3 py-3.5">
      {[['claude', 'Claude', 52, 30], ['codex', 'Codex', 34, 48], ['gemini', 'Gemini', 18, 12]].map(([ai, name, a, b], i) => (
        <li key={ai} className="flex items-center gap-2.5">
          <AiLogo id={ai} className="size-4" /><span className="w-12 text-fg-2">{name}</span>
          <span className="flex flex-1 flex-col gap-1.5">{[a, b].map((pct, k) => <span key={k} className="h-1 overflow-hidden rounded-full bg-white/[.08]"><i className={`fv-fill block h-full rounded-full ${k ? 'bg-fg-4' : 'bg-fg'}`} style={{ width: `${pct}%`, ...delay(-(i + k) * 0.9) }} /></span>)}</span>
          <span className="w-8 text-right tabular-nums">{a}%</span>
        </li>
      ))}
    </ul>
  </Panel>
);

/** Retomar: os terminais da equipe voltam um a um. */
export const Resume = () => (
  <Panel title="Ontem, 18:42" right="retomado">
    <div className="grid grid-cols-2 gap-1.5 p-1.5">
      {[['claude', 'maestro', 'plano pronto'], ['claude', 'cupom-a1', '9 passando'], ['codex', 'cupom-a2', '14 passando'], ['gemini', 'revisor', 'sem pendências']].map(([ai, name, line], i) => (
        <div key={name} className="fv-lit rounded-lg border border-white/10 bg-ink-950 px-2.5 py-2" style={delay(i * 0.45)}>
          <p className="flex items-center gap-1.5 text-fg-2"><AiLogo id={ai} className="size-3" />{name}</p>
          <p className="mt-2 truncate text-[10.5px] text-st-ok">✓ {line}</p>
        </div>
      ))}
    </div>
  </Panel>
);
