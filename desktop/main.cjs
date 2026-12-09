// FORGE — casca desktop (Electron). NÃO reimplementa nada: sobe o MESMO servidor (server/index.js) com o Node embutido no pacote, numa porta livre de 127.0.0.1,
// com o banco na pasta de dados do usuário, e mostra a interface numa janela própria. Fechar a janela encerra o servidor (e o que ele iniciou).
//   - o banco fica em %APPDATA%\FORGE\data (ORCH_DATA_DIR; na primeira execução os dados de %APPDATA%\AI Dev Orchestrator\data são COPIADOS para cá, ver migrate-userdata.cjs); nunca em uma pasta de código e nunca no `data\` do repositório;
//   - o Node é o do pacote (resources\node\node.exe, com o npm ao lado: as verificações reais procuram o npm junto do node.exe);
//   - o Claude Code continua sendo exigido no PATH da máquina (o orquestrador o executa, não o inclui).
const { app, BrowserWindow, Menu, dialog, shell, session, clipboard, Tray, nativeImage, ipcMain, desktopCapturer, screen, globalShortcut, systemPreferences, safeStorage } = require('electron');
const { randomBytes } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { buildMacPath, macMenuTemplate } = require('./mac-env.cjs');
const { migrateUserData } = require('./migrate-userdata.cjs');
const { removeLockIfOwned } = require('./lock-cleanup.cjs');
const { loadOrCreateVaultKey } = require('./vault-key.cjs');
const { createLogWriter } = require('./log-rotate.cjs');
const { createRestartPolicy, shouldFailRestart } = require('./restart-policy.cjs');
const { buildMenuTemplate } = require('./menu.cjs');
const { createUpdater, isDistBuild } = require('./updater.cjs');
const { createForgeTray } = require('./tray.cjs');
const { createSampler } = require('./metrics.cjs');
const { captureArea, captureScreen, showCaptureCard, prune } = require('./capture.cjs');
const { createSplash } = require('./splash.cjs');

// Três identidades do mesmo app, cada uma com nome, pasta de dados, logs e trava de instância única próprios:
//   FORGE        pacote instalado, o "normal" (recebe as mudanças quando o usuário manda)
//   FORGE DEV    cópia do mesmo pacote, a versão do dia a dia de quem desenvolve o FORGE: dados do usuário, só muda quando ele manda atualizar.
//                É DEV se o executável se chama "FORGE DEV.exe" ou recebe --forge-dev (um clique no executável nunca abre o DEV com os dados do normal)
//   FORGE TESTE  rodando do código (não empacotado): banco descartável, para experimentar código ainda não enviado
const FORGE_DEV = app.isPackaged && (process.argv.includes('--forge-dev') || /^FORGE DEV/i.test(path.basename(process.execPath)));
const MODE = !app.isPackaged ? 'teste' : FORGE_DEV ? 'dev' : 'normal';
// Tamanho único da janela principal e da tela de abertura: a abertura tem de ocupar exatamente o lugar do app
const WIN_BOX = { width: 1440, height: 900, minWidth: 900, minHeight: 600 };
const APP_NAME = { normal: 'FORGE', dev: 'FORGE DEV', teste: 'FORGE TESTE' }[MODE];
const SMOKE = process.env.ORCH_DESKTOP_SMOKE || null; // só para verificação do pacote: sobe, confere as rotas e sai com um código
app.setName(APP_NAME);
// explícito: a pasta de dados não depende de como o Electron deriva o nome. Na verificação do pacote (SMOKE) tudo vai para a pasta temporária dos dados, nunca a real.
app.setPath('userData', SMOKE && process.env.ORCH_DESKTOP_DATA ? path.dirname(path.resolve(process.env.ORCH_DESKTOP_DATA)) : path.join(app.getPath('appData'), APP_NAME));
const RES = app.isPackaged ? process.resourcesPath : path.join(__dirname, 'stage');
const IS_WIN = process.platform === 'win32';
const APP_DIR = path.join(RES, 'orchestrator'), NODE_EXE = IS_WIN ? path.join(RES, 'node', 'node.exe') : path.join(RES, 'node', 'bin', 'node'); // macOS/Linux: layout oficial do Node (bin/node + lib/node_modules/npm)
// Identidade visual das versões que não são o "normal" (selo em laranja; arte por scripts/make-dev-icon.cjs). O id próprio impede o Windows de agrupar a janela com a do FORGE normal.
const VARIANT = MODE !== 'normal', BADGE = MODE === 'dev' ? 'DEV' : 'TESTE';
const DEV_APP_ID = MODE === 'dev' ? 'local.forge-dev' : 'local.forge-teste';
const ART_DIR = app.isPackaged ? process.resourcesPath : path.join(__dirname, 'build'); // ícones: no pacote ficam em resources, no código em build
const DEV_ICON = path.join(ART_DIR, process.platform === 'win32' ? 'icon-dev.ico' : 'icon-dev.png');
const DEV_LOGO_CSS = `.fx-brand::after, .fx-setup-brand::after { content: '${BADGE}'; padding: 1px 5px; border: 1px solid #ff7a1a; border-radius: 4px; color: #ff7a1a; font-size: 10px; font-weight: 800; letter-spacing: .06em; }`; // injetado pela casca: o cliente é o mesmo em todas
if (VARIANT && process.platform === 'win32') app.setAppUserModelId(DEV_APP_ID);
const DATA_DIR = (SMOKE ? process.env.ORCH_DESKTOP_DATA : null) || path.join(app.getPath('userData'), 'data'); // só a verificação do pacote (SMOKE) redireciona os dados: em uso normal a variável herdada não vale
const LOG_FILE = path.join(app.getPath('userData'), 'logs', 'server.log');

