import { useEffect, useRef } from 'react';

/** Posição de `el` relativa a `root` somando offsetLeft/Top (ignora transforms). null = oculto ou fora de `root`. */
export function relRect(el, root) {
  if (!el || !root) return null;
  let x = 0, y = 0, n = el;
  while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  if (n !== root || !el.offsetWidth) return null;
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** Observa o tamanho de um elemento e chama `cb` (um por quadro). */
export function useResize(ref, cb) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    let raf = 0;
    const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => cbRef.current()); };
    const ro = new ResizeObserver(run);
    ro.observe(el);
    document.fonts?.ready?.then(run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ref]);
}
