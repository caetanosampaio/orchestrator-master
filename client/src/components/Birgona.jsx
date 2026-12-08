/**
 * Birgona: a bigorna-mascote do FORGE, viva. A forma é a da logo (forge-logo.mjs); a lógica pura fica em birgona-core.mjs e o visual em birgona.css.
 *
 * <Birgona size={48} mood="idle" lookAt="cursor" className="" title={null} />
 *   size    largura/altura em px (padrão 48)
 *   mood    'idle' | 'thinking' | 'working' | 'happy' | 'sleepy' | 'error' | 'listening' (padrão 'idle')
 *           thinking = olha para cima e para os lados; working = faíscas saltando; happy = olhos curvados e pulinho;
 *           sleepy = pálpebras caindo e "zZ"; error = olhos em x, pequenos, e tremor leve; listening = olhos arregalados, respirando fundo
 *   lookAt  'cursor' (segue o ponteiro, limitado ao corpo) | 'center' | { x, y } (direção fixa, -1..1)
 *   title   texto acessível; sem ele a figura é decorativa (aria-hidden)
 *
 * Uma cor só (currentColor): os olhos são FUROS no corpo (máscara SVG com furos deslocáveis), então funciona em fundo claro e escuro.
 * Leve: um único listener de pointermove para todas as instâncias, laço de quadros só enquanto os olhos andam, pausa fora da tela e com a aba oculta.
 * Movimento reduzido (prefers-reduced-motion ou Configurações > "Animações reduzidas"): pose estática do humor, sem piscar nem seguir o cursor.
 *
 * Também exporta:
 *   <BirgonaLoader text="Carregando agentes" size={22} />                     carregamento (Birgona pequena + faíscas em onda); role="status"
 *   <BirgonaEmpty title="Nada aqui" description="..." action={<button/>} />    estado vazio; action também aceita { label, onClick }
 *   <BirgonaWelcome name="Ana" subtitle="..." />                               saudação grande pela hora do dia ("Boa tarde, Ana")
 */
import React, { useEffect, useId, useRef } from 'react';
import { BODY_PATH, SPARK_PATHS, VIEWBOX, EYE_L, EYE_R, moodPose, normalizeMood, gazeTarget, approach, nextBlink, BLINK_MS, DOUBLE_GAP_MS, greeting, safeId } from '../birgona-core.mjs';
import { usePrefs, usePrefersReduced } from '../hooks.js';
import '../birgona.css';

// ---- Um único listener de ponteiro para todas as Birgonas; um laço de quadros só enquanto alguma ainda está movendo os olhos. ----
const hub = { subs: new Set(), pointer: null, raf: 0 };
const frame = () => {
  hub.raf = 0;
  if (typeof document !== 'undefined' && document.hidden) return; // aba oculta: nada; volta no próximo movimento ou na volta da aba
  let busy = false;
  for (const s of hub.subs) if (s.step(hub.pointer)) busy = true;
  if (busy) kick();
};
const kick = () => { if (!hub.raf && typeof requestAnimationFrame === 'function') hub.raf = requestAnimationFrame(frame); };
const onMove = (e) => { hub.pointer = { x: e.clientX, y: e.clientY }; kick(); };
const onLeave = (e) => { if (!e.relatedTarget) { hub.pointer = null; kick(); } };
const onVisible = () => { if (!document.hidden) kick(); };
function subscribe(s) {
  hub.subs.add(s);
  if (hub.subs.size === 1) {
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisible);
  }
  kick();
  return () => {
    hub.subs.delete(s);
    if (hub.subs.size === 0) {
      window.removeEventListener('pointermove', onMove); document.removeEventListener('pointerout', onLeave); document.removeEventListener('visibilitychange', onVisible);
      if (hub.raf) { cancelAnimationFrame(hub.raf); hub.raf = 0; }
    }
  };
}

/** Movimento reduzido: preferência do app (prefs.motion) ou do sistema. */
export function useBirgonaStill() {
  const [prefs] = usePrefs(); const sys = usePrefersReduced();
  return sys || prefs.motion === 'reduced';
}

