import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { environments, wsTone } from '../env-view.js';
import { useProviderActivity } from '../use-provider-activity.js';
import {
  PERIODS, MODES, periodById, modeById, windowOf, providerTotals, estimatedLabels, peakDay, buildSeries, axisTicks, totalCaption, longDate,
  fmtTokens, fmtExact, fmtPct, recentWorkspaces, continueTarget,
} from '../home-view.js';
import { WsIcon } from '../components/Sidebar.jsx';
import { Icon } from '../components/ui.jsx';
import { BirgonaWelcome, BirgonaEmpty, BirgonaLoader } from '../components/Birgona.jsx';
import { useAuth, displayName } from '../auth-view.js';
import { useLimits } from '../use-limits.js';
import { LimitsCard } from '../components/LimitsStrip.jsx';

const PREFS_KEY = 'forge.home.prefs';
const readPrefs = () => { try { const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; return { period: periodById(p.period).id, mode: modeById(p.mode).id, cache: p.cache === true }; } catch { return { period: '30', mode: 'daily', cache: false }; } };
const RECENT_LIMIT = 6, SEARCH_LIMIT = 8;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Grupo de botões de uma escolha só (botões com aria-pressed, como os filtros do resto do app). */
function Segmented({ label, items, value, onPick }) {
  return (
    <div className="hm-seg" role="group" aria-label={label}>
      {items.map((it) => <button key={it.id} type="button" className={`hm-segbtn${value === it.id ? ' on' : ''}`} aria-pressed={value === it.id} onClick={() => onPick(it.id)}>{it.label}</button>)}
    </div>
  );
}

/**
 * Barras empilhadas por provider (SVG). O gráfico é um grupo focável: com o mouse, a dica segue a barra sob o ponteiro; com o teclado, as setas percorrem as barras (Home/End, Esc fecha)
 * e um aviso falado (região viva) descreve a barra atual. Uma tabela só para leitores de tela traz TODOS os valores.
 */
