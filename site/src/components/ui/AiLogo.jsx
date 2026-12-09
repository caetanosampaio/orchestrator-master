import React, { useId } from 'react';
import { AIS } from '../../data.js';

// Logos das IAs: as formas oficiais que o app já usa (client/src/components/ProviderLogo.jsx), copiadas como dados de path (sem importar o componente do app,
// que depende de store e CSS dele). O Claude usa a mesma imagem da estrela do app (public/assets/claude-star.webp). Quem não tem forma oficial leva o selo com a inicial.
const CLAUDE_STAR = '/assets/claude-star.webp', STAR_FILL = 1.45; // a estrela ocupa ~69% da imagem: ampliada para preencher o tamanho pedido
const CODEX_LOBES = [[11.04, 5.27, 3.27], [6.81, 7.58, 3.27], [17.19, 6.42, 3.27], [18.73, 11.42, 3.27], [17.19, 17.58, 3.46], [12.96, 18.54, 3.85], [7.19, 17.58, 3.46], [5.46, 12.38, 3.65], [12, 12.19, 6.5]];
const PATHS = {
  cursor: ['M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23'],
  opencode: ['M22 24H2V0h20zM17 4.8H7v14.4h10z'],
  copilot: ['M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z'],
  kimi: ['M21.765.351C22.998.351 24 1.353 24 2.586S22.998 4.82 21.765 4.82h-1.974c-.15 0-.26-.12-.26-.26V2.586A2.237 2.237 0 0 1 21.765.35M9.41 13.388l8.447-8.377c.16-.16.07-.471-.14-.471h-4.55s-.1.02-.14.06l-9.099 9.029c-.14.14-.35.02-.35-.21V4.81c0-.15-.1-.27-.221-.27H.22c-.12 0-.22.12-.22.27v18.57c0 .15.1.27.22.27h3.137c.12 0 .22-.12.22-.27v-3.79c0-.08.03-.16.08-.21l2.826-2.796c.07-.07.16-.08.241-.03l7.546 5.551a8.9 8.9 0 0 0 4.018 1.493c.12.01.23-.11.23-.27V19.76c0-.14-.08-.25-.19-.26a5.8 5.8 0 0 1-2.355-.942l-6.533-4.73c-.14-.09-.15-.32-.03-.441'],
  grok: ['M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815', true],
  antigravity: ['M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1 5.17 1 6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714 4.857 0 4.522 6.197 9.714 9.715z', true],
};
const GEMINI_PATH = 'M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81';

/** Logo real de uma IA do catálogo. Os monocromáticos herdam a cor do texto (currentColor). Decorativo, a menos que receba `title`. */
export default function AiLogo({ id, size = 24, title, className = '' }) {
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const a11y = { role: title ? 'img' : undefined, 'aria-label': title, 'aria-hidden': title ? undefined : true };
  if (id === 'claude') {
    const big = size * STAR_FILL, off = -(big - size) / 2;
    return <span className={`relative inline-block shrink-0 ${className}`} style={{ width: size, height: size }} {...a11y}><img src={CLAUDE_STAR} alt="" draggable="false" style={{ position: 'absolute', left: off, top: off, width: big, height: big, maxWidth: 'none', pointerEvents: 'none' }} /></span>;
  }
  const svg = { className: `shrink-0 ${className}`, width: size, height: size, viewBox: '0 0 24 24', focusable: 'false', ...a11y };
  if (id === 'codex') {
    return (
      <svg {...svg}>
        <defs><linearGradient id={`cx${uid}`} x1="0" y1="2" x2="0" y2="22" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#a995ff" /><stop offset=".25" stopColor="#bda0ff" /><stop offset=".45" stopColor="#7b8bff" /><stop offset=".75" stopColor="#4a4bff" /><stop offset="1" stopColor="#3a33ff" /></linearGradient></defs>
        <g fill={`url(#cx${uid})`}>{CODEX_LOBES.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}</g>
        <g fill="none" stroke="#f4f0ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7.58 9.12l1.55 3.07-1.75 2.89" /><path d="M12.58 14.88h4.02" /></g>
      </svg>
    );
  }
  if (id === 'gemini') {
    return (
      <svg {...svg}>
        <defs><linearGradient id={`gm${uid}`} x1="2" y1="20" x2="22" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#1c7dff" /><stop offset=".52" stopColor="#7a8cf2" /><stop offset="1" stopColor="#c4a4f4" /></linearGradient></defs>
        <path d={GEMINI_PATH} fill={`url(#gm${uid})`} />
      </svg>
    );
  }
  if (id === 'kiro') return <svg {...svg}><path d="M18.8 0H5.2A5.2 5.2 0 000 5.2v13.6A5.2 5.2 0 005.2 24h13.6a5.2 5.2 0 005.2-5.2V5.2A5.2 5.2 0 0018.8 0z" fill="#9046FF" /><path d="M7.97 16.376c-1.644 3.642 1.86 4.556 4.443 2.424.76 2.39 3.608.607 4.631-1.247 2.251-4.084 1.342-8.249 1.108-9.108-1.6-5.859-9.6-5.869-10.976.03-.323 1.033-.328 2.206-.507 3.423-.09.617-.16 1.009-.393 1.655-.139.373-.323.7-.62 1.257-.458.865-.264 2.53 2.101 1.665l.224-.1h-.01l-.001.001z" fill="#fff" /><path d="M12.722 10.985c-.656 0-.755-.785-.755-1.252 0-.423.074-.756.218-.97a.61.61 0 01.537-.283c.229 0 .428.095.567.289.159.218.243.55.243.964 0 .785-.303 1.252-.805 1.252h-.005zm2.703 0c-.656 0-.755-.785-.755-1.252 0-.423.074-.756.219-.97a.61.61 0 01.536-.283c.229 0 .428.095.567.289.159.218.243.55.243.964 0 .785-.303 1.252-.805 1.252h-.005z" fill="#000" /></svg>;
  if (Object.hasOwn(PATHS, id)) return <svg {...svg}><path d={PATHS[id][0]} fill="currentColor" fillRule={PATHS[id][1] ? 'evenodd' : undefined} /></svg>;
  const a = AIS.find((x) => x.id === id), letter = String(a?.short ?? id ?? '?').trim().charAt(0).toUpperCase() || '?';
  return <span className={`inline-grid shrink-0 place-items-center rounded-md font-semibold text-white ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: a?.color ?? '#7a7f8a' }} {...a11y}>{letter}</span>;
}