const eyeHole = (e, kind) => {
  if (kind === 'arc') return <path className="bg-eye-arc" d={`M${e.cx - e.rx} ${e.cy + 1.6} Q${e.cx} ${e.cy - 4.6} ${e.cx + e.rx} ${e.cy + 1.6}`} fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" />;
  if (kind === 'x') {
    const r = 2.4;
    return <path className="bg-eye-x" d={`M${e.cx - r} ${e.cy - r} L${e.cx + r} ${e.cy + r} M${e.cx + r} ${e.cy - r} L${e.cx - r} ${e.cy + r}`} fill="none" stroke="#000" strokeWidth="1.9" strokeLinecap="round" />;
  }
  return <ellipse className="bg-eye" cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} fill="#000" />;
};
// Pálpebra: área "de corpo" (branca na máscara) que desce sobre o furo do olho.
const lid = (e, amount) => (amount > 0 ? <rect className="bg-lid" x={e.cx - e.rx - 0.6} y={e.cy - e.ry - 0.6} width={e.rx * 2 + 1.2} height={(e.ry * 2 + 0.6) * amount + 0.6} fill="#fff" /> : null);
const zPath = (x, y, s) => `M${x} ${y} h${s} l${-s} ${s} h${s}`;

export function Birgona({ size = 48, mood = 'idle', lookAt = 'cursor', className = '', title = null, style }) {
  const m = normalizeMood(mood), pose = moodPose(m), still = useBirgonaStill();
  const id = safeId(useId()), rootRef = useRef(null), gazeRef = useRef(null);
  const live = useRef({ pose, lookAt, still, visible: true, cur: { x: 0, y: 0 } });
  live.current.pose = pose; live.current.lookAt = lookAt; live.current.still = still;

  // Olhar: segue o cursor (ou olha para o ponto pedido / o da pose), com aproximação suave; parado no movimento reduzido.
  useEffect(() => {
    const el = rootRef.current, g = gazeRef.current; if (!el || !g) return undefined;
    const L = live.current;
    const apply = ({ x, y }) => g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    const sub = {
      step(pointer) {
        const follow = !L.still && L.visible && L.lookAt === 'cursor' && L.pose.follow && pointer; // parado/fora da tela: olhar da pose
        let center = null;
        if (follow) { const r = el.getBoundingClientRect(); center = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
        const tgt = gazeTarget({ lookAt: L.lookAt, pose: L.pose, pointer: follow ? pointer : null, center });
        if (L.still || !L.visible) { L.cur = tgt; apply(tgt); return false; }
        const n = approach(L.cur, tgt); L.cur = n; apply(n); return !n.done;
      },
    };
    let io = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver(([en]) => { L.visible = !!en?.isIntersecting; el.classList.toggle('is-offscreen', !L.visible); kick(); });
      io.observe(el);
    }
    const off = subscribe(sub);
    return () => { off(); io?.disconnect(); };
  }, []);
  useEffect(() => { kick(); }, [m, still, typeof lookAt === 'object' ? `${lookAt?.x},${lookAt?.y}` : lookAt]);

  // Piscadas em intervalos irregulares (às vezes duplas); só visível, com a aba à mostra e fora do movimento reduzido.
  useEffect(() => {
    if (still || !pose.blink) return undefined;
    const el = rootRef.current; let t = 0, alive = true;
    const blinkOnce = (after) => { el?.classList.add('is-blink'); t = setTimeout(() => { el?.classList.remove('is-blink'); after?.(); }, BLINK_MS); };
    const schedule = () => {
      const { delay, double } = nextBlink(Math.random, m);
      t = setTimeout(() => {
        if (!alive) return;
        if (document.hidden || !live.current.visible) { schedule(); return; }
        blinkOnce(() => { if (double && alive) t = setTimeout(() => blinkOnce(schedule), DOUBLE_GAP_MS); else if (alive) schedule(); });
      }, delay);
    };
    schedule();
    return () => { alive = false; clearTimeout(t); el?.classList.remove('is-blink'); };
  }, [still, pose.blink, m]);

  const label = title || null;
  const cls = `birgona birgona--${m} bg-sparks--${pose.sparks} bg-body--${pose.body}${still ? ' is-still' : ''}${className ? ` ${className}` : ''}`;
  const sc = pose.scale;
  const eyes = (e) => (
    <g className="bg-eye-wrap" transform={sc !== 1 ? `translate(${e.cx} ${e.cy}) scale(${sc}) translate(${-e.cx} ${-e.cy})` : undefined}>
      {eyeHole(e, pose.eyes)}{pose.eyes === 'oval' ? lid(e, pose.lid) : null}
    </g>
  );
  return (
    <svg ref={rootRef} className={cls} width={size} height={size} viewBox={VIEWBOX} fill="currentColor" focusable="false" style={style}
      role={label ? 'img' : undefined} aria-label={label ?? undefined} aria-hidden={label ? undefined : true}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect x="0" y="0" width="100" height="100" fill="#fff" />
          <g ref={gazeRef} className="bg-gaze"><g className="bg-look">{eyes(EYE_L)}{eyes(EYE_R)}</g></g>
        </mask>
      </defs>
      <g className="bg-fig"><g className="bg-body"><path d={BODY_PATH} mask={`url(#${id})`} /></g></g>
      <g className="bg-sparks">{SPARK_PATHS.map((d, i) => <path key={i} className={`bg-spark bg-spark-${i}`} d={d} />)}</g>
      {pose.sparks === 'zz' ? (
        <g className="bg-zz" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
          <path className="bg-z bg-z-0" d={zPath(74, 27, 4.5)} strokeWidth="1.7" />
          <path className="bg-z bg-z-1" d={zPath(82, 15, 6)} strokeWidth="2" />
        </g>
      ) : null}
    </svg>
  );
}

