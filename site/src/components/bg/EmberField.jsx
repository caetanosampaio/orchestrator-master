import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Brasas subindo da forja (canvas). Partículas com brilho aditivo, que oscilam e esfriam (laranja -> vermelho escuro) enquanto sobem.
 * `density` = partículas por 10.000 px². Pausa fora da tela e com a aba oculta; com movimento reduzido, desenha um quadro parado.
 * Reage ao mouse: as brasas perto do cursor são empurradas de leve.
 */
export default function EmberField({ density = 0.55, className = '', intensity = 1 }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current; if (!canvas) return undefined;
    const ctx = canvas.getContext('2d'); if (!ctx) return undefined;
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, parts = [];
    const mouse = { x: -9999, y: -9999 };

    const spawn = (anyY = false) => ({
      x: Math.random() * w,
      y: anyY ? Math.random() * h : h + Math.random() * 40,
      r: 0.6 + Math.random() * 1.9,
      vy: 0.25 + Math.random() * 0.9,
      vx: (Math.random() - 0.5) * 0.25,
      life: 0, max: 0.55 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      wob: 0.4 + Math.random() * 1.2,
    });
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(((w * h) / 10000) * density);
      parts = Array.from({ length: n }, () => spawn(true));
    };
    const color = (t) => { // t: 0 (quente) -> 1 (frio)
      const r = 255, g = Math.round(210 - 150 * t), b = Math.round(120 - 100 * t);
      return `${r},${Math.max(40, g)},${Math.max(20, b)}`;
    };
    const draw = (dt) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        if (dt) {
          p.phase += 0.02 * p.wob;
          const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < 14000) { const f = (1 - d2 / 14000) * 0.9; p.x += (dx / Math.sqrt(d2 + 1)) * f; p.y += (dy / Math.sqrt(d2 + 1)) * f * 0.5; }
          p.x += p.vx + Math.sin(p.phase) * 0.35;
          p.y -= p.vy * dt;
          p.life = 1 - p.y / h;
          if (p.y < -10 || p.life > p.max + 0.4) Object.assign(p, spawn());
        }
        const t = Math.min(1, Math.max(0, p.life / p.max));
        const a = Math.max(0, (1 - t) * 0.9 * intensity) * (0.6 + 0.4 * Math.sin(p.phase * 3) ** 2);
        if (a <= 0.01) continue;
        const c = color(t), rr = p.r * 5;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
        g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(0.25, `rgba(${c},${a * 0.45})`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,240,210,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    let last = 0;
    const loop = (t) => {
      const dt = last ? Math.min(3, (t - last) / 16.67) : 1; last = t;
      draw(dt);
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    resize();
    if (reduced) { draw(0); return undefined; }
    const ro = new ResizeObserver(() => { resize(); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    const onMove = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
    const onLeave = () => { mouse.x = -9999; mouse.y = -9999; };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    start();
    return () => { stop(); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerleave', onLeave); };
  }, [density, intensity, reduced]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
