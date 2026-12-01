// O relógio das cenas em pixel art: monta uma cena (scenes/*.js) num <canvas>, sempre em escala inteira, e a redesenha só perto da tela e com a janela visível.
// Usado pelo PixelScene.jsx. Sem React. "Animações reduzidas" (do app ou do sistema) = um quadro parado.
import { reducedMotion } from '@forge/smith-player.js';

const STILL = 4000; // o instante mostrado a quem usa "Animações reduzidas"

/**
 * `scene(W, H)` pinta as camadas paradas e devolve `draw(g, t, props)`. `box` = o elemento que a cena preenche; `scale` = pixels de tela por pixel do desenho (número ou função da largura da janela).
 * `read()` = props atuais. Devolve { refresh, stop }: `refresh` redesenha na hora (as props mudaram).
 */
export function playScene(canvas, box, scene, { scale = 3, fps = 14, read = () => null, margin = '500px 0px' } = {}) {
  const g = canvas.getContext('2d');
  let draw = null, W = 0, H = 0, raf = 0, last = 0, seen = false, dead = false, timer = 0;
  const paint = (t) => { if (!draw) return; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; draw(g, reducedMotion() ? STILL : t, read()); };
  const build = () => {
    const r = box.getBoundingClientRect(), s = typeof scale === 'function' ? scale(window.innerWidth) : scale, w = Math.ceil(r.width / s), h = Math.ceil(r.height / s);
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; canvas.width = W; canvas.height = H; canvas.style.width = `${W * s}px`; canvas.style.height = `${H * s}px`; g.imageSmoothingEnabled = false;
    draw = scene(W, H); paint(performance.now());
  };
  const awake = () => seen && !document.hidden && !dead;
  const loop = (t) => { raf = 0; if (!awake()) return; if (t - last >= 1000 / fps - 4) { last = t; paint(t); } if (!reducedMotion()) raf = requestAnimationFrame(loop); };
  const wake = () => { if (!raf && awake()) raf = requestAnimationFrame(loop); };
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) build(); wake(); }, { rootMargin: margin });
  const ro = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (draw || seen) build(); }, draw ? 120 : 0); });
  const mo = new MutationObserver(wake), mq = window.matchMedia?.('(prefers-reduced-motion: reduce)'); // ligar ou desligar as animações vale na hora
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] }); mq?.addEventListener('change', wake);
  io.observe(box); ro.observe(box); document.addEventListener('visibilitychange', wake);
  return {
    refresh() { paint(performance.now()); wake(); },
    stop() { dead = true; cancelAnimationFrame(raf); clearTimeout(timer); io.disconnect(); ro.disconnect(); mo.disconnect(); mq?.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake); },
  };
}
