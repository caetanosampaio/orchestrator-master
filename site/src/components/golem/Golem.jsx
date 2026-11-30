import React from 'react';
import { golemSprite, paletteFor, runs, HOT } from '@forge/pixel-golem.js';
import { STAGES, METALS, IRON, alloyOf, MOOD_LABEL } from '@forge/golem.js';

/**
 * O golem de liga do app, em pixel art, no site. A grade de cada fase e a paleta vêm de client/src/pixel-golem.js e as animações de
 * client/src/golem.css (importado em index.css): é o MESMO golem do FORGE, sem cópia. Espelha client/src/components/GolemSprite.jsx.
 *
 * Props: `stage` 0..6 (Faísca -> Titã mítico), `mix` = [{ id: 'claude', tokens: 70 }, { id: 'codex', tokens: 30 }] (a liga sai das IAs; sem mix = ferro),
 * ou `colors` = { base, mid, hi } direto; `mood` = working | slowing | cheer | cooling | idle | drowsy | sleep; `burst` (martela mais rápido);
 * `alert` ("!" piscando); `quiet` (sem Zzz nem "!"); `scale` = pixels de tela por pixel do desenho (inteiro, para bordas nítidas).
 */
function Pixels({ list, pal, hot = true }) {
  return runs(list).map(([x, y, w, ch], i) => (
    <rect key={i} x={x} y={y} width={w} height="1" fill={pal[ch] ?? '#ff00ff'} className={hot && HOT.has(ch) ? 'px-hot' : undefined} />
  ));
}
const Fx = ({ list, pal, cls }) => list.map(([x, y, ch], i) => (
  <rect key={i} x={x} y={y} width="1" height="1" fill={pal[ch]} className={`${cls} f${i % 5}${ch === 'S' ? ' steam' : ''}`} />
));
const HAMMER = new Set(['working', 'slowing']);

function Eyes({ eyes, mood, pal }) {
  if (!eyes) return null;
  const P = (list) => <Pixels list={list} pal={pal} hot={false} />;
  if (mood === 'sleep') return <g className="px-eyes">{P(eyes.closed)}</g>;
  if (mood === 'cheer') return <g className="px-eyes">{P(eyes.happy)}</g>;
  if (mood === 'drowsy') return <g className="px-eyes"><g className="px-eh">{P(eyes.half)}</g><g className="px-ed">{P(eyes.closed)}</g></g>;
  if (mood === 'idle') return <g className="px-eyes"><g className="px-gc">{P(eyes.open)}</g><g className="px-gl">{P(eyes.left)}</g><g className="px-gr">{P(eyes.right)}</g><g className="px-gb">{P(eyes.closed)}</g></g>;
  return <g className="px-eyes"><g className="px-eo">{P(eyes.open)}</g><g className="px-ec">{P(eyes.closed)}</g></g>;
}

/** Pose parada (sem animação): braços erguidos em vitória e olhos felizes. Só do site; o app não tem esse modo. */
function StillGolem({ sp, pal, scale, className, title }) {
  const arms = sp.poses?.up ?? sp.arms;
  return (
    <svg className={`gl gl-still ${className}`} width={sp.w * scale} height={sp.h * scale} viewBox={`0 0 ${sp.w} ${sp.h}`} shapeRendering="crispEdges"
      role={title ? 'img' : undefined} aria-hidden={title ? undefined : 'true'} aria-label={title} focusable="false">
      <Pixels list={sp.body} pal={pal} hot={false} />
      {arms.length > 0 && <Pixels list={arms} pal={pal} hot={false} />}
      {sp.eyes && <Pixels list={sp.eyes.happy} pal={pal} hot={false} />}
    </svg>
  );
}

function Golem({ stage = 3, mix, colors, mood = 'working', burst = false, alert = false, quiet = true, scale = 6, className = '', title, pose }) {
  const alloy = colors ? null : alloyOf(mix ?? []);
  const sp = golemSprite(stage);
  if (pose === 'victory') return <StillGolem sp={sp} pal={paletteFor(colors ?? alloy.colors, 'cheer')} scale={scale} className={className} title={title} />;
  const pal = paletteFor(colors ?? alloy.colors, mood);
  const fx = mood === 'sleep' || mood === 'drowsy' ? [] : HAMMER.has(mood) ? sp.fx.working : mood === 'cooling' ? [...sp.fx.idle, ...sp.fx.cool] : sp.fx.idle;
  const posed = !!sp.poses && (HAMMER.has(mood) || mood === 'cheer');
  const cls = ['gl', `gl-s${Math.round(stage)}`, `gl-m-${mood}`, posed ? 'gl-posed' : '', burst && mood === 'working' ? 'gl-burst' : '', alert && !quiet ? 'gl-alert' : '', className].filter(Boolean).join(' ');
  return (
    <svg className={cls} width={sp.w * scale} height={sp.h * scale} viewBox={`0 0 ${sp.w} ${sp.h}`} shapeRendering="crispEdges"
      role={title ? 'img' : undefined} aria-hidden={title ? undefined : 'true'} aria-label={title} focusable="false">
      <g className="px-all">
        <g className="px-body"><Pixels list={sp.body} pal={pal} /></g>
        {sp.arms.length > 0 && <g className="px-arms px-pose-rest"><Pixels list={sp.arms} pal={pal} /></g>}
        {posed && <g className="px-pose-up"><Pixels list={sp.poses.up} pal={pal} /></g>}
        {posed && HAMMER.has(mood) && <g className="px-pose-slam"><Pixels list={sp.poses.slam} pal={pal} /></g>}
        <Eyes eyes={sp.eyes} mood={mood} pal={pal} />
        {fx.length > 0 && <g className="px-fx"><Fx list={fx} pal={pal} cls="px-f" /></g>}
        {HAMMER.has(mood) && sp.fx.hit.length > 0 && <g className="px-hit"><Fx list={sp.fx.hit} pal={pal} cls="px-h" /></g>}
        {mood === 'cheer' && <g className="px-cheer"><Fx list={sp.fx.cheer} pal={pal} cls="px-c" /></g>}
      </g>
      {!quiet && alert && <g className="px-alert"><Pixels list={sp.alert} pal={pal} hot={false} /></g>}
      {!quiet && !alert && mood === 'sleep' && <g className="px-zzz"><g className="px-z z1"><Pixels list={sp.zzz} pal={pal} hot={false} /></g><g className="px-z z2"><Pixels list={sp.zzz} pal={pal} hot={false} /></g></g>}
    </svg>
  );
}

// Memoizado: as demos re-renderizam muito (digitação) e o golem são centenas de <rect>; com as mesmas props, nada muda.
export default React.memo(Golem);

/** Dados do golem para as seções (fases, metais de cada IA, cálculo da liga, rótulos dos humores). */
export { STAGES, METALS, IRON, alloyOf, MOOD_LABEL };
