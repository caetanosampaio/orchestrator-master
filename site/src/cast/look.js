// Os olhos dos bonecos seguem o cursor (ou o último toque). Um único ouvinte e um único quadro de animação para todos;
// cada boneco recebe --lx/--ly (-1..1) no próprio elemento, sem re-renderizar o React.
const subs = new Set();
let px = null, py = null, raf = 0, bound = false;

const still = () => document.documentElement.dataset.anim === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function tick() {
  raf = 0;
  if (px == null) return;
  for (const el of subs) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) continue; // fora da tela: nada a fazer
    const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height * 0.5), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160);
    el.style.setProperty('--lx', ((dx / d) * k).toFixed(2));
    el.style.setProperty('--ly', ((dy / d) * k).toFixed(2));
  }
}
function onMove(e) {
  if (still()) return;
  px = e.clientX; py = e.clientY;
  if (!raf) raf = requestAnimationFrame(tick);
}
/** Registra um <svg> de boneco; devolve a função que o remove. */
export function subscribeLook(el) {
  if (!el) return undefined;
  subs.add(el);
  if (!bound) { bound = true; window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('pointerdown', onMove, { passive: true }); }
  return () => {
    subs.delete(el); el.style.removeProperty('--lx'); el.style.removeProperty('--ly');
    if (!subs.size && bound) { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onMove); bound = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } } // ninguém mais olha: solta os ouvintes
  };
}