function Chart({ series, looks, modeNoun, caption }) {
  const { buckets, ids, max } = series, n = buckets.length;
  const [cursor, setCursor] = useState(null);
  const box = useRef(null);
  useEffect(() => { setCursor(null); }, [n]); // outra janela ou agrupamento (muda o número de barras): a barra marcada deixa de valer; atualizações de dados mantêm a dica
  const ticks = useMemo(() => axisTicks(buckets), [buckets]);
  const at = (e) => { const r = box.current.getBoundingClientRect(); return r.width ? Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))) : null; };
  const key = (e) => {
    const k = e.key, cur = cursor ?? (k === 'ArrowLeft' || k === 'End' ? n : -1);
    let next = null;
    if (k === 'ArrowRight') next = Math.min(n - 1, cur + 1); else if (k === 'ArrowLeft') next = Math.max(0, cur - 1); else if (k === 'Home') next = 0; else if (k === 'End') next = n - 1;
    else if (k === 'Escape' && cursor !== null) { e.preventDefault(); setCursor(null); return; } else return;
    e.preventDefault(); setCursor(next);
  };
  const b = cursor !== null ? buckets[cursor] : null;
  const say = b ? `${b.label}: ${fmtTokens(b.total)} tokens. ${ids.filter((id) => b.values[id] > 0).map((id) => `${looks[id].label} ${fmtTokens(b.values[id])}`).join(', ')}` : '';
  const pos = cursor === null ? 0 : ((cursor + 0.5) / n) * 100;
  return (
    <div className="hm-chartwrap">
      <div ref={box} className="hm-chart" tabIndex={0} role="group" aria-roledescription="gráfico de barras"
        aria-label={`Gráfico de barras empilhadas por provider, uma barra por ${modeNoun}, ${n} barras. Use as setas para percorrer. A tabela completa vem logo depois.`}
        onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setCursor(at(e)); }} onPointerDown={(e) => setCursor(at(e))} onPointerLeave={() => setCursor(null)} onBlur={() => setCursor(null)} onKeyDown={key}>
        <svg viewBox={`0 0 ${n * 10} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false" shapeRendering="crispEdges">
          {cursor !== null && <rect className="hm-hl" x={cursor * 10} y="0" width="10" height="100" />}
          {buckets.map((bk, i) => {
            let y = 100;
            return <g key={bk.key}>{ids.map((id) => {
              const v = bk.values[id]; if (!(v > 0) || !(max > 0)) return null;
              const h = Math.max(0.9, (v / max) * 100); y -= h;
              return <rect key={id} x={i * 10 + 1.2} y={y} width="7.6" height={h} fill={looks[id].color} />;
            })}</g>;
          })}
        </svg>
        {b && (
          <div className={`hm-tip${cursor / n > 0.7 ? ' left' : cursor / n < 0.3 ? ' right' : ''}`} style={{ left: `${pos}%` }} aria-hidden="true">
            <b>{b.label}</b>
            <span className="hm-tip-total">{fmtExact(b.total)} tokens</span>
            {ids.filter((id) => b.values[id] > 0).map((id) => <span key={id} className="hm-tip-row"><i style={{ background: looks[id].color }} />{looks[id].label}<em>{fmtExact(b.values[id])}</em></span>)}
            {!ids.some((id) => b.values[id] > 0) && <span className="hm-tip-row">sem consumo</span>}
          </div>
        )}
      </div>
      <div className="hm-axis" aria-hidden="true">{ticks.map((t) => <span key={t.index} style={{ left: `${(t.index / n) * 100}%` }}>{t.label}</span>)}</div>
      <div className="hm-sr" role="status" aria-live="polite">{say}</div>
      <table className="hm-sr">
        <caption>{caption}</caption>
        <thead><tr><th scope="col">Período</th>{ids.map((id) => <th key={id} scope="col">{looks[id].label}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>{buckets.filter((bk) => bk.total > 0).map((bk) => <tr key={bk.key}><th scope="row">{bk.label}</th>{ids.map((id) => <td key={id}>{fmtExact(bk.values[id])}</td>)}<td>{fmtExact(bk.total)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Bloco "Atividade de tokens": consumo real das contas conectadas (dentro e fora do FORGE), lido pelo servidor. Nada aqui é simulado. */
function TokenActivity() {
  const [prefs, setPrefs] = useState(readPrefs);
  const set = (patch) => setPrefs((p) => { const next = { ...p, ...patch }; try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* só conveniência */ } return next; });
  const period = periodById(prefs.period), mode = modeById(prefs.mode), withCache = prefs.cache;
  const { status, data, error, scanning } = useProviderActivity({ days: period.days });
  const [today, setToday] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setToday(new Date()), 60_000); return () => clearInterval(t); }, []); // vira o dia sem recarregar
  const win = useMemo(() => windowOf(data, period.days, today), [data, period.days, today]);
  const view = useMemo(() => {
    if (!data) return null;
    const totals = providerTotals(data, win, withCache);
    return { totals, sum: totals.reduce((s, t) => s + t.total, 0), peak: peakDay(data, win, withCache), series: buildSeries(data, { win, mode: mode.id, withCache }), looks: Object.fromEntries(totals.map((t) => [t.id, t])) };
  }, [data, win, withCache, mode.id]);
  const has = !!view && view.sum > 0;
  const since = longDate(win.start);
  const caption = `Tokens por ${mode.noun}${mode.id === 'cumulative' ? ' (acumulado)' : ''} e por provider, ${withCache ? 'com cache' : 'entrada e saída'}, desde ${since}`;

  return (
    <section className="hm-card hm-act" aria-labelledby="hm-act-h">
      <div className="hm-ctrls">
        <h2 id="hm-act-h" className="hm-ttl">Atividade de tokens</h2>
        <Segmented label="Período" items={PERIODS} value={period.id} onPick={(id) => set({ period: id })} />
        <Segmented label="Agrupamento" items={MODES} value={mode.id} onPick={(id) => set({ mode: id })} />
      </div>
      <div className="hm-totalrow">
        <p className="hm-total" title={has ? `${fmtExact(view.sum)} tokens` : undefined}>
          <strong>{has ? fmtTokens(view.sum) : '—'}</strong> <span>{totalCaption(withCache)} desde {since}</span>
        </p>
        <button type="button" role="switch" aria-checked={withCache} className="hm-switch" onClick={() => set({ cache: !withCache })} title="Soma também o contexto lido do cache (leitura e criação)">
          <i aria-hidden="true" /><span>somar o cache</span>
        </button>
      </div>

      {status === 'error' && <p className="hm-note err" role="alert">{error}{data ? ' Mostrando a última leitura.' : ''}</p>}
      {data && view && estimatedLabels(data, win).length > 0 && <p className="hm-note" role="note">{estimatedLabels(data, win).join(' e ')}: o consumo por dia é estimado (a CLI só guarda o total de cada sessão, repartido pelos dias em que ela respondeu). O total geral é exato.</p>}

      {!data && status === 'loading' && <div className="hm-loading" aria-busy="true"><BirgonaLoader text="Lendo o consumo das contas conectadas..." /></div>}
      {!data && status === 'error' && <div className="hm-empty"><BirgonaEmpty mood="error" size={48} title="Sem dados de consumo para mostrar." /></div>}
      {data && !has && !scanning && <div className="hm-empty"><BirgonaEmpty mood="sleepy" size={48} title="Nenhum consumo encontrado nas contas conectadas" description={period.days > 0 ? `Nada registrado nos últimos ${period.days} dias.` : null} /></div>}
      {data && !has && scanning && <div className="hm-loading" aria-busy="true"><BirgonaLoader mood="thinking" text="Ainda sem consumo lido." /></div>}

      {has && (
        <>
          <p className="hm-peak">maior dia: {view.peak ? <><b>{fmtTokens(view.peak.total)}</b> <span>({longDate(view.peak.day)})</span></> : '—'}</p>
          <Chart series={view.series} looks={view.looks} modeNoun={mode.noun} caption={caption} />
          <div className="hm-share" role="img" aria-label={`Proporção por provider: ${view.totals.map((t) => `${t.label} ${fmtPct(t.total, view.sum)}`).join(', ')}`}>
            {view.totals.map((t) => <i key={t.id} style={{ flexGrow: t.total, background: t.color }} />)}
          </div>
          <ul className="hm-legend" aria-label="Consumo por provider">
            {view.totals.map((t) => (
              <li key={t.id} title={`${fmtExact(t.total)} tokens`}>
                <i style={{ background: t.color }} aria-hidden="true" /><span className="hm-lg-name">{t.label}</span><span className="hm-lg-val">{fmtTokens(t.total)}</span><span className="hm-lg-pct">{fmtPct(t.total, view.sum)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Cartão "Workspaces recentes": os usados mais recentemente (do registro real de atividade, terminais, missões e tópicos). Clicar abre o workspace no Cockpit. A busca mora no campo grande do topo. */
function RecentCard({ recents, count, envOf, onOpenWorkspace, onOpenWorkspaces }) {
  const list = recents.slice(0, RECENT_LIMIT);
  return (
    <section className="hm-card hm-side" aria-labelledby="hm-ws-h">
      <header className="hm-cardhead">
        <h2 id="hm-ws-h" className="hm-ttl">Workspaces <span className="hm-n">{count}</span></h2>
        <button type="button" className="hm-link" onClick={onOpenWorkspaces}>Todos <Icon name="chevronRight" size={12} /></button>
      </header>
      {count === 0
        ? <BirgonaEmpty size={44} title="Nenhum workspace ainda" description="Um workspace é a pasta de um projeto onde as IAs trabalham." action={<button type="button" className="btn sm" onClick={onOpenWorkspaces}>Adicionar um workspace</button>} />
        : <RecentList list={list} envOf={envOf} onOpenWorkspace={onOpenWorkspace} />}
    </section>
  );
}

/** Lista de workspaces (recentes no cartão, resultados da busca no campo do topo). */
function RecentList({ list, envOf, onOpenWorkspace, id }) {
  return (
    <ul className="hm-recents" id={id}>
      {list.map((r) => {
        const e = envOf.get(r.id);
        return (
          <li key={r.id}>
            <button type="button" className="hm-recent" onClick={() => onOpenWorkspace(r.id)} title={r.path} aria-label={`${r.name}${r.ago ? `, usado ${r.ago}` : ''}`}>
              <WsIcon tone={e ? wsTone(e) : 'idle'} agent={e?.agent ?? null} />
              <span className="hm-rname">{r.name}</span>
              <span className="hm-ago">{r.ago}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Campo grande em pílula (no espírito do composer): busca um workspace e o abre. Enter ou a seta abrem o primeiro resultado; vazio, a seta continua de onde parou.
 * O "+" é o mesmo "Novo workspace" de antes. Nada novo: só as ações que o Início já tinha, reunidas num lugar.
 */
function OpenField({ query, setQuery, matches, cont, envOf, onOpenWorkspace, onOpenWorkspaces }) {
  const q = query.trim(), first = q ? matches[0] : null;
  const go = () => { if (first) onOpenWorkspace(first.id); else if (!q && cont) onOpenWorkspace(cont.workspaceId); };
  const can = !!first || (!q && !!cont);
  const goLabel = first ? `Abrir ${first.name}` : cont && !q ? `Continuar: ${cont.parts.join(', ')}` : 'Abrir workspace';
  return (
    <div className={`hm-field${q ? ' has-q' : ''}`}>
      <div className="hm-q">
        <Icon name="search" size={18} />
        <input type="search" value={query} placeholder="Abrir ou continuar um workspace…" aria-label="Buscar workspace" autoComplete="off" spellCheck={false} maxLength={80}
          aria-controls={q ? 'hm-matches' : undefined}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery(''); } else if (e.key === 'Enter' && can) { e.preventDefault(); go(); } }} />
      </div>
      {q && (matches.length
        ? <div className="hm-matches"><h3 className="hm-label">Resultados</h3><RecentList id="hm-matches" list={matches} envOf={envOf} onOpenWorkspace={onOpenWorkspace} /></div>
        : <p className="hm-muted hm-nomatch" role="status">Nenhum workspace encontrado.</p>)}
      <div className="hm-fieldbar">
        <button type="button" className="hm-round hm-plus" onClick={onOpenWorkspaces} aria-label="Novo workspace" title="Novo workspace"><Icon name="plus" size={18} /></button>
        <button type="button" className="hm-chipbtn" onClick={onOpenWorkspaces}><Icon name="workspace" size={15} /><span>Workspaces</span></button>
        <button type="button" className="hm-round hm-go" onClick={go} disabled={!can} aria-label={goLabel} title={goLabel}><Icon name="arrowRight" size={18} /></button>
      </div>
    </div>
  );
}

/** Cartão "Continuar": onde você parou (workspace e tópico mais recentes). */
function ContinueCard({ cont, ago, env, onOpenWorkspace }) {
  const [ws, ...rest] = cont.parts;
  return (
    <button type="button" className="hm-card hm-cont" onClick={() => onOpenWorkspace(cont.workspaceId)} aria-label={`Continuar: ${cont.parts.join(', ')}`}>
      <span className="hm-cont-k"><Icon name="play" size={12} />Continuar</span>
      <span className="hm-cont-ws"><WsIcon tone={env ? wsTone(env) : 'idle'} agent={env?.agent ?? null} /><span>{ws}</span></span>
      {rest.length > 0 && <span className="hm-cont-path">{rest.map((p, i) => <React.Fragment key={i}>{i > 0 && <em aria-hidden="true"> › </em>}<span>{p}</span></React.Fragment>)}</span>}
      {ago && <span className="hm-cont-ago">usado {ago}</span>}
      <span className="hm-cont-go" aria-hidden="true">Abrir <Icon name="arrowRight" size={14} /></span>
    </button>
  );
}

/** Cartão "Limites": o uso das contas conectadas (5 h e semana) por provedor; o botão de cada um abre o mesmo painel da barra de status. */
function LimitsCardBox() {
  const { limits, now, refresh } = useLimits();
  return (
    <section className="hm-card hm-limits" aria-labelledby="hm-lim-h">
      <header className="hm-cardhead"><h2 id="hm-lim-h" className="hm-ttl">Limites</h2></header>
      <LimitsCard limits={limits} now={now} refresh={refresh} />
    </section>
  );
}

/**
 * Página Início (a de abertura do app), no espírito do Grok: a Birgona grande com a saudação, um campo grande em pílula que abre ou continua um workspace
 * e, embaixo, uma grade de cartões leves (Continuar, Workspaces recentes, Limites e Atividade).
 * Tudo vem do servidor (workspaces, atividade, terminais, /api/limits e /api/provider-activity); sem dado, a tela diz isso em vez de preencher.
 */
export default function Home({ onOpenWorkspaces, onOpenWorkspace }) {
  const { workspaces, activity, terminals, topics, activeTopicIds, state, workingIds, maestro } = useStore();
  const { user } = useAuth();
  const firstName = user ? displayName(user).split(' ')[0] : '';
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []); // "há 39 min" anda sozinho
  const sessions = terminals?.sessions ?? [];
  const base = { workspaces, activity, sessions, topics, now };
  const recents = useMemo(() => recentWorkspaces(base), [workspaces, activity, terminals, topics, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const matches = useMemo(() => (query.trim() ? recentWorkspaces({ ...base, query }).slice(0, SEARCH_LIMIT) : []), [workspaces, activity, terminals, topics, query, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const cont = useMemo(() => continueTarget({ ...base, activeTopicIds }), [workspaces, activity, terminals, topics, activeTopicIds, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const envOf = useMemo(() => new Map(environments({ workspaces, sessions, activeId: state?.activeWorkspace?.id ?? null, workingIds, maestroTasks: maestro?.tasks ?? [] }).map((e) => [e.id, e])), [workspaces, terminals, state, workingIds, maestro]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="hm-scroll" data-testid="home-page">
      <div className="hm">
        <header className="hm-hero">
          <BirgonaWelcome name={firstName} size={104} subtitle={workspaces.length ? `${plural(workspaces.length, 'workspace', 'workspaces')} prontos para trabalhar` : 'Comece abrindo a pasta de um projeto'}>
            <OpenField query={query} setQuery={setQuery} matches={matches} cont={cont} envOf={envOf} onOpenWorkspace={onOpenWorkspace} onOpenWorkspaces={onOpenWorkspaces} />
          </BirgonaWelcome>
        </header>

        <div className="hm-grid">
          {cont && <ContinueCard cont={cont} ago={recents.find((r) => r.id === cont.workspaceId)?.ago ?? null} env={envOf.get(cont.workspaceId)} onOpenWorkspace={onOpenWorkspace} />}
          <RecentCard recents={recents} count={workspaces.length} envOf={envOf} onOpenWorkspace={onOpenWorkspace} onOpenWorkspaces={onOpenWorkspaces} />
          <LimitsCardBox />
          <TokenActivity />
        </div>
      </div>
    </div>
  );
}
