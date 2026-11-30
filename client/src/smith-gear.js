// O guarda-roupa do ferreiro: o que cada nível veste (roupa, joias, chapéu, capa, martelo, bigorna) e onde cada peça vai em cada quadro. PURO.
// As roupas trocam a cor dos materiais do desenho; as peças (coroa, ombreiras, braceletes, colar...) são pixels postos sobre a figura, presos a pontos de apoio por quadro.
// Também ficam aqui as poses EM PÉ (desenhadas à mão; o GIF só tem o golpe). Quem desenha é pixel-smith.js.
import { W, H } from './smith-frames.js';

// ---------- poses em pé ----------
const X0 = 14, Y0 = 21;
const STAND = [
  '.........ccc', '........cabzcc', '........bb.addd', '...........addd', '...........aaddd', '...........aaddd', '.......oo.aaadaa',
  '......feonaaaabff.nn', '.....feeeooabbaaannki', '.....feegoobnnbbaannji', '.....feegnonnonnbanoji', '....feegnonnoooonanoji',
  '....feg.nnnoooooonoojji', '....feg..nnoooooooookji', '...feg....nooooonoookji', '...feg....noooonqqonqji', '...ddd.....rqqqqsqrrqji',
  '...dHd.....qqqqstsqqqii', '....H......qqqqqstsqqii', '....H......qqqqqstsqqdd', '....H......wqqqstqqq.d', '....H......wrrrqsqrv', '....H......wwwwrrrvx',
  '....H......wvvv.wvvx', '.EBCCCBE...wvv..wvvx', '.EDCCCDE...wvv..wvvx', '.EDCCCDE...wvA..wvvx', '.EBCCCBE..yyyA..zyyy', '.EBBBBBE..yyyy..zyyyy',
];
const idx = (x, y) => y * W + x;
function stand() { const g = Array(W * H).fill('.'); STAND.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') g[idx(X0 + i, Y0 + j)] = c; })); return g; }
/** Comemorando: o braço livre erguido, com o punho fechado. */
function cheer() {
  const g = stand();
  for (let y = 30; y <= 41; y++) for (let x = 34; x <= 37; x++) if ('jikd'.includes(g[idx(x, y)])) g[idx(x, y)] = '.';
  [[34, 28, 'j'], [35, 28, 'i'], [34, 27, 'j'], [35, 27, 'i'], [35, 26, 'j'], [36, 26, 'i'], [35, 25, 'j'], [36, 25, 'i'], [35, 24, 'j'], [36, 24, 'i'], [36, 23, 'j'], [37, 23, 'i'], [36, 22, 'd'], [37, 22, 'd'], [36, 21, 'd'], [37, 21, 'd']].forEach(([x, y, c]) => { g[idx(x, y)] = c; });
  return g;
}
/** Cochilando em pé: a cabeça tombada para a frente. */
function nap() {
  const g = stand(), head = [];
  for (let y = 21; y <= 27; y++) for (let x = 22; x <= 30; x++) { const c = g[idx(x, y)]; if (c !== '.') { head.push([x, y, c]); g[idx(x, y)] = '.'; } }
  for (const [x, y, c] of head) g[idx(x + 1, y + 1)] = c;
  return g;
}
export const POSES = Object.freeze([stand(), cheer(), nap()]);
/** Índices das poses, depois dos 19 quadros do golpe. */
export const STAND_F = 19, CHEER_F = 20, NAP_F = 21;

// ---------- pontos de apoio por quadro ----------
// head = raiz do cabelo na testa; back/front = ombros; wrists = pixels do punho (martelo e mão livre); chest = o medalhão
const FREE = [[38, 38], [38, 37], [37, 38]]; // a mão que segura a barra, igual em todo o golpe
const LEAN = { back: [36, 29], front: null, chest: [36, 33] };
const ANCHORS = [
  { head: [25, 23], back: [21, 28], front: [33, 29], chest: [27, 33], wrists: [[14, 26], [15, 26], [15, 27], ...FREE] },
  { head: [30, 23], back: [26, 29], front: [35, 30], chest: [32, 33], wrists: [[21, 21], [22, 21], [21, 22], [22, 22], ...FREE] },
  { head: [30, 23], back: [28, 30], front: [35, 30], chest: [32, 33], wrists: [[21, 21], [22, 21], [23, 21], [22, 22], ...FREE] },
  { head: [35, 23], back: [31, 28], front: null, chest: [33, 33], wrists: [[36, 19], [37, 19], [36, 20], [37, 20], ...FREE] },
  { head: [38, 25], back: [35, 29], front: null, chest: [36, 33], wrists: [[45, 28], [45, 29], [44, 28], [44, 29], ...FREE] },
  { ...LEAN, head: [41, 27], wrists: [[48, 33], [49, 33], [48, 34], [47, 33], ...FREE] },
  { ...LEAN, head: [41, 26], back: [36, 28], wrists: [[47, 31], [47, 32], [48, 32], [46, 31], ...FREE] },
  { ...LEAN, head: [41, 26], wrists: [[47, 33], [47, 34], [48, 34], [46, 33], ...FREE] },
  { ...LEAN, head: [41, 26], wrists: [[48, 33], [47, 34], [48, 34], [47, 33], ...FREE] },
  ...Array.from({ length: 5 }, () => ({ ...LEAN, head: [41, 27], wrists: [[48, 33], [49, 33], [48, 34], [47, 33], ...FREE] })),
  { head: [38, 25], back: [34, 28], front: null, chest: [36, 33], wrists: [[43, 33], [43, 34], [42, 33], [44, 34], ...FREE] },
  { head: [30, 23], back: [28, 28], front: [36, 30], chest: [32, 33], wrists: [[35, 25], [36, 25], [35, 24], ...FREE] },
  { head: [31, 23], back: [25, 29], front: [34, 29], chest: [33, 33], wrists: [[23, 20], [23, 21], [22, 21], [24, 21], ...FREE] },
  { head: [25, 23], back: [21, 28], front: [33, 29], chest: [27, 33], wrists: [[14, 27], [15, 28], [14, 28], [15, 27], ...FREE] },
  { head: [25, 23], back: [21, 28], front: [33, 29], chest: [27, 33], wrists: [[14, 29], [14, 30], [15, 29], [15, 30], ...FREE] },
  { head: [25, 23], back: [21, 28], front: [33, 28], chest: [28, 33], wrists: [[17, 35], [18, 35], [19, 35], [17, 36], [18, 36], [19, 36], [35, 38], [36, 38], [35, 39], [36, 39]] },
  { head: [25, 23], back: [21, 28], front: [33, 28], chest: [28, 33], wrists: [[17, 35], [18, 35], [19, 35], [17, 36], [18, 36], [19, 36], [36, 23], [37, 23], [35, 24], [36, 24]] },
  { head: [26, 24], back: [21, 28], front: [33, 28], chest: [28, 33], wrists: [[17, 35], [18, 35], [19, 35], [17, 36], [18, 36], [19, 36], [35, 38], [36, 38], [35, 39], [36, 39]] },
];

// ---------- o que cada nível veste ----------
/** Materiais: hair, skin não muda; vest, apron, legs, boots e hammer na ordem das letras (do escuro ao claro). As cores ausentes são as do GIF. */
export const GEAR = Object.freeze([
  { // 1 Aprendiz: linho cru remendado, descalço, martelo de madeira e um toco no lugar da bigorna
    hair: ['#4a3524', '#37271b', '#5c4330'], vest: ['#8a8068', '#a0957a', '#b3a88c'], apron: ['#8a8068', '#988d72', '#a0957a', '#ada286', '#7d735c'], legs: ['#5a4630', '#66503a', '#70593f'], boots: ['#a08b72', '#8a7660'], ankle: '#a08b72',
    hammer: ['#4f341d', '#6b4828', '#7d5630', '#8f6538'], anvil: ['#6b4b2d', '#5e4127', '#553a22', '#4c341f', '#44301d', '#3b2a1a', '#352617', '#4a3520'],
  },
  { // 2 Ajudante: camisa vermelha, avental de couro e bandana
    hair: ['#5f412a', '#4a3322', '#73523a'], vest: ['#6b2a22', '#88372c', '#9c4436'], apron: ['#4c3422', '#5e412b', '#6b4b32', '#78563b', '#422d1d'], legs: ['#34402e', '#3f4c37', '#48563f'], boots: ['#4a3322', '#38261a'],
    hammer: ['#34322f', '#403d3a', '#4b4845', '#5c5854'], anvil: ['#5b5852', '#524f4a', '#4a4843', '#42403c', '#3b3936', '#312f2c', '#2b2927', '#3f3d39'],
    hat: { at: [-3, -2], rows: ['..rrrr.', '..rRRRR', 'rr.....', 'r......'], map: { r: '#a8261f', R: '#d8382c' } }, bracer: '#5e412b',
  },
  { // 3 Ferreiro: o do GIF, com braceletes de couro e um brinco de ouro
    bracer: '#6b4526', belt: '#5a3a20', buckle: '#b98a35', earring: '#ffce4f',
  },
  { // 4 Forjador: túnica azul, couro escuro, óculos de forja, ombreira de aço e capa curta
    vest: ['#1f3f70', '#2a5494', '#3567b0'], apron: ['#3a2a20', '#463326', '#513c2d', '#5d4635', '#33251c'], legs: ['#3a3d44', '#464a52', '#50555e'], boots: ['#2c2622', '#221d1a'],
    hammer: ['#4a5566', '#5f6c80', '#74829a', '#a9b7cc'], anvil: ['#6d737d', '#646a74', '#5b616b', '#515761', '#474d56', '#3b4048', '#343940', '#565c66'],
    hat: { at: [-2, -3], rows: ['..cccc.', '.cCCCCc', '.kLLkLL', '.c.....'], map: { c: '#4a3220', C: '#66462d', k: '#201a16', L: '#58e0e8' } },
    pauldron: { rows: ['.SSS.', 'SsssS'], map: { S: '#b4bdca', s: '#7c8796' } }, bracer: '#9aa5b4', belt: '#8c97a6', buckle: '#58e0e8', cape: { colors: ['#14284a', '#1b3763'], to: 39, wide: 4 },
  },
  { // 5 Mestre da bigorna: peitoral de aço, saiote carmim, elmo com penacho, colar de rubi, braceletes de ouro e capa vermelha
    hair: ['#8a3f1c', '#6d3015', '#a04f27'], vest: ['#6c7582', '#97a2b0', '#c3ccd8'], apron: ['#6f1519', '#8c1c20', '#a32327', '#bc2d30', '#5a1115'], legs: ['#3a2a2c', '#473336', '#543d40'], boots: ['#6c7582', '#4c535e'],
    hammer: ['#5c6470', '#7c8694', '#a0abba', '#f0c24a'], anvil: ['#737a85', '#6a717c', '#616873', '#e0ac3c', '#4d545f', '#40464f', '#383e46', '#c79634'],
    hat: { at: [-3, -5], rows: ['..rRR...', '.rRRRr..', 'rRRsSSs.', 'rR.SSSSs', 'r..GGGGG', '...s....'], map: { r: '#96181c', R: '#e0302f', s: '#7c8796', S: '#c3ccd8', G: '#f5c84c' } },
    pauldron: { rows: ['.SSS.', 'SSSSS', 'GGGGG'], map: { S: '#c3ccd8', G: '#f5c84c' } }, bracer: '#f5c84c', belt: '#f5c84c', buckle: '#ff3b3b', necklace: { chain: '#f5c84c', gem: '#ff3b3b' }, ring: '#f5c84c', cape: { colors: ['#6f1015', '#9c1a1e'], to: 44, wide: 6, hem: '#f5c84c' },
  },
  { // 6 Mestre do ouro: manto púrpura, armadura e bigorna de ouro, coroa, rubis e esmeraldas
    hair: ['#c07f2a', '#9a6320', '#d89a3e'], vest: ['#47186e', '#5f2492', '#7630b0'], apron: ['#a87418', '#c48c22', '#dca62e', '#f2c44a', '#8a5f12'], legs: ['#34124f', '#431a64', '#522378'], boots: ['#d8a22c', '#a87418'],
    hammer: ['#a06e14', '#c99526', '#e8b63a', '#fff0a8'], anvil: ['#e6b440', '#d4a234', '#c08f2a', '#ab7d22', '#966c1c', '#7c5816', '#6c4c12', '#c08f2a'],
    hat: { at: [-2, -4], rows: ['.G..G..G', '.GG.G.GG', '.GGRGEGG', '.gggggg.'], map: { G: '#ffd95a', g: '#d8a22c', R: '#ff3b3b', E: '#3ee07a' } },
    pauldron: { rows: ['.GGG.', 'GGRGG', 'gGGGg'], map: { G: '#ffd95a', g: '#c08a20', R: '#ff3b3b' } }, bracer: '#ffd95a', belt: '#ffd95a', buckle: '#3ee07a', necklace: { chain: '#ffd95a', gem: '#3ee07a' }, ring: '#ffd95a', gemHammer: '#ff3b3b', gemAnvil: '#ff3b3b', cape: { colors: ['#3b1060', '#57198a'], to: 47, wide: 8, hem: '#ffd95a', fur: '#f4ead2' },
  },
  { // 7 Lenda da forja: barba branca, armadura de obsidiana com runas, coroa de cristal, martelo de cristal e fogo azul
    hair: ['#d6dde8', '#aab4c4', '#f2f6fc'], vest: ['#12161f', '#1b2130', '#262f44'], apron: ['#141a28', '#1a2234', '#202a40', '#28344e', '#10151f'], legs: ['#141926', '#1b2232', '#22304a'], boots: ['#2c3a58', '#1a2336'],
    hammer: ['#2f8fd8', '#57b8f4', '#8fdcff', '#eafaff'], anvil: ['#2c3448', '#272e40', '#222838', '#54c8ff', '#33405c', '#2b3650', '#253048', '#2f7fb8'],
    hat: { at: [-3, -6], rows: ['....W....', '.W..C..W.', '.C.WCW.C.', '.CSCSCSC.', '.SSCSCSS.', '..sssss..'], map: { W: '#ffffff', C: '#6fd6ff', S: '#e4ecf6', s: '#a4b2c8' } },
    pauldron: { rows: ['..C..', '.SCS.', 'SSCSS', 'ss.ss'], map: { C: '#6fd6ff', S: '#d4deec', s: '#8494ac' } }, bracer: '#6fd6ff', belt: '#d4deec', buckle: '#6fd6ff', necklace: { chain: '#d4deec', gem: '#6fd6ff' }, ring: '#6fd6ff', rune: '#6fd6ff', gemHammer: '#ffffff', gemAnvil: '#eafaff', cape: { colors: ['#0f2a5c', '#17408a'], to: 48, wide: 9, hem: '#6fd6ff', fur: '#ffffff' },
  },
]);
const KEYS = { hair: ['a', 'b', 'c'], vest: ['p', 'n', 'o'], apron: ['r', 'q', 's', 't', 'u'], legs: ['w', 'v', 'x'], boots: ['y', 'z'], hammer: ['B', 'C', 'D', 'E'] };
const TORSO = 'nopqrstu', BODY = 'nopqrstuwvxyzA', SKIN = 'defgijklm', APRON = 'qrstu';

/** As cores dos materiais para um nível, sobre a paleta base (já clareada). `conv` converte "#rrggbb" em [r, g, b]. */
export function dress(base, level, conv) {
  const g = GEAR[level], p = { ...base };
  for (const [part, keys] of Object.entries(KEYS)) if (g[part]) keys.forEach((k, i) => { p[k] = conv(g[part][i]); });
  if (g.ankle) p.A = conv(g.ankle);
  return p;
}

/**
 * A figura vestida de um quadro: lista de W x H posições, cada uma null (vazia) ou [r, g, b]. `fig` = os materiais do quadro, `colors` = dress(...).
 */
export function outfit(fig, frame, level, colors, conv) {
  const g = GEAR[level], A = ANCHORS[frame], out = Array(W * H).fill(null);
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) out[idx(x, y)] = typeof c === 'string' ? conv(c) : c; };
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? fig[idx(x, y)] : '.');
  const stamp = (x, y, { rows, map }) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (map[c]) set(x + i, y + j, map[c]); }));
  // capa: acompanha o contorno das costas e abre para baixo (por trás da figura)
  if (g.cape) {
    const top = A.back[1] + 1; let lastLeft = A.back[0], lastRight = A.back[0];
    for (let y = top; y <= g.cape.to; y++) {
      let left = null, right = null; for (let x = 0; x < W; x++) if (BODY.includes(at(x, y)) && at(x, y) !== '.') { left ??= x; right = x; }
      left ??= lastLeft; right ??= lastRight; lastLeft = left; lastRight = right;
      const k = (y - top) / Math.max(1, g.cape.to - top), w = 1 + Math.round(k * g.cape.wide);
      for (let i = 1; i <= w + 1; i++) set(left + 2 - i, y, g.cape.hem && (y === g.cape.to || i === w + 1) && k > 0.25 ? g.cape.hem : g.cape.colors[i % 3 === 0 ? 0 : 1]);
      for (let x = left + 2; x < right; x++) if (k > 0.5) set(x, y, g.cape.colors[0]); // o vão entre as pernas
    }
  }
  // o corpo
  for (let i = 0; i < fig.length; i++) if (fig[i] !== '.') out[i] = colors[fig[i]];
  // cinto (onde o colete encontra o avental) com fivela, e o debrum da barra do avental
  if (g.belt) {
    const belt = [];
    for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) if (APRON.includes(at(x, y)) && 'nop'.includes(at(x, y - 1)) && at(x, y - 1) !== '.') belt.push([x, y]);
    for (const [x, y] of belt) set(x, y, g.belt);
    if (belt.length) { const [bx, by] = belt.sort((p, q) => p[0] - q[0])[Math.floor(belt.length * 0.55)]; set(bx, by, g.buckle); set(bx + 1, by, g.buckle); if (level >= 4) { set(bx, by + 1, g.buckle); set(bx + 1, by + 1, g.buckle); } }
  }
  if (level >= 4) for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) if (APRON.includes(at(x, y)) && 'wvx'.includes(at(x, y + 1)) && at(x, y + 1) !== '.') set(x, y, level === 6 ? g.rune : g.belt);
  // runas na armadura da lenda
  if (g.rune) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (TORSO.includes(at(x, y)) && at(x, y) !== '.' && (x * 3 + y * 5) % 17 === 0) set(x, y, g.rune);
  // colar com medalhão
  if (g.necklace) { const [cx, cy] = A.chest; for (const [dx, dy] of [[-3, -3], [-2, -2], [-1, -1], [3, -2], [2, -1]]) if ('nop'.includes(at(cx + dx, cy + dy)) && at(cx + dx, cy + dy) !== '.') set(cx + dx, cy + dy, g.necklace.chain); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(cx + dx, cy + dy, g.necklace.gem); set(cx - 1, cy, g.necklace.chain); set(cx + 2, cy, g.necklace.chain); }
  // braceletes
  if (g.bracer) for (const [x, y] of A.wrists) if (SKIN.includes(at(x, y)) && at(x, y) !== '.') set(x, y, g.bracer);
  // gola de pele da capa e ombreiras
  if (g.cape?.fur) for (let i = -1; i < 4; i++) { set(A.back[0] + i, A.back[1] - 1, g.cape.fur); if (i < 2) set(A.back[0] + i - 1, A.back[1], g.cape.fur); }
  if (g.pauldron) for (const p of [A.back, A.front]) if (p) stamp(p[0] - 2, p[1] - Math.floor(g.pauldron.rows.length / 2), g.pauldron);
  // anel na ponta da barba e brinco
  if (g.ring) { let tip = null; for (let y = A.head[1] + 5; y < A.head[1] + 13; y++) for (let x = A.head[0] - 1; x < A.head[0] + 9; x++) if ('ab'.includes(at(x, y)) && at(x, y) !== '.') tip = [x, y]; if (tip) { set(tip[0], tip[1], g.ring); set(tip[0] - 1, tip[1], g.ring); } }
  if (g.earring) set(A.head[0], A.head[1] + 3, g.earring);
  // chapéu, elmo ou coroa
  if (g.hat) stamp(A.head[0] + g.hat.at[0], A.head[1] + g.hat.at[1], g.hat);
  // a pedra no meio do martelo
  if (g.gemHammer) { let sx = 0, sy = 0, n = 0; fig.forEach((c, i) => { if ('BCD'.includes(c)) { sx += i % W; sy += Math.floor(i / W); n++; } }); if (n) { const hx = Math.floor(sx / n), hy = Math.floor(sy / n); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(hx + dx, hy + dy, g.gemHammer); } }
  return out;
}