const logWriter = createLogWriter({ file: LOG_FILE }); // rotaciona em 5 MB (server.log.1, .2)
const restartPolicy = createRestartPolicy({ max: 3, windowMs: 120000 }); // no máximo 3 reinícios em 2 min
let child = null, port = 0, win = null, splash = null, quitting = false, tail = [], lastPid = 0;
let updater = null; // só no FORGE instalado por quem baixou o instalador (updater.cjs)
// M2: token de sessão por boot. Vai ao servidor por ORCH_API_TOKEN (que o remove do ambiente dos filhos) e é injetado SÓ nas requisições da janela à própria origem;
// o agente de um pane não o recebe, então não consegue aprovar as próprias tarefas nem escrever na entrada de outro pane com um curl.
const API_TOKEN = randomBytes(32).toString('hex');

const freePort = () => new Promise((resolve, reject) => { const s = net.createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (p) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { headers: { 'x-orch-token': API_TOKEN } }); return { status: r.status, text: await r.text() }; }; // com o token do boot, como a janela: /api/terminals é leitura protegida
/** Chamada da bandeja ao servidor local: mesma origem e o token de sessão do boot (como a janela). Devolve o JSON ou lança. */
const api = async (p, { method = 'GET' } = {}) => {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { origin: `http://127.0.0.1:${port}`, 'x-orch-token': API_TOKEN, ...(method === 'GET' ? {} : { 'content-type': 'application/json' }) }, body: method === 'GET' ? undefined : '{}', signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json();
};
const ART = app.isPackaged ? process.resourcesPath : path.join(__dirname, 'build'); // ícones da bandeja: resources/tray no pacote, build/tray no desenvolvimento
const CAPTURES = path.join(DATA_DIR, 'captures');
let tray = null;

