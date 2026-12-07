// Artes ASCII das telas de entrada (login, preparação das IAs): forja medieval, só caracteres ASCII, para a fonte monoespaçada.
// Tudo é gerado por código sobre uma grade de caracteres (sprites sobrepostos), então o alinhamento nunca desmonta. Nada aqui vem do usuário nem do servidor.
// `scene(frame)` devolve as linhas do quadro; os quadros alternam martelo erguido/batendo, chamas e faíscas. `still` usa um quadro fixo (movimento reduzido).

// A barra invertida é digitada como § dentro das artes (uma barra no fim da linha fecharia o texto); a etiqueta R a devolve.
const R = (strings) => strings.raw[0].split('§').join(String.fromCharCode(92));

// letras de bloco 5x6 (só as do título; o resto cai em espaço)
const GLYPHS = {
  F: ['######', '#     ', '##### ', '#     ', '#     '],
  O: [' #### ', '#    #', '#    #', '#    #', ' #### '],
  R: ['##### ', '#    #', '##### ', '#   # ', '#    #'],
  G: [' #### ', '#     ', '#  ###', '#    #', ' #### '],
  E: ['######', '#     ', '##### ', '#     ', '######'],
};
/** Título em letras de bloco: banner('FORGE') -> 5 linhas. */
export function banner(text) {
  const rows = ['', '', '', '', ''];
  for (const ch of String(text).toUpperCase()) { const g = GLYPHS[ch] ?? ['      ', '      ', '      ', '      ', '      ']; g.forEach((l, i) => { rows[i] += `${l}  `; }); }
  return rows.map((r) => r.replace(/\s+$/, ''));
}

const ANVIL = [
  R`   ________________________`,
  R` _/________________________/`,
  R`(____________        ______/`,
  R`             §______/`,
  R`              |    |`,
  R`            __|____|__`,
  R`           /__________§`,
  R`          /____________§`,
];
const HAMMER_UP = [
  R`    ||`,
  R`    ||`,
  R`    ||`,
  R` .------.`,
  R` |######|`,
  R` '------'`,
];
const HAMMER_DOWN = HAMMER_UP;
const TORCH_A = [
  R`  ) (   `,
  R` ( ) )  `,
  R`  §|/   `,
  R`  ,|,   `,
  R`  |#|   `,
  R`  |#|   `,
  R`  |#|   `,
  R` _|#|_  `,
];
const TORCH_B = [
  R`   ( )  `,
  R`  ) ( ( `,
  R`  §|/   `,
  R`  ,|,   `,
  R`  |#|   `,
  R`  |#|   `,
  R`  |#|   `,
  R` _|#|_  `,
];
const SWORDS = [
  R` /§      /§ `,
  R` § §    / / `,
  R`  § §  / /  `,
  R`   § §/ /   `,
  R`   / /§ §   `,
  R`  /_/  §_§  `,
];
const SHIELD = [
  R` .-""""""-. `,
  R` |  .--.  | `,
  R` | /_||_§ | `,
  R` |   ||   | `,
  R`  §  ||  /  `,
  R`   § || /   `,
  R`    '--'    `,
];
const FLOOR = '=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#=#';

const W = 62, H = 24;
function grid() { return Array.from({ length: H }, () => Array(W).fill(' ')); }
function put(g, sprite, x, y) {
  sprite.forEach((line, dy) => { [...line].forEach((ch, dx) => { const X = x + dx, Y = y + dy; if (ch !== ' ' && X >= 0 && X < W && Y >= 0 && Y < H) g[Y][X] = ch; }); });
}
const SPARKS = ['*', '.', "'", '`', '+', ','];

/** Quadro `n` da cena da forja (62x24). Pura e determinística: o mesmo `n` dá o mesmo quadro. */
export function scene(n = 0) {
  const g = grid(), f = ((n % 4) + 4) % 4, hit = f === 2 || f === 3;
  put(g, SWORDS, 25, 0);
  put(g, SHIELD, 6, 2); put(g, SHIELD, 44, 2);
  put(g, f % 2 ? TORCH_B : TORCH_A, 1, 11); put(g, f % 2 ? TORCH_A : TORCH_B, 53, 11);
  put(g, ANVIL, 16, 14);
  put(g, HAMMER_UP, 27, hit ? 8 : 6); // erguido (quadros 0 e 1) e batendo no rosto da bigorna (2 e 3)
  if (hit) { // faíscas saltando da pancada, em posições que mudam a cada quadro
    const o = f === 2 ? [[-8, -1, 0], [-9, -3, 1], [7, 0, 2], [9, -2, 3], [-6, -5, 4], [6, -4, 5]] : [[-9, 0, 1], [-7, -3, 0], [8, -1, 3], [10, -4, 2], [-5, -6, 5], [5, -5, 4]];
    for (const [dx, dy, k] of o) put(g, [SPARKS[k]], 32 + dx, 14 + dy);
  }
  put(g, [FLOOR], 0, 22); put(g, [FLOOR.slice(1)], 0, 23);
  return g.map((r) => r.join('').replace(/\s+$/, ''));
}

/** Espada quebrada (tela de falha da página do navegador). */
export const BROKEN_SWORD = [
  R`        /§`,
  R`       /  §`,
  R`      /    §`,
  R`      |    |`,
  R`      | /§ |`,
  R`      |/  §|`,
  R`        /§`,
  R``,
  R`     .  '  .`,
  R`      § | /`,
  R`    ====+====`,
  R`        |`,
  R`        |`,
  R`       (_)`,
];

/** Espada erguida (conta conectada). */
export const RAISED_SWORD = [
  R`         /§`,
  R`        /  §`,
  R`        |  |`,
  R`        |  |`,
  R`        |  |`,
  R`        |  |`,
  R`        |  |`,
  R`        |  |`,
  R`   _____|  |_____`,
  R`  '-----.  .-----'`,
  R`        |  |`,
  R`        |  |`,
  R`        '--'`,
  R`        (__)`,
];

/** Moldura ASCII: boxed(['a','b'], 20, 'TÍTULO') -> linhas com +--[ TÍTULO ]--+ . */
export function boxed(lines, width = 24, title = '') {
  const t = title ? `[ ${title} ]` : '', top = `+--${t}${'-'.repeat(Math.max(0, width - 3 - t.length))}+`;
  return [top, ...lines.map((l) => `| ${String(l).padEnd(width - 3)}|`), `+${'-'.repeat(width - 1)}+`];
}

export const SCENE_FRAMES = 4;
