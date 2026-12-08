import React, { useEffect, useRef, useState } from 'react';
import { renderFrame, banner } from '../ascii-render.js';

const reducedNow = () => { try { return document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const STILL_T = 2.6; // quadro de repouso (movimento reduzido): a espada de lado, faíscas no ar

/** Verdadeiro se não há restrição de tema ou se o tema ativo (html[data-theme]) é o pedido; acompanha a troca de tema ao vivo. */
function useThemeIs(only) {
  const read = () => !only || document.documentElement.dataset.theme === only;
  const [on, setOn] = useState(read);
  useEffect(() => {
    if (!only) return undefined;
    setOn(read());
    const mo = new MutationObserver(() => setOn(read())); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, [only]);
  return on;
}

/**
 * Fundo em tela cheia: a forja renderizada em glifos (ascii-render.js). Mede a fonte e o espaço, escolhe colunas e linhas, e redesenha a ~12 quadros/s.
 * Para com a aba oculta e com "Animações reduzidas". Decorativo: fora da árvore de acessibilidade.
 * `cx`/`cy`: centro da cena (fração da tela); `h`: altura do mundo visível (menor = objeto maior); `broken`: espada quebrada.
 */
export function AsciiBackdrop({ className = '', cx = 0.3, cy = 0.5, h = 3.8, broken = false, fps = 12, scene = 'forge', themeOnly = '', smoke = 0.35 }) {
  const box = useRef(null), pre = useRef(null), on = useThemeIs(themeOnly);
  useEffect(() => {
    if (!on) return undefined;
    const el = box.current, p = pre.current; if (!el || !p) return undefined;
    let raf = 0, timer = 0, dead = false, cols = 0, rows = 0, aspect = 1.9;
    const measure = () => {
      const w = el.clientWidth, hgt = el.clientHeight; if (!w || !hgt) return;
      const fs = Math.max(10, Math.min(16, Math.round(w / 150)));
      p.style.fontSize = `${fs}px`; p.style.lineHeight = `${Math.round(fs * 1.15)}px`;
      const probe = document.createElement('span'); probe.textContent = 'M'.repeat(20); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'; p.appendChild(probe);
      const cw = probe.getBoundingClientRect().width / 20 || fs * 0.6; p.removeChild(probe);
      const lh = fs * 1.15; cols = Math.max(20, Math.floor(w / cw)); rows = Math.max(10, Math.floor(hgt / lh)); aspect = lh / cw;
    };
    const draw = (t) => { if (cols) p.textContent = renderFrame(cols, rows, { t, aspect, cx, cy, h, broken, scene, smoke }); };
    const t0 = performance.now();
    const loop = () => { if (dead) return; if (!document.hidden) draw((performance.now() - t0) / 1000); timer = setTimeout(() => { raf = requestAnimationFrame(loop); }, 1000 / fps); };
    const start = () => { clearTimeout(timer); cancelAnimationFrame(raf); measure(); if (reducedNow()) draw(STILL_T); else loop(); };
    start();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(start) : null; ro?.observe(el);
    return () => { dead = true; clearTimeout(timer); cancelAnimationFrame(raf); ro?.disconnect(); };
  }, [cx, cy, h, broken, fps, scene, on, smoke]);
  if (!on) return null;
  return <div ref={box} className={`ascii-bg ${className}`.trim()} aria-hidden="true"><pre ref={pre} className="ascii-bg-pre" /></div>;
}

/** O título "FORGE" em letras de bloco. */
export function AsciiBanner({ text = 'FORGE', className = '' }) {
  return <pre className={`ascii ${className}`.trim()} role="img" aria-label={text}>{banner(text)}</pre>;
}

const SPIN = ['|', '/', '-', String.fromCharCode(92)]; // | / - e a barra invertida
/** Espera animada em ASCII. */
export function AsciiSpinner({ className = '' }) {
  const [n, setN] = useState(0);
  useEffect(() => { if (reducedNow()) return undefined; const t = setInterval(() => { if (!document.hidden) setN((x) => x + 1); }, 140); return () => clearInterval(t); }, []);
  return <span className={`ascii-spin ${className}`.trim()} aria-hidden="true">{SPIN[n % 4]}</span>;
}

export default AsciiBackdrop;