/** Mostra a janela principal e, com `hash`, leva a interface à página (#/cockpit, #/missions, #/settings). */
function showWindow(hash) {
  if (!win) return;
  if (win.isMinimized()) win.restore(); win.show(); win.focus();
  if (hash && /^#\/[a-z]+$/.test(hash)) win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(() => {});
}
/** macOS: sem a permissão "Gravação de Tela" o sistema entrega a captura só com o papel de parede (nenhuma janela aparece). Nos outros sistemas não há essa trava. */
const screenAccess = () => { try { return process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'granted'; } catch { return 'granted'; } };
async function askScreenPermission() {
  const r = await dialog.showMessageBox(win || undefined, { type: 'info', buttons: ['Abrir os Ajustes', 'Agora não'], defaultId: 0, cancelId: 1, message: 'O Forge precisa da permissão "Gravação de Tela"',
    detail: 'Sem ela, o macOS entrega a captura só com o papel de parede. Ative o FORGE em Ajustes do Sistema > Privacidade e Segurança > Gravação de Tela e abra o Forge de novo.' });
  if (r.response === 0) shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
}
/** Captura ('area' | 'screen'): salva em <dados>/captures e abre a miniatura arrastável no canto da tela. */
async function capture(kind) {
  if (screenAccess() === 'denied' || screenAccess() === 'restricted') { await askScreenPermission(); return; } // negada: explica e leva aos Ajustes, em vez de entregar uma imagem vazia
  try {
    const file = kind === 'screen' ? await captureScreen({ dir: CAPTURES, desktopCapturer, screen }) : await captureArea({ dir: CAPTURES, clipboard, shell });
    if (!file) return;
    prune(CAPTURES);
    showCaptureCard({ file, BrowserWindow, ipcMain, nativeImage, clipboard, shell, screen, preload: path.join(__dirname, 'capture-preload.cjs') });
  } catch (e) { log(`--- captura falhou: ${e?.message || e}`); }
}
function setupTray() {
  try {
    tray = createForgeTray({ name: MODE === 'normal' ? 'Forge' : APP_NAME, Tray, Menu, nativeImage, iconsDir: path.join(ART, VARIANT && process.platform !== 'darwin' ? 'tray-dev' : 'tray'), prefsFile: path.join(app.getPath('userData'), 'desktop-prefs.json'), api, showWindow, capture, getWindow: () => win,
      sampler: (onSample) => createSampler({ onSample, memInfo: () => process.getSystemMemoryInfo() }), quit: () => app.quit() });
  } catch (e) { log(`--- bandeja indisponível: ${e?.message || e}`); } // Linux sem área de notificação: o app segue sem ela
  if (MODE !== 'teste') try { globalShortcut.register('CommandOrControl+Shift+2', () => capture('area')); } catch { /* atalho em uso por outro app (o primeiro FORGE aberto fica com ele) */ } // o FORGE TESTE não disputa o atalho global
  if (process.platform === 'darwin' && app.dock) app.dock.setMenu(Menu.buildFromTemplate([{ label: 'Capturar área da tela…', click: () => capture('area') }, { label: 'Capturar tela inteira', click: () => capture('screen') }]));
  if (IS_WIN && win) { // botões na miniatura da janela na barra de tarefas
    const icon = nativeImage.createFromPath(path.join(ART, 'tray', 'tray.png'));
    if (!icon.isEmpty()) win.setThumbarButtons([{ tooltip: 'Capturar área da tela', icon, click: () => capture('area') }]);
  }
}

function log(line) {
  tail.push(line); if (tail.length > 40) tail.shift();
  logWriter.write(line); // sem log em disco: a janela de erro ainda mostra o final
}

function startServer() {
  fs.mkdirSync(DATA_DIR, { recursive: true }); fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  if (!fs.existsSync(NODE_EXE)) throw new Error(`Node embutido não encontrado: ${NODE_EXE}`);
  const env = { ...process.env, PORT: String(port), ORCH_DATA_DIR: DATA_DIR, ORCH_API_TOKEN: API_TOKEN };
  delete env.FORGE_VAULT_KEY; // nunca herdada de fora: só a chave do cofre do sistema (abaixo) vale
  const vaultKey = loadOrCreateVaultKey({ dir: app.getPath('userData'), safeStorage }); // cifra a sessão do login em disco; sem cofre do sistema, null (o servidor grava em claro com 0600)
  if (vaultKey) env.FORGE_VAULT_KEY = vaultKey;
  if (!IS_WIN) env.PATH = buildMacPath({ home: require('node:os').homedir(), pathEnv: env.PATH }); // app aberto pelo Finder não herda o PATH do shell (git do usuário na frente; claude/node do usuário no fim)
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS; // o servidor roda no Node do pacote, nunca como Electron
  { // aberto de um terminal de outro FORGE (o DEV abre o normal, ou o contrário): nada que aponte para as pastas de dados dos outros (contas, arquivos de pane) nem credenciais de pane segue adiante
    const own = path.resolve(app.getPath('userData')).toLowerCase();
    const roots = ['FORGE', 'FORGE DEV', 'FORGE TESTE'].map((n) => path.resolve(app.getPath('appData'), n).toLowerCase()).filter((r) => r !== own);
    const inside = (v) => { if (typeof v !== 'string' || !path.isAbsolute(v)) return false; const t = path.resolve(v).toLowerCase(); return roots.some((r) => t === r || t.startsWith(r + path.sep)); };
    for (const [k, v] of Object.entries(env)) if (/^FORGE_MCP_/i.test(k) || inside(v)) delete env[k];
  }
  child = spawn(NODE_EXE, [path.join(APP_DIR, 'server', 'index.js')], { cwd: APP_DIR, env, windowsHide: true, detached: !IS_WIN, stdio: ['ignore', 'pipe', 'pipe'] }); // fora do Windows o servidor lidera o próprio grupo de processos (permite encerrar a árvore)
  lastPid = child.pid;
  log(`--- servidor iniciado (pid ${child.pid}) em 127.0.0.1:${port}; dados em ${DATA_DIR}`);
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => String(d).split(/\r?\n/).filter(Boolean).forEach(log));
  const c = child;
  c.once('exit', (code, sig) => {
    log(`--- servidor encerrou (código ${code}, sinal ${sig})`);
    if (child === c) child = null; // um filho antigo não pode zerar o novo (reinício)
    if (quitting) return;
    if (SMOKE) { fail('O servidor do orquestrador parou.'); return; }
    const d = restartPolicy.decide();
    if (!d.restart) { fail('O servidor do orquestrador parou várias vezes seguidas e não foi possível reiniciá-lo. Feche o FORGE e abra de novo; se repetir, envie o log (menu Ajuda > Abrir pasta de logs).'); return; }
    restartServer(d.count);
  });
}

