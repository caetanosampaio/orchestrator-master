// O ferreiro do app dentro das cenas: pinta o quadro de pixel-smith.js (o MESMO desenho) num canvas pequeno, na mesma grade de pixels da paisagem.
import { paint, SIZE, MINI } from '@forge/pixel-smith.js';

export { SIZE, MINI };
/** Cria um pincel: chame com { stage, mood, t, burst } e receba o canvas do quadro. `mini` = só ele, sem a bigorna. */
export function smithSprite(mini = false) {
  const c = document.createElement('canvas'), crop = mini ? MINI : undefined; let g = null;
  return (props) => {
    const im = paint({ quiet: true, ...props, crop });
    if (!g) { c.width = im.w; c.height = im.h; g = c.getContext('2d'); }
    g.putImageData(new ImageData(im.data, im.w, im.h), 0, 0);
    return c;
  };
}
