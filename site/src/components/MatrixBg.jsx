import React, { useEffect, useRef } from 'react';
import { useStill } from './ui/motion.jsx';

/*
 * Fundo da página: matriz de LEDs apagados (pontinhos a cada 8 px, alfa muito baixo), pixels coloridos esparsos que acendem e apagam e, de vez em quando,
 * um cometa pequeno riscando na diagonal (rastro pontilhado que some, ponta clara). Um único <canvas> fixo atrás de tudo, um único requestAnimationFrame,
 * DPR limitado a 2, ~30 quadros/s. Para com a aba oculta, com o botão de pausar e em prefers-reduced-motion (aí desenha só a matriz e alguns pixels fixos).
 * Decorativo (aria-hidden). Sutil: o conteúdo manda.
 */
const GAP = 8;
const COLORS = ['#ff6fae', '#4fe08a', '#b18cff', '#f5d04a', '#4fd8f0', '#5b8cff'];
const rnd = (a, b) => a + Math.random() * (b - a);

export default function MatrixBg() {
  const ref = useRef(null), still = useStill();
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext('2d');
    let w = 0, h = 0, dpr = 1, cols = 0, rows = 0, grid = null, raf = 0, last = 0, t = 0, nextComet = rnd(2, 5);
    let lights = [], comets = [];
    const makeGrid = () => { // a matriz apagada é pintada uma vez num canvas fora da tela e copiada a cada quadro
      grid = document.createElement('canvas'); grid.width = cv.width; grid.height = cv.height;
      const g = grid.getContext('2d'); g.fillStyle = 'rgba(255,255,255,0.11)';
      const s = Math.max(1, Math.round(dpr));
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) g.fillRect(Math.round((x * GAP + 4) * dpr), Math.round((y * GAP + 4) * dpr), s, s);
    };
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1); w = window.innerWidth; h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cols = Math.ceil(w / GAP); rows = Math.ceil(h / GAP); makeGrid();
      const n = Math.round((cols * rows) / 900); // ~1 pixel aceso a cada 900 células
      lights = Array.from({ length: n }, () => newLight(true));
      draw();
    };
    function newLight(spread) { return { x: (Math.random() * cols) | 0, y: (Math.random() * rows) | 0, c: COLORS[(Math.random() * COLORS.length) | 0], t0: spread ? -rnd(0, 6) : 0, life: rnd(1.6, 4.2), wait: rnd(0, 3) }; }
    const dot = (x, y, color, a, size = 1) => {
      ctx.globalAlpha = a; ctx.fillStyle = color;
      const s = Math.max(1, Math.round(size * dpr)), px = Math.round((x * GAP + 4) * dpr) - ((s - Math.round(dpr)) >> 1), py = Math.round((y * GAP + 4) * dpr) - ((s - Math.round(dpr)) >> 1);
      ctx.fillRect(px, py, s, s);
    };
    function draw() {
      ctx.globalAlpha = 1; ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(grid, 0, 0);
      for (const L of lights) {
        const k = (t - L.t0 - L.wait) / L.life;
        if (k < 0) continue;
        if (k >= 1) { Object.assign(L, newLight(false), { t0: t }); continue; }
        const a = Math.sin(Math.PI * k); // acende e apaga
        dot(L.x, L.y, L.c, 0.85 * a, 1.6);
      }
      for (const C of comets) {
        const head = (t - C.t0) * C.v; // em células
        for (let i = 0; i < C.len; i++) {
          const d = head - i;
          if (d < 0 || d > C.dist) continue;
          const a = i === 0 ? 0.95 : 0.55 * (1 - i / C.len);
          dot(Math.round(C.x + C.dx * d), Math.round(C.y + C.dy * d), i === 0 ? '#ffffff' : C.c, a, i === 0 ? 1.8 : 1.2);
        }
      }
      ctx.globalAlpha = 1;
    }
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30 quadros/s bastam para pontinhos
      const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
      if (t > nextComet) { // um cometa raro: nasce perto do topo ou da esquerda e desce na diagonal
        const fromTop = Math.random() < 0.6;
        comets.push({ x: fromTop ? rnd(0, cols) | 0 : 0, y: fromTop ? 0 : rnd(0, rows * 0.6) | 0, dx: 1, dy: Math.random() < 0.5 ? 1 : 0.5, v: rnd(26, 40), len: 14, dist: rnd(40, 90), c: COLORS[(Math.random() * COLORS.length) | 0], t0: t });
        nextComet = t + rnd(3.5, 8);
      }
      comets = comets.filter((C) => (t - C.t0) * C.v - C.len < C.dist);
      draw();
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden && !still) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    resize();
    if (still) { t = 2; lights.forEach((L) => { L.t0 = 0; L.wait = 0; L.life = 4; }); draw(); } // estático: alguns pixels acesos, sem movimento
    else vis();
    let rt = 0; const onResize = () => { clearTimeout(rt); rt = setTimeout(resize, 120); };
    window.addEventListener('resize', onResize); document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); clearTimeout(rt); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', vis); };
  }, [still]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
