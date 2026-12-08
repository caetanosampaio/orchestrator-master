// Logo do FORGE: a bigorna-mascote. Silhueta chapada e arredondada, dois olhos ovais vazados e faíscas saltando. Fonte ÚNICA da marca:
// a interface (barra lateral, setup), o ícone do app (Windows, Mac, Linux) e o ícone da barra de menus/área de notificação saem daqui.
// Uma cor só (os olhos são furos, então funciona com currentColor em qualquer fundo). Sem dependências: string SVG pura.

export const VIEWBOX = '0 0 100 100';

const eye = (cx, cy, rx, ry) => `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
// Corpo: chifre à esquerda, mesa reta, cintura, base larga.
const BODY = 'M17 40 C17 37.8 18.6 36.5 21 36.5 H73 C83.5 36.5 91 40.5 91 46 C91 50.5 85 52.6 75.5 53.6 C67.5 54.4 63 57.5 63 62.5 V65.5'
  + ' C63 68.6 65.6 70.4 70 71.4 C75.2 72.6 77.5 75.6 77.5 79.6 V82.5 C77.5 83.6 76.6 84.5 75.5 84.5 H28.5 C27.4 84.5 26.5 83.6 26.5 82.5 V79.6'
  + ' C26.5 75.6 28.8 72.6 34 71.4 C38.4 70.4 41 68.6 41 65.5 V62.5 C41 57.8 36 54.6 28.6 52.4 C21.4 50.2 17 46 17 40 Z';
const EYES = eye(46.5, 45, 3.6, 5.2) + eye(58.5, 45, 3.6, 5.2);
// Faíscas (preenchidas): duas bolinhas e uma estrela de 4 pontas.
const SPARKS = [
  eye(33, 26.5, 3.3, 3.3),
  eye(42.5, 17.5, 2.3, 2.3),
  'M25 9.5 L26.6 13.4 L30.5 15 L26.6 16.6 L25 20.5 L23.4 16.6 L19.5 15 L23.4 13.4 Z',
];

/** Trechos das faíscas, para a interface animar (cada um sobe e some em sequência). Nome antigo mantido por compatibilidade. */
export const STEAM_PATHS = SPARKS;

/**
 * SVG da logo. `variant`: 'full', 'mark' (ícones e interface) ou 'glyph' (barra de menus/notificação): a mesma bigorna, com respiros diferentes.
 * `ink` = cor; `paper` = fundo (null = transparente); `rounded` = raio do fundo em %. `stroke` é aceito por compatibilidade (o desenho é preenchido).
 * `steam` = { dy, opacity }: desloca e esmaece as faíscas (quadros da animação do ícone da bandeja).
 */
export function logoSvg({ variant = 'full', ink = '#141414', paper = null, rounded = 0, size = null, stroke = null, steamClass = '', steam = null } = {}) { // eslint-disable-line no-unused-vars
  const box = variant === 'glyph' ? '15 8 78 78' : variant === 'mark' ? '12 6 84 82' : '6 2 92 92';
  const [bx, by, bw, bh] = box.split(' ').map(Number);
  const side = Math.max(bw, bh), vb = `${bx - (side - bw) / 2} ${by - (side - bh) / 2} ${side} ${side}`;
  const [vx, vy] = vb.split(' ').map(Number);
  const cls = steamClass ? ` class="${steamClass}"` : '';
  const sparks = SPARKS.map((d) => `<path d="${d}"${cls}/>`).join('');
  const sparkGroup = steam ? `<g transform="translate(0 ${-(steam.dy ?? 0)})" opacity="${steam.opacity ?? 1}">${sparks}</g>` : sparks;
  const bg = paper ? `<rect x="${vx}" y="${vy}" width="${side}" height="${side}" rx="${(side * rounded) / 100}" fill="${paper}"/>` : '';
  const dim = size ? ` width="${size}" height="${size}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${dim}>${bg}<g fill="${ink}" stroke="none"><path fill-rule="evenodd" d="${BODY} ${EYES}"/>${sparkGroup}</g></svg>`;
}

/**
 * Ícone do app: a bigorna em nanquim sobre papel, num quadrado arredondado. No Mac segue a grade da Apple (conteúdo em 824 de 1024 px, cantos ~22%);
 * no Windows/Linux ocupa a caixa inteira. Devolve a string SVG no tamanho pedido.
 */
export function appIconSvg({ size = 1024, platform = 'mac', ink = '#161514', paper = '#efebe2' } = {}) {
  const inset = platform === 'mac' ? 100 / 1024 : 0.02;
  const inner = 1 - inset * 2, r = platform === 'mac' ? 22.5 : 18;
  const mark = logoSvg({ variant: 'mark', ink }).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  const vb = /viewBox="([^"]+)"/.exec(logoSvg({ variant: 'mark' }))[1].split(' ').map(Number);
  const s = size * inner, o = size * inset, k = s / vb[2];
  const pad = size <= 32 ? 0.04 : 0.1; // respiro do desenho dentro do quadrado
  const ks = k * (1 - pad * 2), os = o + s * pad;
  const rx = (s * r) / 100, clip = `fx-clip-${size}-${platform}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + `<defs><clipPath id="${clip}"><rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${rx}"/></clipPath></defs>`
    + `<rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${rx}" fill="${paper}"/>`
    + `<g clip-path="url(#${clip})"><g transform="translate(${os - vb[0] * ks} ${os - vb[1] * ks}) scale(${ks})">${mark}</g></g></svg>`;
}