/** Queda inesperada: sobe o servidor de novo na MESMA porta e com o MESMO token e recarrega a janela. Se o novo filho cair, o handler de saída decide de novo (com limite). */
async function restartServer(n) {
  log(`--- reiniciando o servidor após queda inesperada (${n}/3 na janela de 2 min)`);
  let started = false;
  try {
    removeLockIfOwned({ dir: DATA_DIR, pid: lastPid }); // o processo caiu sem liberar a trava
    startServer(); started = true; await waitReady();
    if (win && !win.isDestroyed()) win.webContents.loadURL(`http://127.0.0.1:${port}/`);
  } catch (e) {
    // Sem filho (o startServer lançou) ninguém mais decidirá nada: avisa. Se o filho nasceu e já saiu, o handler de saída decide (reinicia ou desiste).
    if (shouldFailRestart({ quitting, started, hasChild: !!child })) fail(e.message || String(e));
  }
}

/** O processo com este PID ainda existe? (sinal 0 não mata nada; EPERM = existe, mas é de outro usuário.) */
function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; } }

/** Primeira execução depois da troca de nome: copia os dados de "AI Dev Orchestrator" para "FORGE". Com dados explícitos (verificação do pacote) não mexe em nada. */
function runMigration() {
  if (MODE !== 'normal' || SMOKE) return; // só o FORGE normal herda os dados do nome antigo; DEV, TESTE e a verificação do pacote nunca tocam dados reais
  const r = migrateUserData({ appData: app.getPath('appData') });
  if (r.status === 'migrated') {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    log(`--- dados migrados de ${r.from} para ${r.to} (a pasta original foi mantida)`);
    if (r.skippedLinks && r.skippedLinks.length) log(`--- links não copiados (a cópia é sempre real): ${r.skippedLinks.join(', ')}`);
  }
  else if (r.status === 'blocked') throw new Error(`A versão anterior (AI Dev Orchestrator, pid ${r.pid}) parece estar aberta. Feche-a e abra o FORGE de novo. Se ela NÃO estiver aberta, o arquivo de trava ficou para trás depois de uma queda: apague ${r.lock} e tente de novo. Nenhum dado foi copiado.`);
  else if (r.status === 'error') throw new Error(`Não foi possível copiar os dados da versão anterior: ${r.error}. A pasta original não foi alterada.`);
}

