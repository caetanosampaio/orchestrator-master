import React from 'react';

/**
 * Ícones em pixel art, 12x12, desenhados em texto (uma letra por cor). Viram um SVG de retângulos, nítido em qualquer tamanho. Decorativos.
 * o contorno · y ouro · Y ouro claro · r vermelho · b azul · B azul claro · g verde · p roxo · w branco · m madeira · s pedra · k sombra
 */
const PAL = { o: '#140d26', y: '#ffbf3d', Y: '#fff0ae', r: '#e0487f', R: '#ff8f7a', b: '#3a6fd6', B: '#8fd3ff', g: '#4fa452', G: '#b4e070', p: '#7a55e0', P: '#c3a8ff', w: '#fff6e0', m: '#85503a', M: '#c98a4e', s: '#878ca4', S: '#c8ccd8', k: '#454668', c: '#2aa5c9', f: '#ff7a3d' };
const ART = {
  key: ['............', '.oooo.......', 'oYyyyo......', 'oyooyo......', 'oyooyooooooo', 'oyyyyyyyyyyo', 'oyooyooyoyoo', 'oyyyyo.oyoyo', '.oooo..oooo.', '............', '............', '............'],
  lanes: ['.oo..oo..oo.', 'ofRooyYoocBo', 'offooyyooCco', '.oo..oo..oo.', '.om..om..om.', '.om..om..om.', '.om..om..om.', '.omo.om.omo.', '..omoommo...', '...ommmo....', '....omo.....', '....ooo.....'],
  seal: ['...oooooo...', '..orRRRrro..', '.orRrrrrrro.', '.oRrrwwrrro.', '.orrwrrwrro.', '.orrrwwrrro.', '.orrrrrrrko.', '..orrrrrro..', '..ooroorpo..', '.orro.orro..', '.oro...oro..', '.oo.....oo..'],
  shield: ['.oooooooooo.', 'oBbbbbyyyyYo', 'oBbbbbyyyyyo', 'obbwbbyyoyyo', 'obwwwbyoooyo', 'obbwbbyyoyyo', 'oyyyyybbbbbo', 'oyyoyybbwbbo', '.oyoyybwwbo.', '..oyyybbbo..', '...oyybbo...', '....oooo....'],
  scroll: ['.ooooooooo..', 'oMwwwwwwwMo.', 'oMwwwwwwwMo.', '.owoooowwo..', '.owwwwwwwo..', '.owooowwwo..', '.owwwwwwwo..', '.owoooowwo..', '.owwwwrrwo..', 'oMwwwwrrwMo.', 'oMwwwwwwwMo.', '.ooooooooo..'],
  castle: ['oo.oo..oo.oo', 'oSosoooosoSo', 'oSssssssssso', '.osSssssSso.', '.ossoossoso.', '.ossoossoso.', '.ossssssSso.', '.osSsoosSso.', '.ossommosso.', '.ossommosso.', 'osssommossso', 'oooooooooooo'],
  cloudoff: ['............', '....oooo....', '...oBBBwo.r.', '..oBBBwwor..', '.ooBBBwworo.', 'oBBBBBworwwo', 'oBBBBBorwwwo', 'oBBBBorwwwBo', '.oooorooooo.', '....or......', '...or.......', '............'],
  check: ['............', '..........oo', '.........oGo', '........oGgo', '.......oGgo.', 'oo....oGgo..', 'oGo..oGgo...', 'ogGooGgo....', '.ogGGgo.....', '..oggo......', '...oo.......', '............'],
  hourglass: ['.oooooooooo.', '.oMMMMMMMMo.', '..owwwwwwo..', '..owyyyywo..', '...owyywo...', '....oyyo....', '....owyo....', '...owywwo...', '..owwyywwo..', '..owyyyywo..', '.oMMMMMMMMo.', '.oooooooooo.'],
  anvil: ['............', '............', '.oooooooooo.', 'oSSSSSSSSSSo', 'ossssssssso.', '.ooosssoooo.', '....ossso...', '....osko....', '...oosskoo..', '..osssskkko.', '..oooooooo..', '............'],
  flag: ['.oo.........', '.omoooo.....', '.omrRRRooo..', '.omrrrRRRRo.', '.omrrrrrrro.', '.omrrrrrrro.', '.omoorrrrro.', '.om..oooooo.', '.om.........', '.om.........', '.om.........', '.oo.........'],
  bell: ['.....oo.....', '....oyYo....', '...oyyYYo...', '..oyyyyYYo..', '..oyyyyyYo..', '..oyyyyyyo..', '..oyyyyyyo..', '.oyyyyyyyyo.', 'oyyyyyyyyyyo', 'oooooffooooo', '....offo....', '.....oo.....'],
  sunrise: ['.....y......', '.y...y...y..', '..y.....y...', '....ooo.....', '...oYYYo....', 'yy.oYYYo.yy.', '..oYYYYYo...', 'oooyyyyyoooo', 'bBbyYYYybBbb', 'bbbbyYybbbbb', '.bBbbybbBb..', '............'],
  sun: ['.....yy.....', '.y...yy...y.', '..y......y..', '....oooo....', '...oYYYYo...', 'yy.oYYyyo.yy', 'yy.oYyyyo.yy', '...oyyyyo...', '....oooo....', '..y......y..', '.y...yy...y.', '.....yy.....'],
  dusk: ['............', '............', '....oooo....', '..ooffffoo..', '..offyyffo..', '.offyyyyffo.', '.ofyyYYyyfo.', 'oooooooooooo', 'pPprrffrrpPp', 'ppprfffrrppp', '.pPprffrpPp.', '............'],
  fire: ['.....oo.....', '....offo....', '...offffo...', '..offffo....', '..offyffo.o.', '.offyyffoofo', '.ofyyYyfffo.', 'offyYYYyyfo.', 'ofyYYYYYyfo.', 'ofyYwwYYyfo.', '.ofyYwYyfo..', '..oooooooo..'],
  gem: ['............', '..oooooooo..', '.oPPwPppppo.', 'oPPwPPppppko', 'oooooooooooo', 'oPPPpppppkko', '.oPPpppppko.', '..oPPpppko..', '...oPppko...', '....oPko....', '.....oo.....', '............'],
  moon: ['....oooo....', '..oowwwo....', '.owwwwo.....', '.owwwo....w.', 'owwwo.......', 'owwwo.......', 'owwwo....w..', 'owwwwo......', '.owwwwo..oo.', '.owwwwwoowo.', '..oowwwwoo..', '....oooo....'],
  lantern: ['.....oo.....', '....o..o....', '..oooooooo..', '..omMMMMmo..', '...offffo...', '..offyyffo..', '..ofyYYyfo..', '..ofyYYyfo..', '..offyyffo..', '...offffo...', '..omMMMMmo..', '..oooooooo..'],
  star: ['.....oo.....', '.....oo.....', '....oYYo....', '....oYYo....', 'oooooYYooooo', '.oyYYYYYYyo.', '..oyYYYYyo..', '...oyYYyo...', '..oyYyyYyo..', '..oyyooyyo..', '.oyoo..ooyo.', '.oo......oo.'],
  book: ['............', '.ooooooooo..', 'orRrrrrrrro.', 'orRyyyyyrro.', 'orRrrrrrrro.', 'orRryyyrrro.', 'orRrrrrrrro.', 'orRrrrrrrro.', 'orooooooooo.', 'orwwwwwwwwo.', '.oooooooooo.', '............'],
};
export const PIXEL_ICONS = Object.keys(ART);
export default function PixelIcon({ name, size = 36, className = '' }) {
  const rows = ART[name]; if (!rows) return null;
  const cells = [];
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = PAL[r[x]]; if (!c) continue; let w = 1; while (r[x + w] === r[x]) w++; cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={w} height="1" fill={c} />); x += w - 1; } });
  return <svg viewBox="0 0 12 12" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>{cells}</svg>;
}