/** Carregamento: Birgona pequena trabalhando + faíscas em onda. `text` opcional (sem ele, "Carregando" só para leitor de tela). */
export function BirgonaLoader({ text = '', size = 22, className = '', mood = 'working' }) {
  return (
    <span className={`birgona-loader${className ? ` ${className}` : ''}`} role="status" aria-live="polite">
      <span className="birgona-loader-track" aria-hidden="true">
        <Birgona size={size} mood={mood} lookAt="center" />
        <span className="birgona-loader-wave">{[0, 1, 2, 3].map((i) => <i key={i} style={{ '--i': i }} />)}</span>
      </span>
      {text ? <span className="birgona-loader-text">{text}</span> : <span className="birgona-sr">Carregando</span>}
    </span>
  );
}

/** Estado vazio: Birgona + título + descrição + ação opcional (nó React ou { label, onClick }). Centralizado e discreto. */
export function BirgonaEmpty({ title, description = null, action = null, mood = 'idle', size = 64, className = '' }) {
  const act = action && !React.isValidElement(action) && typeof action === 'object' && action.label
    ? <button type="button" className="birgona-empty-action" onClick={action.onClick}>{action.label}</button>
    : action;
  return (
    <div className={`birgona-empty${className ? ` ${className}` : ''}`}>
      <Birgona size={size} mood={mood} className="birgona-empty-figure" />
      {title ? <h3 className="birgona-empty-title">{title}</h3> : null}
      {description ? <p className="birgona-empty-desc">{description}</p> : null}
      {act ? <div className="birgona-empty-actions">{act}</div> : null}
    </div>
  );
}

/** Boas-vindas: saudação grande pela hora do dia, com nome opcional. `children` = conteúdo abaixo (ex.: o composer). */
export function BirgonaWelcome({ name = '', subtitle = null, mood = 'idle', size = 88, className = '', children = null }) {
  const hello = greeting(new Date().getHours()), who = String(name || '').trim();
  return (
    <section className={`birgona-welcome${className ? ` ${className}` : ''}`}>
      <Birgona size={size} mood={mood} className="birgona-welcome-figure" />
      <h1 className="birgona-welcome-title">{who ? `${hello}, ${who}` : hello}</h1>
      {subtitle ? <p className="birgona-welcome-sub">{subtitle}</p> : null}
      {children}
    </section>
  );
}

export default Birgona;
