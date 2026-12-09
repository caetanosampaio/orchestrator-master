'use strict';
// Tela de abertura do FORGE: uma janela onde as 10 IAs (peças de metal) caem na bigorna, o martelo bate e nasce a logo, enquanto o servidor sobe.
// Mesmo tamanho e moldura da janela principal (a abertura ocupa o lugar do app). Aparece assim que a página carrega e fica pelo menos minMs (a animação precisa completar),
// mesmo que o servidor já esteja pronto; se o servidor demorar mais, fica até ele subir. Nunca bloqueia a abertura: qualquer falha aqui é ignorada.
const path = require('node:path');

/**
 * @param {object} o
 * @param {Function} o.BrowserWindow  classe do Electron (injetada para teste)
 * @param {string} [o.file]           página da animação
 * @param {object} [o.box]            tamanho da janela principal (width, height, minWidth, minHeight)
 * @param {string} [o.title]          título da janela (o mesmo da principal)
 * @param {number} [o.delayMs]        espera antes de mostrar (0 = assim que a página carrega)
 * @param {number} [o.minMs]          tempo mínimo na tela depois de mostrada
 */
function createSplash({ BrowserWindow, file = path.join(__dirname, 'splash.html'), box = { width: 1440, height: 900, minWidth: 900, minHeight: 600 }, title = 'FORGE', delayMs = 0, minMs = 6000, now = Date.now, schedule = setTimeout, cancel = clearTimeout, log = () => {} }) {
  let win = null, done = false, loaded = false, wantShow = false, shownAt = -1, tShow = null; // shownAt -1 = ainda não apareceu
  const alive = () => !!win && !win.isDestroyed();
  try {
    win = new BrowserWindow({ ...box, show: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, autoHideMenuBar: true, center: true, backgroundColor: '#fcfcfa', title,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false, spellcheck: false } });
    win.setMenu?.(null);
    win.on('page-title-updated', (e) => e.preventDefault()); // o título é o do app, não o da página
    win.webContents.on('will-navigate', (e) => e.preventDefault()); // a página é local e fixa: nada navega nem abre janela
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.once('ready-to-show', () => { loaded = true; if (wantShow) reveal(); });
    Promise.resolve(win.loadFile(file)).catch((e) => { log(`--- tela de abertura não carregou: ${e?.message || e}`); destroy(); });
  } catch (e) { log(`--- tela de abertura indisponível: ${e?.message || e}`); win = null; }

  function reveal() { if (!done && alive() && shownAt < 0) { win.show(); shownAt = now(); } }
  function destroy() { if (done) return; done = true; cancel(tShow); if (alive()) win.destroy(); win = null; }
  if (win) tShow = schedule(() => { wantShow = true; if (loaded) reveal(); }, delayMs);

  /** O servidor ficou pronto: chama `cb` (que mostra a janela principal) e só então fecha a abertura, sem deixar a tela vazia. */
  function finish(cb) {
    if (done || shownAt < 0) { destroy(); cb(); return; } // nunca chegou a aparecer: some sem rastro
    const go = () => { try { cb(); } finally { destroy(); } }, wait = minMs - (now() - shownAt);
    if (wait <= 0) go(); else schedule(go, wait); // já passou o mínimo: sem espera extra
  }
  return { finish, destroy, get visible() { return shownAt >= 0 && !done; } };
}

module.exports = { createSplash };