function fail(message) {
  if (quitting) return; quitting = true;
  try { splash?.destroy(); } catch { /* sem abertura */ } splash = null;
  if (SMOKE) { fs.writeFileSync(SMOKE, JSON.stringify({ ok: false, error: message, tail })); app.exit(1); return; }
  dialog.showErrorBox('FORGE',`${message}\n\nÚltimas linhas do servidor:\n${tail.slice(-8).join('\n')}\n\nLog completo: ${LOG_FILE}`);
  stopServer(); app.exit(1);
}

/** Interrompe a execução em curso (se houver) e encerra o servidor com TODA a árvore de processos (Claude Code incluído). */
function stopServer() {
  const c = child; child = null; if (!c?.pid) return;
  if (IS_WIN) { try { execFileSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 8000 }); } catch { /* já encerrado */ }
    if (!pidAlive(c.pid)) removeLockIfOwned({ dir: DATA_DIR, pid: c.pid }); // /F impede o desligamento gracioso: só a trava deste pid é removida, e só se o processo morreu de fato (o taskkill pode falhar por timeout)
    return; }
  // macOS/Linux: SIGTERM primeiro (o servidor encerra o Claude Code e os terminais dele e libera a trava); se não sair em ~4 s, SIGKILL no grupo inteiro
  const alive = () => { try { process.kill(c.pid, 0); return true; } catch { return false; } };
  try { process.kill(c.pid, 'SIGTERM'); } catch { return; }
  for (let t = 0; t < 4000 && alive(); t += 100) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  if (alive()) { try { process.kill(-c.pid, 'SIGKILL'); } catch { try { process.kill(c.pid, 'SIGKILL'); } catch { /* já encerrado */ } } }
}
async function gracefulStop() {
  try { await fetch(`http://127.0.0.1:${port}/api/execution/stop`, { method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json', 'x-orch-token': API_TOKEN }, body: '{}', signal: AbortSignal.timeout(2500) }); } catch { /* o servidor pode já ter caído */ }
  stopServer();
}

async function waitReady() {
  for (let i = 0; i < 120; i++) {
    if (!child) throw new Error('O servidor encerrou durante a inicialização.');
    try { const r = await get('/api/state'); if (r.status === 200) return; } catch { /* ainda subindo */ }
    await sleep(250);
  }
  throw new Error('O servidor não respondeu em 30 s.');
}

/** FORGE DEV no Windows: mantém o atalho do menu Iniciar apontando para ESTE executável (ícone com o selo e o mesmo id da janela, para fixar na barra de tarefas). Melhor esforço. */
function ensureDevShortcut() {
  if (!IS_WIN || /\.(prev|new)$/i.test(path.dirname(process.execPath))) return; // uma cópia de reserva ("FORGE DEV.prev") aberta à mão não rouba o atalho
  try {
    const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'FORGE DEV.lnk');
    shell.writeShortcutLink(lnk, 'create', { target: process.execPath, args: '--forge-dev', cwd: path.dirname(process.execPath), icon: DEV_ICON, iconIndex: 0, appUserModelId: DEV_APP_ID, description: 'FORGE DEV: a sua versão do dia a dia, para desenvolver o próprio FORGE' });
  } catch (e) { log(`--- atalho do FORGE DEV não atualizado: ${e?.message || e}`); }
}

function createWindow() {
  const origin = `http://127.0.0.1:${port}`;
  // Título da janela: "FORGE <versão>". No macOS a faixa da janela é desenhada pela própria interface (titleBarStyle hidden): os botões de fechar, minimizar e ampliar ficam à esquerda e o texto da faixa vem logo depois deles.
  const title = `${APP_NAME} ${app.getVersion()}`;
  win = new BrowserWindow({ ...WIN_BOX, backgroundColor: '#fcfcfa', title, autoHideMenuBar: true, show: false,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 14, y: 9 } } : {}),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged, preload: path.join(__dirname, 'preload.cjs'), additionalArguments: [`--forge-version=${app.getVersion()}`] } });
  if (VARIANT) {
    win.setIcon(DEV_ICON);
    win.webContents.on('did-finish-load', () => { win?.webContents.insertCSS(DEV_LOGO_CSS).catch(() => {}); });
    // fixar a janela na barra de tarefas reabre o próprio executável com a mesma identidade
    if (IS_WIN && MODE === 'dev') win.setAppDetails({ appId: DEV_APP_ID, appIconPath: DEV_ICON, appIconIndex: 0, relaunchDisplayName: APP_NAME, relaunchCommand: `"${process.execPath}" --forge-dev` });
    if (MODE === 'dev') ensureDevShortcut();
  }
  win.on('page-title-updated', (e) => e.preventDefault()); // o título da página ("FORGE") não substitui o da janela, que leva a versão
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${origin}/*`] }, (details, cb) => { details.requestHeaders['x-orch-token'] = API_TOKEN; cb({ requestHeaders: details.requestHeaders }); });
  win.once('ready-to-show', () => { const show = () => { if (win && !win.isDestroyed()) win.show(); }; if (splash) splash.finish(show); else show(); splash = null; }); // a tela de abertura só sai depois de a janela principal aparecer
  // a janela só navega dentro do próprio servidor local; qualquer link externo abre no navegador padrão
  // compara a origem por URL, não por prefixo de texto (`http://127.0.0.1:5000` não pode "conter" `http://127.0.0.1:50001`)
  const isInternal = (url) => { try { return new URL(url).origin === origin; } catch { return false; } };
  const isAudioPermissionCheck = (details) => details?.mediaType === 'audio';
  const isAudioPermissionRequest = (details) => Array.isArray(details?.mediaTypes) && details.mediaTypes.length > 0 && details.mediaTypes.every((type) => type === 'audio');
  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) => {
    if (!isInternal(requestingOrigin)) return false;
    if (permission === 'media') return isAudioPermissionCheck(details);
    return permission === 'clipboard-sanitized-write' || permission === 'clipboard-read';
  });
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    const reqUrl = details?.requestingUrl || wc?.getURL?.() || '';
    if (!isInternal(reqUrl)) { callback(false); return; }
    if (permission === 'clipboard-sanitized-write' || permission === 'clipboard-read') { callback(true); return; }
    if (permission !== 'media' || !isAudioPermissionRequest(details)) { callback(false); return; }
    if (process.platform === 'darwin') {
      const st = (() => { try { return systemPreferences.getMediaAccessStatus('microphone'); } catch { return 'granted'; } })();
      if (st === 'granted') { callback(true); return; }
      if (st === 'denied' || st === 'restricted') { callback(false); return; }
      systemPreferences.askForMediaAccess('microphone').then((ok) => callback(!!ok)).catch(() => callback(false));
      return;
    }
    callback(true);
  });
  win.webContents.on('will-navigate', (e, url) => { if (!isInternal(url)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); } });
  // acompanhamento ao vivo de uma missão (/live/<token>/): é uma página do próprio servidor local, feita para o navegador padrão (somente leitura, sem o token de sessão); qualquer outra URL interna segue negada
  const isLivePage = (url) => { try { const u = new URL(url); return u.origin === origin && /^\/live\/[A-Za-z0-9_-]{40,}\/?$/.test(u.pathname); } catch { return false; } };
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url) && (!isInternal(url) || isLivePage(url))) shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
  win.loadURL(`${origin}/`);
}

const DIST = app.isPackaged && IS_WIN && MODE === 'normal' && !SMOKE && isDistBuild(APP_DIR);
function setupUpdates() {
  try {
    const { autoUpdater } = require('electron-updater');
    updater = createUpdater({ autoUpdater, dialog, getWindow: () => win || undefined, log, onInstallFail: () => app.quit(), // o servidor já foi encerrado: a janela não pode ficar morta
      beforeInstall: async () => { quitting = true; tray?.destroy(); tray = null; await gracefulStop(); } });
    updater.start();
  } catch (e) { log(`--- atualização automática indisponível: ${e?.message || e}`); }
}

const lock = SMOKE ? true : app.requestSingleInstanceLock();
if (!lock) { app.quit(); } else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate({ app, shell, dialog, clipboard, logsDir: path.dirname(LOG_FILE), dataDir: DATA_DIR, osRelease: require('node:os').release(), getWindow: () => win || undefined, checkUpdates: DIST ? () => updater?.check(true) : undefined }))); // macOS sem menu = sem Cmd+C/V/Q; no Windows o menu fica oculto (Alt o mostra)
    logWriter.check(); setInterval(() => logWriter.check(), 60000).unref(); // rotação no boot e a cada minuto
    if (!SMOKE) { try { splash = createSplash({ BrowserWindow, box: WIN_BOX, title: `${APP_NAME} ${app.getVersion()}`, log }); } catch (e) { log(`--- tela de abertura indisponível: ${e?.message || e}`); } } // bonequinhos das IAs enquanto o servidor sobe (também depois de uma atualização, que reabre o app)
    try {
      runMigration(); // antes de subir o servidor: ele abre o banco assim que inicia
      port = await freePort(); startServer(); await waitReady();
      if (SMOKE) {
        const index = await get('/'), state = await get('/api/state'), ws = await get('/api/workspaces'), terms = await get('/api/terminals'), mcp = await get('/mcp'); // terminais (PTY) e /mcp: o /mcp tem de responder 405, nunca o HTML do cliente
        let updaterOk = true; if (app.isPackaged) try { require('electron-updater'); } catch { updaterOk = false; } // um pacote sem o atualizador nunca se atualizaria
        fs.writeFileSync(SMOKE, JSON.stringify({ ok: updaterOk && index.status === 200 && /<div id="root">/.test(index.text) && state.status === 200 && ws.status === 200 && terms.status === 200 && mcp.status === 405, port, indexStatus: index.status, stateStatus: state.status, terminalsStatus: terms.status, mcpStatus: mcp.status, app: APP_NAME, mode: MODE, dataDir: DATA_DIR, node: NODE_EXE, system: JSON.parse(state.text).system }));
        quitting = true; await gracefulStop(); app.exit(0); return;
      }
      createWindow(); setupTray();
      if (DIST) setupUpdates();
    } catch (e) { fail(e.message || String(e)); }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch { /* sem atalhos */ } });
  app.on('before-quit', (e) => { tray?.destroy(); tray = null; if (quitting) return; quitting = true; e.preventDefault(); gracefulStop().finally(() => app.exit(0)); });
}
