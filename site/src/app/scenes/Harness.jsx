import React from 'react';
import AppWindow from '../AppWindow.jsx';
import { Logo, Chip, EffortBar, StatusBar, EFFORT } from '../parts.jsx';
import { TASK_LIST, GROUPS, PILOT } from '../harnessData.js';
import { AIS } from '../../data.js';

export const DURATION = 40, END = 30;
const name = (id) => AIS.find((a) => a.id === id)?.name ?? id;
// A linha editada ao vivo: "Fazer uma página" sai do Codex (automático, Médio) e vai para o Claude (Sonnet, Alto).
const EDIT = 'make-page';

/** Cena 4: "Quem faz cada tarefa". As 16 rotas reais, em grupos; uma linha é editada ao vivo e passa a mostrar "mudou". */
export default function Harness({ t, compact }) {
  const sel = t >= 9 && t < 34, prov = t >= 14, model = t >= 17, eff = t >= 20, changed = t >= 22;
  const rows = TASK_LIST.map((r) => r.id !== EDIT ? r : { ...r, provider: prov ? 'claude' : r.provider, modelLabel: model ? 'Sonnet' : r.modelLabel, effort: eff ? 'high' : r.effort });
  const groups = compact ? ['Desenvolvimento', 'Páginas e design'] : GROUPS;
  const rowH = compact ? 22 : 20, hidden = compact ? TASK_LIST.filter((r) => !groups.includes(r.group)).length : 0;
  return (
    <AppWindow compact={compact} active="config" sessions={[['claude', 'Cupom no checkout', 'ok', '12 min']]}
      top={<><b>Configurações</b><span>/</span><span>Quem faz cada tarefa</span><span className="grow" />{changed && t < 36 && <Chip tone="ok" className="fw-in">rota salva</Chip>}</>}
      status={<StatusBar compact={compact} running={0} used={1} limits={[['claude', 'janela de 5 h', 11, 58, '11% 3h 40m · 58% 4d 14h']]} />}>
      <div className="h-full overflow-hidden px-4 py-2.5">
        <div className="fw-card mb-2 flex items-center gap-2 px-2.5 py-1.5"><span style={{ color: 'var(--dim)' }}>Maestro (piloto)</span><span className="grow" /><Logo id={PILOT.provider} size={13} /><span>{name(PILOT.provider)}</span><span style={{ color: 'var(--tx2)' }}>{PILOT.modelLabel}</span><EffortBar effort={PILOT.effort} /></div>
        <div className="grid items-center gap-2 px-2 pb-1" style={{ gridTemplateColumns: compact ? '1.6fr 1fr 70px' : '1.9fr 72px 1.05fr .8fr 90px 1.1fr', color: 'var(--dim)', fontSize: 10.5 }}><span>Tarefa</span>{!compact && <span>Papel</span>}<span>IA</span>{!compact && <span>Modelo</span>}{compact ? <span>Modelo</span> : <span>Esforço</span>}{!compact && <span>Skills</span>}</div>
        {groups.map((g) => (
          <div key={g}>
            <div className="px-2 pt-1 font-semibold" style={{ color: 'var(--tx2)', fontSize: 10.5, letterSpacing: '.04em' }}>{g.toUpperCase()}</div>
            {rows.filter((r) => r.group === g).map((r) => {
              const on = sel && r.id === EDIT;
              return (
                <div key={r.id} className={`grid items-center gap-2 rounded-md px-2 ${on ? 'fw-flash' : ''}`} style={{ gridTemplateColumns: compact ? '1.6fr 1fr 70px' : '1.9fr 72px 1.05fr .8fr 90px 1.1fr', height: rowH, background: on ? 'rgb(255 255 255 / .05)' : undefined, outline: on ? '1px solid var(--line2)' : undefined }}>
                  <span className="flex items-center gap-1.5 truncate">{r.label}{r.id === EDIT && changed && <Chip tone="work">mudou</Chip>}</span>
                  {!compact && <span style={{ color: 'var(--dim)' }}>{{ builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' }[r.role]}</span>}
                  <span className="flex items-center gap-1.5 truncate"><Logo id={r.provider} size={12} />{name(r.provider)}</span>
                  <span style={{ color: 'var(--tx2)' }}>{r.modelLabel}</span>
                  {!compact && <EffortBar effort={r.effort} />}
                  {!compact && <span className="flex gap-1 overflow-hidden">{r.skills.slice(0, 1).map((s) => <span key={s} className="mono truncate rounded px-1" style={{ background: 'var(--raise)', color: 'var(--tx2)', fontSize: 10, maxWidth: 96 }}>{s}</span>)}{r.skills.length > 1 && <span className="mono" style={{ color: 'var(--dim)', fontSize: 10 }}>+{r.skills.length - 1}</span>}</span>}
                </div>
              );
            })}
          </div>
        ))}
        {hidden > 0 && <p className="px-2 pt-1.5" style={{ color: 'var(--dim)', fontSize: 10.5 }}>e mais {hidden} tipos de tarefa, em {GROUPS.length - groups.length} grupos (a tabela completa tem 16)</p>}
      </div>
    </AppWindow>
  );
}
