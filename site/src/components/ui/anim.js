// Pausa global das animações (WCAG 2.2.2): data-anim="paused" no <html> (ausente = rodando), lembrada no navegador.
import { MotionGlobalConfig } from 'motion/react';

const KEY = 'forge-site-anim';
const apply = (paused) => {
  MotionGlobalConfig.skipAnimations = paused; // as animações do motion vão direto ao estado final
  if (paused) document.documentElement.dataset.anim = 'paused'; else delete document.documentElement.dataset.anim;
};

/** Antes de montar a página: a escolha guardada vale; sem escolha, começa pausado para quem pede menos movimento. */
export function initAnim() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* armazenamento bloqueado: segue a preferência do sistema */ }
  apply(saved ? saved === 'paused' : window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function setAnimPaused(paused) {
  apply(paused);
  try { localStorage.setItem(KEY, paused ? 'paused' : 'running'); } catch { /* idem */ }
}
