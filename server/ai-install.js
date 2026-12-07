// Instalação de uma IA pelo FORGE ("Instalar e entrar"): roda a receita verificada (ai-recipes.js) como processo filho, uma de cada vez, e expõe o andamento (linhas recentes,
// estado) para a interface. O comando é SEMPRE uma constante do código escolhida pelo id do provider; nada do cliente nem da saída da CLI entra na linha de comando.
// A saída é dado não confiável (ANSI e controles saem). Cancelar, estourar o tempo ou desligar o servidor encerra a árvore de processos. Ao terminar com sucesso, o PATH do
// servidor ganha as pastas onde as CLIs costumam cair (o PATH do processo não muda sozinho depois de uma instalação), e `onFinished` avisa quem detecta as IAs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installCommand, recipeView, RECIPES } from './ai-recipes.js';
import { cleanLines } from './account-login.js';
import { killTree as killTreeAsync } from './proc.js';
import { killTreeSync as killTreeSyncDefault } from './orphans.js';
import { resolveOnPath } from './providers/cli-path.js';

export const INSTALL_TIMEOUT_MS = 10 * 60 * 1000, MAX_LINES = 12, MAX_LINE = 300, MIN_START_INTERVAL_MS = 1500;
const NODE_HELP = 'Esta IA instala pelo npm, que vem com o Node.js. Instale o Node.js (nodejs.org, versão LTS), reabra o FORGE e tente de novo.';

/** Pastas onde as CLIs instaladas costumam ficar, para somar ao PATH do servidor. Só as que existem e ainda não estão nele. */
export function extraBinDirs({ platform = process.platform, env = process.env, home = os.homedir(), exists = (d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } } } = {}) {
  const list = platform === 'win32'
    ? [path.join(home, '.local', 'bin'), env.APPDATA ? path.join(env.APPDATA, 'npm') : null]
    : [path.join(home, '.local', 'bin'), path.join(home, '.npm-global', 'bin'), '/usr/local/bin', '/opt/homebrew/bin'];
  const have = new Set(String(env.PATH ?? env.Path ?? '').split(path.delimiter).filter(Boolean).map((d) => (platform === 'win32' ? d.toLowerCase() : d)));
  return list.filter((d) => d && exists(d) && !have.has(platform === 'win32' ? d.toLowerCase() : d));
}

