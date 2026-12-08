// Temas do FORGE. As cores da interface ficam em themes.css (um bloco de tokens por tema, escolhido por html[data-theme]); aqui ficam a lista, a aplicação e as cores do
// terminal, que o xterm só aceita em JS. PURO (sem React): o hook usePrefs e as Configurações usam esta lista. Os ids são os mesmos do servidor (server/ui-settings.js).
const DARK = { black: '#2a2a2a', brightBlack: '#6e6e6e', red: '#e06c6c', brightRed: '#f08080', green: '#7cc48a', brightGreen: '#98d4a3', yellow: '#d9b45a', brightYellow: '#e8c878', blue: '#7aa2e0', brightBlue: '#9ab9ea', magenta: '#c08bd8', brightMagenta: '#d2a6e4', cyan: '#6fc1c8', brightCyan: '#8fd2d8', white: '#d6d6d6', brightWhite: '#f4f4f4' };
const LIGHT = { black: '#2b2822', brightBlack: '#6f6a60', red: '#b42d2d', brightRed: '#c43434', green: '#1b7340', brightGreen: '#1c8248', yellow: '#8a5a00', brightYellow: '#9c6a08', blue: '#2458b8', brightBlue: '#3569cc', magenta: '#8437a8', brightMagenta: '#9a4bbf', cyan: '#0f6f80', brightCyan: '#137a8d', white: '#57534a', brightWhite: '#2b2822' };
const term = (base, background, foreground, cursor, selectionBackground, over = {}) => Object.freeze({ ...base, background, foreground, cursor, cursorAccent: background, selectionBackground, ...over });

export const DEFAULT_THEME = 'marfim'; // o claro é o padrão desde o redesign; quem já escolheu outro tema (salvo em db.settings.ui.theme) continua com ele
export const THEMES = Object.freeze([
  { id: 'marfim', name: 'Marfim', hint: 'Claro e limpo, o padrão', light: true, term: term(LIGHT, '#fcfcfa', '#2f2d28', '#1a1916', 'rgba(194, 80, 27, .2)') },
  { id: 'bigorna', name: 'Bigorna', hint: 'Carvão e osso, o escuro clássico', light: false, term: term(DARK, '#141416', '#d9d6ce', '#f3f1ea', 'rgba(255, 255, 255, .16)') },
  { id: 'obsidiana', name: 'Obsidiana', hint: 'Preto total', light: false, term: term(DARK, '#000000', '#e0e0e0', '#f4f4f4', 'rgba(255, 255, 255, .2)') },
  { id: 'crepusculo', name: 'Crepúsculo', hint: 'O anoitecer, em índigo e ouro', light: false, term: term(DARK, '#141029', '#ddd5ee', '#ffb454', 'rgba(150, 130, 230, .36)', { black: '#2b2553', brightBlack: '#8d82b0' }) },
  { id: 'brasa', name: 'Brasa', hint: 'Carvão quente com laranja', light: false, term: term(DARK, '#1c1411', '#ead8cb', '#ff8a52', 'rgba(255, 140, 90, .26)', { black: '#35241d', brightBlack: '#98806f' }) },
  { id: 'musgo', name: 'Musgo', hint: 'Verde de floresta, calmo', light: false, term: term(DARK, '#121a15', '#d5e1d4', '#a9cf6a', 'rgba(160, 210, 130, .24)', { black: '#26372c', brightBlack: '#7f9584' }) },
  { id: 'pergaminho', name: 'Pergaminho', hint: 'Claro, em tom de papel antigo', light: true, term: term(LIGHT, '#f7efdf', '#46321d', '#2c1c0b', 'rgba(143, 63, 29, .22)', { red: '#972020', brightRed: '#a82828', blue: '#1f4c9c', brightBlue: '#2a5bb0', magenta: '#732d94', brightMagenta: '#8139a3', green: '#1c6638', brightGreen: '#1f7040', yellow: '#7a4d00', brightYellow: '#855500', cyan: '#0d6170', brightCyan: '#106a7a', brightBlack: '#6b5235' }) },
  { id: 'ascii', name: 'ASCII', hint: 'Carvão e osso, com arte em glifos e jeito de terminal', light: false, term: term(DARK, '#0e0e10', '#d8d4c8', '#efece3', 'rgba(239, 236, 227, .2)') },
]);
const BY_ID = new Map(THEMES.map((t) => [t.id, t]));

/** Id desconhecido (preferência antiga, banco editado à mão) volta ao padrão. */
export const themeId = (id) => (BY_ID.has(id) ? id : DEFAULT_THEME);
export const themeOf = (id) => BY_ID.get(themeId(id));
/** Opções do xterm para o tema. Nos claros, os programas do terminal (que escrevem pensando em fundo escuro) têm a cor ajustada até ficar legível (4,5:1). */
export const termOptions = (id) => { const t = themeOf(id); return { theme: t.term, minimumContrastRatio: t.light ? 4.5 : 1 }; };
/** Aplica o tema à página: só o atributo em <html>; o resto é CSS. */
export function applyTheme(id, root = document.documentElement) { const t = themeId(id); if (root.dataset.theme !== t) root.dataset.theme = t; return t; }
