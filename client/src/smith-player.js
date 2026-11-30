// O relógio do ferreiro: roda pixel-smith.js num <canvas> (usado pelo app e pelo site, sem React). Redesenha só de tempos em tempos (tickOf: rápido martelando, devagar
// cochilando), para quando a janela está escondida ou o desenho fora da tela, e mostra um quadro parado para quem usa "Animações reduzidas".
import { paint, speedOf, tickOf, stillAt, stopClock, isHammering, SIZE, MINI } from './pixel-smith.js';

/** "Animações reduzidas": a preferência do app ou a do sistema. */
export const reducedMotion = () => document.documentElement.dataset.motion === 'reduced' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * Põe um desenho no canvas ampliado `zoom` vezes com bordas nítidas. Numa escala de tela quebrada (1,5) o navegador deixaria uns pixels mais largos que outros; desenhando
 * maior e deixando ele REDUZIR com suavização (classe .soft), todos ficam iguais.
 */
export function blit(canvas, im, zoom = 1) {
  const ctx = canvas.getContext('2d'), w = im.w * zoom, h = im.h * zoom;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  let data = im.data;
  if (zoom > 1) { const src = new Uint32Array(im.data.buffer), out = new Uint32Array(w * h); for (let y = 0; y < h; y++) { const row = Math.floor(y / zoom) * im.w; for (let x = 0; x < w; x++) out[y * w + x] = src[row + Math.floor(x / zoom)]; } data = new Uint8ClampedArray(out.buffer); }
  ctx.putImageData(new ImageData(data, w, h), 0, 0);
}
/** Quantas vezes ampliar para uma escala de tela: inteira = 1 (o CSS amplia nítido); quebrada = 4. */
export const zoomFor = (scale) => (Number.isInteger(scale) ? 1 : 4);

/**
 * Liga o desenho. `read()` devolve as propriedades atuais ({ stage, mood, burst, alert, quiet, mini, still, zoom }); `still` = quadro parado; `zoom` = ver blit.
 * Devolve { refresh, stop }: `refresh` redesenha na hora (as propriedades mudaram).
 */
export function playSmith(canvas, read) {
  let timer = null, clock = 0, last = performance.now(), mood = null, stopAt = null, visible = true, dead = false;
  const draw = () => {
    const p = read(), now = performance.now();
    // ao parar de trabalhar ('slowing') o relógio continua, para terminar só o golpe já começado (stopClock); qualquer outra troca de humor recomeça
    if (p.mood !== mood && !(isHammering(p.mood) && isHammering(mood))) clock = 0;
    else clock += Math.min(250, now - last) * speedOf(p.mood, p.burst);
    if (p.mood !== 'slowing') stopAt = null; else if (stopAt === null) stopAt = mood === 'working' ? stopClock(clock) : clock;
    mood = p.mood; last = now;
    const done = stopAt !== null && clock >= stopAt, shown = done ? 'idle' : p.mood; // terminou o golpe: em pé, parado
    const still = p.still || reducedMotion(), im = paint({ ...p, mood: still && p.mood === 'slowing' ? 'idle' : shown, t: still ? stillAt(shown) : done ? clock - stopAt : clock, crop: p.mini ? MINI : undefined });
    blit(canvas, im, p.zoom ?? 1);
    return p.still ? 0 : still ? 1000 : tickOf(p.mood); // parado de propósito: só redesenha no refresh; Animações reduzidas: confere de vez em quando se foi desligada
  };
  const awake = () => visible && !document.hidden;
  const loop = () => { timer = null; if (dead || !awake()) return; const wait = draw(); if (wait) timer = setTimeout(loop, wait); };
  const wake = () => { if (!dead && timer === null && awake()) { last = performance.now(); loop(); } };
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; wake(); }, { rootMargin: '60px' }) : null;
  io?.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  loop();
  return {
    refresh() { if (dead) return; clearTimeout(timer); loop(); },
    stop() { dead = true; clearTimeout(timer); io?.disconnect(); document.removeEventListener('visibilitychange', wake); },
  };
}
/** Tamanho do desenho (em pixels do desenho) para uma variante. */
export const smithSize = (mini) => (mini ? { w: MINI.w, h: MINI.h } : SIZE);