export function createInstaller({ platform = process.platform, env = () => process.env, spawnFn = spawn, killTree = killTreeAsync, killTreeSync = killTreeSyncDefault, nodeAvailable = () => resolveOnPath(['node'], { env: env(), platform }) !== null, timeoutMs = INSTALL_TIMEOUT_MS, onFinished = () => {}, addToPath = (dirs) => { const e = process.env; if (dirs.length) e.PATH = [e.PATH ?? '', ...dirs].filter(Boolean).join(path.delimiter); }, now = () => Date.now(), dirsProbe = () => extraBinDirs({ platform }) } = {}) {
  let s = null, lastStartAt = -Infinity; // sessão atual ou a última: { provider, state: running|done|failed|cancelled, child, lines, partial, error, startedAt, timer, finished }
  const fail = (status, error, extra = {}) => ({ ok: false, status, error, ...extra });
  const running = () => s !== null && s.state === 'running';

  function ingest(sess, chunk) {
    if (sess !== s) return;
    const parts = (sess.partial + chunk.toString('utf8')).split(/\r\n|\r|\n/);
    sess.partial = parts.pop().slice(-2048);
    for (const raw of parts) for (const l of cleanLines(raw)) sess.lines.push(l.slice(0, MAX_LINE));
    if (sess.lines.length > MAX_LINES * 4) sess.lines.splice(0, sess.lines.length - MAX_LINES * 2);
  }
  function finish(sess, state, error = null) {
    if (sess.finished) return; sess.finished = true; clearTimeout(sess.timer);
    if (sess === s) { sess.state = state; sess.error = error; }
    for (const l of cleanLines(sess.partial)) sess.lines.push(l.slice(0, MAX_LINE)); sess.partial = '';
    if (state === 'done') { try { addToPath(dirsProbe()); } catch { /* o PATH é uma ajuda: o usuário ainda pode reabrir o FORGE */ } }
    try { onFinished(sess.provider, state); } catch { /* aviso informativo */ }
  }

  function start(provider) {
    if (typeof provider !== 'string' || !Object.hasOwn(RECIPES, provider)) return fail(422, 'A instalação automática ainda não está disponível para esta IA. Use o passo a passo manual.', { code: 'not_automatic', manual: recipeView(String(provider).slice(0, 30)).manual });
    if (running()) return fail(409, 'Já há uma instalação em andamento. Espere ela terminar ou cancele.', { code: 'install_busy' });
    if (now() - lastStartAt < MIN_START_INTERVAL_MS) return fail(429, 'Aguarde um instante antes de tentar de novo.', { code: 'install_too_soon' });
    if (RECIPES[provider].needsNode && !nodeAvailable()) return fail(409, NODE_HELP, { code: 'node_missing' });
    const cmd = installCommand(provider, platform); if (!cmd) return fail(422, 'Sem receita de instalação para esta plataforma.', { code: 'not_automatic' });
    let child;
    try { child = spawnFn(cmd.file, cmd.args, { env: env(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], shell: false }); } catch { return fail(500, 'Não foi possível iniciar a instalação.', { code: 'spawn_failed' }); }
    lastStartAt = now();
    const sess = { provider, state: 'running', stopping: false, child, lines: [`Instalando: ${cmd.display}`], partial: '', error: null, startedAt: now(), timer: null, finished: false };
    s = sess;
    sess.timer = setTimeout(() => { if (sess.finished) return; sess.stopping = true; sess.error = 'A instalação demorou demais e foi interrompida.'; Promise.resolve(killTree(child)).finally(() => finish(sess, 'failed', sess.error)); }, timeoutMs);
    sess.timer.unref?.();
    child.stdout?.on('data', (c) => ingest(sess, c)); child.stderr?.on('data', (c) => ingest(sess, c));
    child.once('error', () => finish(sess, 'failed', 'Não foi possível executar a instalação neste computador.'));
    child.once('close', (code) => { if (sess.finished || sess.stopping) return; if (code === 0) finish(sess, 'done'); else finish(sess, 'failed', `A instalação terminou com erro (código ${Number.isInteger(code) ? code : '?'}). Veja as linhas abaixo.`); });
    return { ok: true, status: 202 };
  }

  async function cancel() {
    if (!running()) return fail(409, 'Não há instalação em andamento.', { code: 'install_idle' });
    const sess = s; sess.stopping = true; await killTree(sess.child); finish(sess, 'cancelled'); return { ok: true, status: 200 };
  }

  const snapshot = () => (s === null ? { state: 'idle', provider: null, lines: [], error: null } : { state: s.state, provider: s.provider, lines: s.lines.slice(-MAX_LINES), error: s.error, startedAt: s.startedAt });
  const shutdown = () => { if (running() && s.child?.pid) { try { killTreeSync(s.child.pid); } catch { /* o processo pode já ter saído */ } } }; // a árvore toda: no Windows o npm e o instalador ficariam órfãos
  return { start, cancel, snapshot, shutdown, running };
}

/** GET /api/ai-setup (receitas + instalação atual), POST /api/ai-setup/install { provider }, POST /api/ai-setup/install/cancel. As mutações passam pelo guard de origem/token das demais rotas. */
export function setupAiSetup(app, { installer, providerIds }) {
  const out = (res, r) => (r.ok ? res.status(r.status).json({ ok: true }) : res.status(r.status).json({ error: r.error, ...(r.code ? { code: r.code } : {}), ...(r.manual ? { manual: r.manual } : {}) }));
  app.get('/api/ai-setup', (req, res) => res.set('Cache-Control', 'no-store').json({ recipes: providerIds().map((id) => recipeView(id)), install: installer.snapshot() }));
  app.post('/api/ai-setup/install', (req, res) => { const b = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}; out(res, installer.start(b.provider)); });
  app.post('/api/ai-setup/install/cancel', async (req, res) => out(res, await installer.cancel()));
}
