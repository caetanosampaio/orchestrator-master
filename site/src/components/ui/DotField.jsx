import React, { useEffect, useRef } from 'react';
import { useAnimPaused, useReducedMotion } from './motion.jsx';

/**
 * Fundo da página inteira: uma grade de pontos num canvas fixo, do tamanho da tela (a página rola por cima).
 * Os pontos cintilam devagar; perto do mouse se afastam e acendem em branco; um clique solta uma onda.
 * Pausado ou com movimento reduzido: um quadro parado, sem reagir.
 */
const GAP = 28, RADIUS = 150, PUSH = 14, DOT = 1.1;
const BASE = [200, 205, 215], LIT = [247, 248, 248];

export default function DotField() {
  const ref = useRef(null), paused = useAnimPaused(), reduced = useReducedMotion(), still = paused || reduced;
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    let w = 0, h = 0, raf = 0, last = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, on: 0, to: 0 };
    let waves = [];

    const draw = (now) => {
      ctx.clearRect(0, 0, w, h);
      const t = still ? 0 : now / 1000;
      for (let y = GAP / 2; y < h + GAP; y += GAP) {
        for (let x = GAP / 2; x < w + GAP; x += GAP) {
          let dx = 0, dy = 0, lit = 0;
          const d = Math.hypot(x - mouse.x, y - mouse.y);
          if (mouse.on > 0.01 && d < RADIUS && d > 0) {
            const k = (1 - d / RADIUS) ** 2 * mouse.on;
            dx = ((x - mouse.x) / d) * k * PUSH; dy = ((y - mouse.y) / d) * k * PUSH; lit = Math.min(1, k * 2.2);
          }
          for (const wave of waves) {
            const age = (now - wave.at) / 1000, off = Math.abs(Math.hypot(x - wave.x, y - wave.y) - age * 520);
            if (off < 40) lit = Math.max(lit, (1 - off / 40) * (1 - age / 1.2));
          }
          const glimmer = 0.18 + 0.09 * Math.sin(x * 0.012 + y * 0.017 + t * 0.9);
          const c = BASE.map((v, i) => Math.round(v + (LIT[i] - v) * lit));
          ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(glimmer + lit * 0.7).toFixed(3)})`;
          const size = (DOT + lit * 0.9) * 2;
          ctx.fillRect(x + dx - size / 2, y + dy - size / 2, size, size);
        }
      }
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const busy = Math.abs(mouse.to - mouse.on) > 0.01 || mouse.on > 0.01 || waves.length > 0;
      if (!busy && now - last < 66) return; // só cintilando: 15 quadros por segundo bastam
      last = now;
      mouse.x += (mouse.tx - mouse.x) * 0.18; mouse.y += (mouse.ty - mouse.y) * 0.18; mouse.on += (mouse.to - mouse.on) * 0.1;
      waves = waves.filter((wave) => now - wave.at < 1200);
      draw(now);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };
    const move = (e) => {
      if (e.pointerType !== 'mouse') return;
      if (mouse.on < 0.02) { mouse.x = e.clientX; mouse.y = e.clientY; }
      mouse.tx = e.clientX; mouse.ty = e.clientY; mouse.to = 1;
    };
    const leave = () => { mouse.to = 0; };
    const down = (e) => { if (e.pointerType === 'mouse') waves.push({ x: e.clientX, y: e.clientY, at: performance.now() }); };

    resize();
    window.addEventListener('resize', resize);
    if (!still) {
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerdown', down, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
      raf = requestAnimationFrame(frame); // com a aba escondida o navegador já segura os quadros
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [still]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
