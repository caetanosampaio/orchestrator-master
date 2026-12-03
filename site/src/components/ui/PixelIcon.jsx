import React from 'react';

/**
 * Ícones de traço das seções (24x24, na cor creme). Decorativos. O nome do arquivo e os nomes dos ícones vêm da versão
 * anterior do site e são mantidos para não mexer em quem importa.
 */
const ART = {
  key: 'M14.5 9.5a4.5 4.5 0 1 1-1.3-3.2 4.5 4.5 0 0 1 1.3 3.2ZM13.2 12.7 20 19.5M17 16.5l-2 2',
  lanes: 'M6 4v16M12 4v16M18 4v16M6 8h.01M12 15h.01M18 10h.01',
  seal: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM9.5 9l1.7 1.7L14.7 7.3M8.5 14l-1.5 7 5-2.5 5 2.5-1.5-7',
  shield: 'M12 3 5 6v5.5c0 4.4 3 7.7 7 9.5 4-1.8 7-5.1 7-9.5V6l-7-3ZM9 12l2.2 2.2L15.5 10',
  scroll: 'M7 3h8l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM15 3v4h4M9 12h6M9 16h6',
  castle: 'M12 3 4 7l8 4 8-4-8-4ZM4 12l8 4 8-4M4 17l8 4 8-4',
  cloudoff: 'M3 3l18 18M8 7.5A5.5 5.5 0 0 1 17.5 10a4 4 0 0 1 2.6 7M16 19H7a4 4 0 0 1-.8-7.9',
  check: 'M5 12.5 10 17.5 19.5 7',
  hourglass: 'M7 3h10M7 21h10M8 3v3.5L12 12l4-5.5V3M8 21v-3.5L12 12l4 5.5V21',
  anvil: 'M4 7h13v2a5 5 0 0 1-4 4v3l2 4H8l2-4v-3c-3-.5-6-2.5-6-6ZM17 7h3',
  flag: 'M6 21V4M6 5h11l-2.5 4L17 13H6',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16ZM10 21h4',
  sunrise: 'M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.5 12 4l2.5 2.5M5 12l1.5 1M19 12l-1.5 1',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19',
  dusk: 'M4 17h16M7 17a5 5 0 0 1 10 0M7 21h10M12 4v5',
  fire: 'M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-2.5 1.5-4 2.5-5 0 2 1 3 2 3 1.5-2 .5-6 1.5-9Z',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  lantern: 'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3ZM9.5 19h5M10.5 22h3',
  star: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z',
  gem: 'M7 4h10l4 6-9 11-9-11 4-6ZM3 10h18M9 10l3 11 3-11-3-6-3 6Z',
  book: 'M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2V5ZM5 20a2 2 0 0 0 2 1h12v-3',
};
export const PIXEL_ICONS = Object.keys(ART);
export default function PixelIcon({ name, size = 36, className = '' }) {
  const d = ART[name]; if (!d) return null;
  const s = Math.max(14, Math.round(size * 0.8));
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={`shrink-0 text-ember-300 ${className}`}>
      <path d={d} />
    </svg>
  );
}
