// Fundo da tela de login: a forja à noite. Um brilho quente baixo (a boca da fornalha, logo abaixo da tela) e brasas/faíscas subindo, num canvas 2D leve.
// As cores vêm dos tokens do tema (custom properties lidas do próprio canvas: --lg-ember, --lg-ember-hot, --lg-glow, --lg-bg), então cada tema tem a sua forja.
// A vinheta é CSS (login.css). Animações reduzidas (html[data-motion="reduced"] ou prefers-reduced-motion) = um quadro estático; aba oculta = laço parado.
// As funções puras (cor, PRNG, partícula) não tocam no DOM e podem ser testadas no Node.

/** PRNG determinístico (mulberry32): o quadro estático sai sempre igual. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** '#rgb', '#rrggbb' ou 'rgb(a)(r, g, b[, a])' / 'rgb(r g b / a)' → [r, g, b]; inválido = null. */
export function parseColor(c) {
  const s = String(c ?? '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((h) => parseInt(h + h, 16));
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  if (m) return [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))));
  return null;
}

/** Luminância relativa (WCAG) de [r, g, b]: decide se o tema é claro (brilho por cima em vez de somar luz). */
export function luminance([r, g, b]) {
  const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/** Quantas brasas para a área (em px CSS): proporcional, com piso e teto para não pesar em telas grandes. */
export const emberCount = (w, h) => Math.max(28, Math.min(120, Math.round((w * h) / 11000)));

/** Uma brasa nova. `seeded` = espalhada pela altura (quadro inicial/estático); senão nasce logo abaixo da borda de baixo. */
export function spawnEmber(rand, w, h, seeded = false) {
  const spark = rand() < 0.12; // faíscas: mais rápidas, finas e curtas
  const life = spark ? 1.2 + rand() * 1.4 : 4 + rand() * 6;
  const x = w * (0.5 + (rand() - 0.5) * (rand() < 0.7 ? 0.7 : 1.1)); // concentradas sobre o brilho, algumas nas laterais
  return {
    x, y: seeded ? h * (0.25 + rand() * 0.8) : h + 6 + rand() * 20,
    vy: -(spark ? 70 + rand() * 90 : 14 + rand() * 34), vx: (rand() - 0.5) * (spark ? 40 : 10),
    r: spark ? 0.7 + rand() * 0.6 : 0.8 + rand() * 1.6, life, age: seeded ? rand() * life * 0.8 : 0,
    sway: rand() * Math.PI * 2, swayAmp: spark ? 0 : 6 + rand() * 14, spark, heat: rand(),
  };
}

/** Avança uma brasa `dt` segundos; false = acabou (sumiu ou saiu por cima). */
export function stepEmber(e, dt) {
  e.age += dt;
  e.sway += dt * 1.3;
  e.x += (e.vx + Math.cos(e.sway) * e.swayAmp * 0.6) * dt;
  e.y += e.vy * dt;
  e.vy *= 1 - 0.05 * dt; // o ar freia um pouco
  return e.age < e.life && e.y > -20;
}

const reducedMotion = () => {
  try { return document.documentElement.dataset.motion === 'reduced' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

const FALLBACK = { bg: [28, 28, 28], ember: [240, 140, 58], hot: [227, 179, 65], glow: [240, 140, 58] };

/**
 * Liga o fundo animado a um <canvas>. Devolve a função de limpeza (cancela o requestAnimationFrame e solta os ouvintes).
 * O canvas acompanha o tamanho do elemento e o devicePixelRatio; o laço roda a ~30 quadros/s e para com a aba oculta.
 */
export function mountEmbers(canvas) {
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return () => {};
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0, t = 0, alive = true;
  let colors = FALLBACK, light = false, embers = [];
  const rand = rng(Date.now() & 0xffff);

  // Cores do tema: o valor computado do token, normalizado pelo próprio canvas (aceita qualquer sintaxe de cor CSS).
  const readColor = (name, fb) => {
    const raw = getComputedStyle(canvas).getPropertyValue(name).trim();
    if (!raw) return fb;
    ctx.fillStyle = '#000'; ctx.fillStyle = raw;
    return parseColor(ctx.fillStyle) ?? fb;
  };
  const readColors = () => {
    colors = { bg: readColor('--lg-bg', FALLBACK.bg), ember: readColor('--lg-ember', FALLBACK.ember), hot: readColor('--lg-ember-hot', FALLBACK.hot), glow: readColor('--lg-glow', FALLBACK.glow) };
    light = luminance(colors.bg) > 0.4;
  };

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(1, Math.round(r.width)), nh = Math.max(1, Math.round(r.height)), nd = Math.min(2, window.devicePixelRatio || 1); // teto 2x: mais que isso só custa
    if (nw === w && nh === h && nd === dpr) return;
    w = nw; h = nh; dpr = nd;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = emberCount(w, h);
    embers = embers.filter((e) => e.x <= w + 20).slice(0, n);
    while (embers.length < n) embers.push(spawnEmber(rand, w, h, true));
    if (still()) drawStatic();
  };

  const drawGlow = (pulse) => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(colors.bg, 1); ctx.fillRect(0, 0, w, h);
    // a boca da fornalha: um brilho largo e baixo, centrado abaixo da borda de baixo; "respira" de leve
    const rx = Math.max(w, 520) * 0.75, cy = h + rx * 0.18;
    ctx.save(); ctx.translate(w / 2, cy); ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const a = (light ? 0.2 : 0.34) * pulse;
    g.addColorStop(0, rgba(colors.glow, a)); g.addColorStop(0.45, rgba(colors.glow, a * 0.42)); g.addColorStop(1, rgba(colors.glow, 0));
    ctx.fillStyle = g; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  };

  const drawEmbers = () => {
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter'; // escuro: a luz soma; claro: somar sumiria no papel
    for (const e of embers) {
      const k = e.age / e.life; // 0 nasce, 1 apaga
      const fade = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9; // acende rápido, apaga devagar
      const col = mix(colors.hot, colors.ember, Math.min(1, k * 1.3 + e.heat * 0.3)); // esfria subindo
      const a = Math.max(0, fade) * (light ? 0.75 : 0.9);
      if (e.spark) {
        ctx.strokeStyle = rgba(col, a); ctx.lineWidth = e.r; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 0.04, e.y - e.vy * 0.05); ctx.stroke();
      } else {
        ctx.fillStyle = rgba(col, a * 0.16); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 3.2, 0, Math.PI * 2); ctx.fill(); // halo
        ctx.fillStyle = rgba(col, a); ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill(); // miolo
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  // quadro fixo das animações reduzidas: sempre o mesmo (PRNG com semente fixa)
  const drawStatic = () => {
    const r2 = rng(7), n = emberCount(w, h);
    const frozen = Array.from({ length: n }, () => spawnEmber(r2, w, h, true));
    const keep = embers; embers = frozen; drawGlow(1); drawEmbers(); embers = keep;
  };

  const still = () => reducedMotion();
  const frame = (now) => {
    raf = 0;
    if (!alive || document.hidden) return;
    if (still()) { drawStatic(); return; } // para o laço; o observador religa se a preferência mudar
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    if (last && now - last < 31) { raf = requestAnimationFrame(frame); return; } // ~30 quadros/s bastam para brasas
    last = now; t += dt;
    for (let i = 0; i < embers.length; i++) if (!stepEmber(embers[i], dt)) embers[i] = spawnEmber(rand, w, h, false);
    drawGlow(0.9 + 0.07 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 4.3));
    drawEmbers();
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!alive) return; if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; if (still()) { drawStatic(); return; } raf = requestAnimationFrame(frame); };

  const onVisible = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else start(); };
  const onThemeOrMotion = () => { readColors(); start(); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  const mo = typeof MutationObserver === 'function' ? new MutationObserver(onThemeOrMotion) : null; // tema/movimento trocados (as preferências do servidor chegam depois do 1º quadro)
  const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  readColors(); resize();
  ro?.observe(canvas); window.addEventListener('resize', resize); // resize da janela cobre a troca de monitor (devicePixelRatio)
  mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-motion'] });
  mq?.addEventListener?.('change', onThemeOrMotion);
  document.addEventListener('visibilitychange', onVisible);
  start();

  return () => {
    alive = false;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    ro?.disconnect(); mo?.disconnect();
    window.removeEventListener('resize', resize);
    mq?.removeEventListener?.('change', onThemeOrMotion);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
