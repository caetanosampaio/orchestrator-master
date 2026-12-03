import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { playSmith, smithSize } from '@forge/smith-player.js';
import { STAGES, MOOD_LABEL } from '@forge/smith.js';
import { useAnimPaused } from '../ui/motion.jsx';

/**
 * O ferreiro do app, em pixel art, no site. O desenho e a animação vêm de client/src (pixel-smith.js, smith-gear.js, smith-frames.js e smith-player.js): é o MESMO ferreiro do FORGE,
 * sem cópia. Espelha client/src/components/SmithSprite.jsx.
 *
 * Props: `stage` 0..6 (Aprendiz -> Lenda da forja; cada nível com a sua roupa, joias e forja: smith-gear.js);
 * `mood` = working | slowing | cheer | cooling | idle | drowsy | sleep; `burst` (martela mais rápido); `alert` ("!" piscando); `quiet` (sem Zzz nem "!");
 * `mini` = só ele, sem a bigorna; `still` = parado; `scale` = pixels de tela por pixel do desenho (inteiro, para bordas nítidas).
 */
function Smith({ stage = 3, mood = 'working', burst = false, alert = false, quiet = true, mini = false, still: stillProp = false, scale = 4, className = '', title }) {
  const paused = useAnimPaused(), still = stillProp || paused;
  const el = useRef(null), player = useRef(null), props = useRef(null);
  props.current = { stage, mood, burst, alert, quiet, mini, still };
  useLayoutEffect(() => { player.current = playSmith(el.current, () => props.current); return () => { player.current.stop(); player.current = null; }; }, []);
  useEffect(() => { player.current?.refresh(); }, [stage, mood, burst, alert, quiet, mini, still]);
  const { w, h } = smithSize(mini);
  return <canvas ref={el} className={`smith-px ${className}`.trim()} style={{ width: w * scale, height: h * scale }} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'} />;
}

// Memoizado: as demos re-renderizam muito (digitação); com as mesmas props, o canvas segue sozinho.
export default React.memo(Smith);

/** Dados do ferreiro para as seções (níveis e rótulos dos humores). */
export { STAGES, MOOD_LABEL };
