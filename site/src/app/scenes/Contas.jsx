import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Glyph, Logo, Chip, Btn, StatusBar } from '../parts.jsx';
import { fmtTok, between } from '../clock.js';

export const DURATION = 44, END = 38;
// Rótulos de client/src/components/StatusBar.jsx e AccountsPanel.jsx: "janela de 5 h", "semana", "Conta dos próximos terminais". Números e nomes de conta são fictícios.
const ACC = [
  ['claude', 'Claude Code', 'pessoal', 4, 57, '4h 30m', '4d 15h', true],
  ['claude', 'Claude Code', 'trabalho', 22, 41, '2h 05m', '3d 02h', false],
  ['codex', 'Codex CLI', 'pessoal', 12, 31, '3h 10m', '5d 00h', true],
];
const AGENTS = [['claude', 'Maestro', 5200], ['claude', 'construtor-a1', 11800], ['codex', 'construtor-a2', 9400], ['claude', 'revisor', 4100], ['claude', 'docs', 1900]];
const Bar = ({ v, tone = 'var(--tx2)' }) => <span className="fw-bar" style={{ width: 64 }}><i style={{ width: `${v}%`, background: tone }} /></span>;

/** Cena 5: contas e limites. Várias contas por IA, janela de 5 h e semana, consumo por agente e "retomar de onde parou". */
export default function Contas({ t, compact }) {
  const grow = Math.min(6, t / 7), resume = t >= 30, press = between(t, 33, 34.5);
  const right = (
    <div className="px-2.5 py-2">
      <div className="mb-2" style={{ color: 'var(--dim)' }}>SESSÕES</div>
      {[['Cupom no checkout', 'ontem · 4 terminais', true], ['Revisão do checkout', 'segunda · 2 terminais', false]].map(([n, w, first]) => (
        <div key={n} className="fw-card mb-2 p-2" style={{ borderColor: first && resume ? '#4fbf7f77' : undefined }}>
          <div className="font-medium">{n}</div><div style={{ color: 'var(--dim)', fontSize: 10.5 }}>{w}</div>
          {first && <div className="mt-1.5 flex justify-end"><Btn pri press={press}>Retomar</Btn></div>}
        </div>
      ))}
      {t >= 34.5 && <div className="fw-in" style={{ color: 'var(--ok)' }}>✓ Equipe reaberta: 4 terminais</div>}
    </div>
  );
  return (
    <AppWindow compact={compact} active="config" sessions={[['claude', 'Cupom no checkout', t >= 34.5 ? 'work' : 'idle', 'ontem']]}
      top={<><b>Contas e limites</b><span className="grow" /><Chip>3 contas</Chip></>}
      right={right} rightTitle="Sessões" rightIcon="history"
      status={<StatusBar compact={compact} running={t >= 34.5 ? 4 : 0} used={t >= 34.5 ? 4 : 0} limits={ACC.slice(0, compact ? 1 : 2).map(([ai, , acc, a, b, ta, tb]) => [ai, acc, a + grow, b, `${Math.round(a + grow)}% ${ta} · ${b}% ${tb}`])} />}>
      <div className="h-full overflow-hidden px-4 py-3">
        {ACC.map(([ai, label, acc, a, b, ta, tb, next]) => (
          <div key={label + acc} className="fw-card mb-2 flex items-center gap-3 px-3 py-2">
            <Logo id={ai} size={18} />
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-semibold">{label}<span style={{ color: 'var(--tx2)', fontWeight: 400 }}>· {acc}</span>{next && !compact && <Chip tone="ok">Conta dos próximos terminais</Chip>}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ color: 'var(--dim)', fontSize: 10.5 }}>
                <span className="flex items-center gap-1.5">janela de 5 h <Bar v={a + grow} /> <span className="mono" style={{ color: 'var(--tx2)' }}>{Math.round(a + grow)}% · {ta}</span></span>
                <span className="flex items-center gap-1.5">semana <Bar v={b} /> <span className="mono" style={{ color: 'var(--tx2)' }}>{b}% · {tb}</span></span>
              </div></div>
          </div>
        ))}
        <div className="mb-1 mt-3 flex items-center" style={{ color: 'var(--dim)', fontSize: 10.5 }}>CONSUMO POR AGENTE (sessão atual)<span className="grow" />tokens</div>
        {AGENTS.slice(0, compact ? 3 : 5).map(([ai, n, tok], i) => (
          <div key={n} className="flex items-center gap-2 py-[3px]" style={{ borderTop: '1px solid var(--line)' }}>
            <Logo id={ai} size={12} /><span className="w-[100px] truncate">{n}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: '#2a2c2f' }}><i className="block h-full rounded-full" style={{ width: `${(tok / 12000) * 100 * Math.min(1, t / 6 + i * 0.05)}%`, background: 'var(--tx2)' }} /></span>
            <span className="mono w-12 text-right">{fmtTok(tok * Math.min(1, t / 6))}</span>
          </div>
        ))}
      </div>
    </AppWindow>
  );
}
