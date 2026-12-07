import React, { useEffect, useState } from 'react';
import { scene, banner, SCENE_FRAMES } from '../ascii-art.js';

const reducedNow = () => { try { return document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/** Relógio dos quadros: 0 se o movimento está reduzido (ou `still`), senão avança a cada `ms`. Para com a aba oculta. */
function useFrame(ms, still) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still || reducedNow()) return undefined;
    const t = setInterval(() => { if (!document.hidden) setN((x) => x + 1); }, ms);
    return () => clearInterval(t);
  }, [ms, still]);
  return still || reducedNow() ? 2 : n; // parado: o quadro do martelo batendo, com faíscas
}

/** A forja em ASCII (bigorna, martelo, faíscas, tochas e espadas): decorativa, fora da árvore de acessibilidade. */
export default function AsciiScene({ className = '', still = false, ms = 420 }) {
  const n = useFrame(ms, still);
  return <pre className={`ascii ${className}`.trim()} aria-hidden="true">{scene(n % SCENE_FRAMES).join('\n')}</pre>;
}

/** O título "FORGE" em letras de bloco. */
export function AsciiBanner({ text = 'FORGE', className = '' }) {
  return <pre className={`ascii ${className}`.trim()} role="img" aria-label={text}>{banner(text).join('\n')}</pre>;
}

const SPIN = ['|', '/', '-', String.fromCharCode(92)]; // | / - e a barra invertida

/** Espera animada em ASCII. */
export function AsciiSpinner({ className = '' }) {
  const n = useFrame(140, false);
  return <span className={`ascii-spin ${className}`.trim()} aria-hidden="true">{SPIN[n % 4]}</span>;
}
