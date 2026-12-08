import React, { useEffect, useRef, useState } from 'react';
import SmithSprite from '../SmithSprite.jsx';
import { SmithBar } from '../SmithPanel.jsx';
import { useLevelUp } from '../SmithLevelUp.jsx';
import { Icon } from '../ui.jsx';
import { useSmith, smithActions } from '../../use-smith.js';
import { fmtTokens, evolutionSteps, NAME_MAX, STAGES } from '../../smith.js';
import '../../smith.css';
import { BirgonaLoader } from '../Birgona.jsx';

const fmtDay = (k) => { const [y, m, d] = String(k ?? '').split('-').map(Number); return y ? new Date(y, m - 1, d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—'; };
const SCALE = 3;

/**
 * Configurações > Ferreiro: o ferreiro do FORGE, que sobe de nível com os tokens de TODAS as IAs da máquina (com o histórico). Uma página só, sem caixas: ele e o nível em
 * cima, a fileira dos 7 níveis (dá para escolher qual exibir, entre os já desbloqueados) e os números embaixo, separados por fios. Ao abrir depois de cruzar um marco, a
 * luz da subida de nível toca (uma vez; o nível visto fica no servidor); "Ver a jornada" toca todas.
 */
export function SmithSection() {
  const g = useSmith();
  const [name, setName] = useState(null), [err, setErr] = useState(''), [over, setOver] = useState(null);
  const [queue, setQueue] = useState([]); // níveis que ainda vão tocar (índices)
  const started = useRef(false);
  const lu = useLevelUp(STAGES, SCALE, (u) => { if (queue.length === 0 && u.to > (g.seenStage ?? -1)) smithActions.markSeen(u.to); });

  useEffect(() => {
    if (!g.loaded || g.scanning || started.current) return;
    const steps = evolutionSteps(g.seenStage, g.index);
    started.current = true;
    if (steps.length) setQueue(steps); else if (g.seenStage === null) smithActions.markSeen(g.index);
  }, [g.loaded, g.scanning, g.seenStage, g.index]);
  // subiu com esta página aberta (a barra lateral não está na tela)
  useEffect(() => { if (started.current && !g.scanning && !lu.up && queue.length === 0 && g.seenStage !== null && g.index > g.seenStage) setQueue(evolutionSteps(g.seenStage, g.index)); });
  useEffect(() => {
    if (queue.length === 0) return undefined;
    const t = setTimeout(() => { const [to, ...rest] = queue; setQueue(rest); lu.start(Math.max(0, to - 1), to); }, lu.up ? 1900 : 120); // em sequência, um começa antes de o outro sumir de todo
    return () => clearTimeout(t);
  }, [queue, lu.up]);

  if (g.error && !g.loaded) return <p className="oc-note err" role="alert">{g.error}</p>;
  if (!g.loaded) return <div className="set-loading"><BirgonaLoader text="Acendendo a forja…" /></div>;

  const playing = !!lu.up || queue.length > 0;
  const shown = lu.up ? (lu.hit ? lu.up.to : lu.up.from) : queue.length ? Math.max(0, queue[0] - 1) : g.shown;
  const about = over ?? shown, level = g.index + 1;
  const save = async (e) => { e.preventDefault(); try { await smithActions.rename(name ?? ''); setName(null); setErr(''); } catch (er) { setErr(er.message || 'Não foi possível salvar o nome.'); } };
  const pick = (i) => { if (i <= g.index && !playing) smithActions.show(i === g.index ? null : i); };

  return (
    <div className="gm">
      <section className="gm-hero" aria-label="O seu ferreiro">
        <div className="gm-show">
          <span className="smith-stage"><SmithSprite stage={shown} mood={playing ? 'cheer' : g.mood} burst={!playing && g.burst} alert={!playing && g.waiting > 0} scale={SCALE} />{lu.node}</span>
        </div>
        <div className="gm-info">
          {name === null
            ? <div className="gm-name"><h2>{g.name || 'Ferreiro'}</h2><button type="button" className="gm-edit" onClick={() => setName(g.name)} aria-label={g.name ? 'Renomear o ferreiro' : 'Dar um nome ao ferreiro'} title={g.name ? 'Renomear' : 'Dar um nome'}><Icon name="pencil" size={14} /></button></div>
            : <form className="gm-name" onSubmit={save}><input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Nome do ferreiro" aria-label="Nome do ferreiro" autoFocus /><button type="submit" className="btn primary">Salvar</button><button type="button" className="btn quiet" onClick={() => setName(null)}>Cancelar</button></form>}
          {err && <p className="oc-note err" role="alert">{err}</p>}
          <p className="gm-rank">Nível {level}<span aria-hidden="true" /> {g.stage.label}</p>
          <div className="gm-total"><b>{fmtTokens(g.total)}</b><span>Tokens forjados</span></div>
          {g.next ? <div className="gm-next">
            <SmithBar value={g.progress} label={`Progresso até ${g.next.label}`} />
            <p><span>{Math.round(g.progress * 100)}%</span><span>faltam {fmtTokens(g.toNext)} para {g.next.label}</span></p>
          </div> : <p className="gm-max">Nível máximo. Ele já é lenda.</p>}
        </div>
      </section>

      <section className="gm-track" aria-label="Níveis">
        <header><h3>Níveis</h3><button type="button" className="gm-link" onClick={() => { setOver(null); setQueue(STAGES.map((_, i) => i).filter((i) => i > 0 && i <= g.index)); }} disabled={playing || g.index === 0}>Ver a jornada</button></header>
        <ol className="gm-stages" role="radiogroup" aria-label="Nível exibido">
          {STAGES.map((s, i) => {
            const open = i <= g.index, on = open && i === g.shown;
            return (
              <li key={s.id} className={`${open ? 'open' : 'locked'}${on ? ' on' : ''}`} onMouseEnter={() => open && setOver(i)} onMouseLeave={() => setOver(null)}>
                <button type="button" role="radio" aria-checked={on} disabled={!open || playing} onClick={() => pick(i)} onFocus={() => open && setOver(i)} onBlur={() => setOver(null)} aria-label={open ? `Exibir ${s.label}. ${s.hint}` : `Nível ${i + 1}: bloqueado, faltam ${fmtTokens(s.min - g.total)} tokens`} title={open ? undefined : `Chega com ${fmtTokens(s.min)} tokens`}>
                  <span className="gm-mini"><SmithSprite stage={i} mood="idle" quiet mini still={!on} scale={2} /></span>
                  <i className="gm-dot" aria-hidden="true" />
                  <b>{i + 1}</b>
                  <small>{s.min ? fmtTokens(s.min) : 'início'}</small>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="gm-about"><b>{STAGES[about].label}</b>{STAGES[about].hint}{over === null && !playing && g.shown !== g.index ? ` O seu nível atual é ${g.stage.label}.` : ''}</p>
      </section>

      <section className="gm-recs" aria-label="Recordes">
        <div><span>Hoje</span><b>{fmtTokens(g.records.today)}</b></div>
        <div><span>Maior dia</span><b>{fmtTokens(g.records.best.tokens)}</b><small>{g.records.best.day ? fmtDay(g.records.best.day) : '—'}</small></div>
        <div><span>Sequência</span><b>{g.records.streak}</b><small>{g.records.streak === 1 ? 'dia' : 'dias'}</small></div>
        <div><span>Desde</span><b>{g.records.since ? fmtDay(g.records.since) : '—'}</b></div>
      </section>
    </div>
  );
}
