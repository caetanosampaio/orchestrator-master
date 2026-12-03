// Atualização pelo app (Configurações > Atualização): faz o MESMO que `npm run enviar` (desktop/scripts/send-win.ps1), com o código
// do repositório local desta máquina. Nada vem do cliente além de { confirm: true, big: bool }: o repositório sai do build-info.json
// gravado pelo desktop/scripts/prepare.mjs (ou do próprio checkout), o script e os argumentos são fixos.
// O envio fecha e reinstala o FORGE normal e o DEV: o processo nasce por Win32_Process.Create, FORA da árvore do servidor, para
// sobreviver ao fechamento do app que o iniciou (o desligamento mata a árvore dos filhos com taskkill /T).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { cleanDevEnv, isInstalledAppPath } from './dev-guard.js';
import { pidAlive } from './instance-lock.js';

const SEND_SCRIPT = ['desktop', 'scripts', 'send-win.ps1'];
const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)$/;
const STALE_MS = 45 * 60 * 1000; // o envio leva minutos; sem fim registrado depois disso, é dado como perdido
const EXIT_RE = /^FORGE-UPDATE-EXIT (-?\d+)\s*$/;

// ---------- versão ----------
export function parseVersion(v) { const m = VERSION_RE.exec(String(v ?? '').trim()); return m ? m.slice(1).map(Number) : null; }
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b); if (!x || !y) throw new Error('Versão inválida.');
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
/** patch: 0.1.0 -> 0.1.1; big (feature grande): 0.1.4 -> 0.2.0. */
export function bumpVersion(v, big = false) {
  const p = parseVersion(v); if (!p) throw new Error('Versão inválida.');
  return big ? `${p[0]}.${p[1] + 1}.0` : `${p[0]}.${p[1]}.${p[2] + 1}`;
}
/**
 * A versão que o envio vai levar. Com mudança, sobe a partir da INSTALADA; se o código já está à frente (um envio anterior que falhou
 * depois de subir o número), não sobe de novo. Sem mudança, nada sobe.
 */
export function planVersion({ installed, source, desktop = source, changed, big = false }) {
  const base = compareVersions(source, installed) >= 0 ? source : installed;
  let to = base;
  if (changed) { const t = bumpVersion(installed, big); to = compareVersions(source, t) >= 0 ? source : t; }
  return { from: installed, to, write: to !== source || desktop !== to };
}

// Troca só o texto do número (mantém CRLF, espaços e a ordem das chaves); confere relendo o JSON.
function replaceAfter(text, from, v) {
  const re = /("version"\s*:\s*")([^"]*)(")/g; re.lastIndex = from;
  const m = re.exec(text); if (!m) throw new Error('campo version não encontrado');
  return text.slice(0, m.index) + m[1] + v + m[3] + text.slice(m.index + m[0].length);
}
export function setPackageVersion(text, v) {
  const out = replaceAfter(text, 0, v);
  if (JSON.parse(out).version !== v) throw new Error('package.json não ficou com a versão nova');
  return out;
}
export function setLockVersion(text, v) {
  let out = replaceAfter(text, 0, v); // o "version" do topo
  const root = /"packages"\s*:\s*\{\s*""\s*:\s*\{/.exec(out); // e o da raiz em packages[""], antes de qualquer objeto aninhado dela
  if (root) { const from = root.index + root[0].length, until = out.indexOf('{', from); if (/"version"\s*:/.test(out.slice(from, until < 0 ? undefined : until))) out = replaceAfter(out, from, v); }
  const j = JSON.parse(out);
  if (j.version !== v || (j.packages?.['']?.version !== undefined && j.packages[''].version !== v)) throw new Error('package-lock.json não ficou com a versão nova');
  return out;
}
const VERSION_FILES = [['package.json', setPackageVersion], [path.join('desktop', 'package.json'), setPackageVersion], ['package-lock.json', setLockVersion], [path.join('desktop', 'package-lock.json'), setLockVersion]];
/** Grava a versão nos dois package.json (e nos dois locks, que guardam o mesmo número). Tudo ou nada; devolve a função que desfaz. */
export function writeVersion(repo, v) {
  const files = VERSION_FILES.map(([rel, set]) => ({ file: path.join(repo, rel), set })).filter((f, i) => i < 2 || fs.existsSync(f.file));
  const before = files.map((f) => fs.readFileSync(f.file, 'utf8'));
  const after = files.map((f, i) => f.set(before[i], v)); // valida tudo antes de escrever qualquer arquivo
  // desfaz só o que ainda está como gravamos: uma edição feita depois (um agente no repositório) não é sobrescrita
  const restore = () => files.forEach((f, i) => { try { if (fs.readFileSync(f.file, 'utf8') === after[i]) fs.writeFileSync(f.file, before[i]); } catch { /* melhor esforço */ } });
  try { files.forEach((f, i) => fs.writeFileSync(f.file, after[i])); } catch (e) { restore(); throw e; }
  return restore;
}

// ---------- onde está o código ----------
const stripBom = (s) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);
const readJson = (f) => { try { return JSON.parse(stripBom(fs.readFileSync(f, 'utf8'))); } catch { return null; } };
/** build-info.json do pacote (gravado por desktop/scripts/prepare.mjs). Num checkout não existe. */
export function readBuildInfo(appRoot) {
  const j = readJson(path.join(appRoot, 'build-info.json'));
  if (!j || typeof j !== 'object') return null;
  const s = (v, max = 400) => (typeof v === 'string' && v.length <= max ? v : null);
  return { version: s(j.version, 40), commit: /^[0-9a-f]{40}$/i.test(j.commit ?? '') ? j.commit.toLowerCase() : null, builtAt: s(j.builtAt, 40), repo: s(j.repo), dist: j.dist === true };
}
const inside = (child, parent) => { const r = path.relative(path.resolve(parent).toLowerCase(), path.resolve(child).toLowerCase()); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

/** O repositório que o botão usa: o próprio checkout ou o que o pacote registrou ao ser montado. Só caminhos do servidor, nunca do cliente. */
export function resolveRepo({ appRoot, buildInfo, platform = process.platform, env = process.env }) {
  const own = fs.existsSync(path.join(appRoot, '.git'));
  const repo = own ? appRoot : buildInfo?.repo;
  if (!repo) return { ok: false, reason: 'Este FORGE foi montado sem registrar de onde veio o código (versão anterior a este recurso). Rode `npm run enviar` uma vez no repositório; depois disso a atualização fica disponível aqui.' };
  if (!path.isAbsolute(repo)) return { ok: false, reason: 'O caminho do repositório registrado no pacote é inválido.' };
  if (!fs.existsSync(path.join(repo, '.git'))) return { ok: false, path: repo, reason: `O repositório do código não foi encontrado nesta máquina (${repo}). Sem ele não há o que montar: a atualização usa o código local, não baixa versões.` };
  if (!fs.existsSync(path.join(repo, ...SEND_SCRIPT)) || readJson(path.join(repo, 'package.json'))?.name !== 'forge' || !fs.existsSync(path.join(repo, 'desktop', 'package.json'))) return { ok: false, path: repo, reason: `A pasta ${repo} não parece ser o repositório do FORGE (falta o desktop/scripts/send-win.ps1).` };
  if (isInstalledAppPath(repo, { platform, env })) return { ok: false, path: repo, reason: 'O caminho registrado aponta para dentro de um FORGE instalado.' };
  return { ok: true, path: repo, fromCode: own || inside(appRoot, repo) };
}

// ---------- git (somente leitura, argumentos fixos) ----------
export function gitRunner() {
  return (repo, args) => new Promise((resolve, reject) => execFile('git', ['-c', 'core.fsmonitor=false', '-C', repo, ...args], { timeout: 8000, windowsHide: true, maxBuffer: 1 << 20, env: { ...cleanDevEnv(process.env), GIT_OPTIONAL_LOCKS: '0' } }, (e, out) => (e ? reject(e) : resolve(String(out)))));
}
export async function localChanges(git, repo, sinceCommit) {
  const head = (await git(repo, ['rev-parse', 'HEAD']).catch(() => '')).trim() || null;
  const dirty = (await git(repo, ['status', '--porcelain=v1']).catch(() => null))?.split('\n').filter((l) => l.trim()).length ?? null;
  let ahead = null;
  if (sinceCommit && head) {
    if (sinceCommit === head) ahead = 0;
    else { const n = Number.parseInt(await git(repo, ['rev-list', '--count', `${sinceCommit}..HEAD`]).catch(() => ''), 10); ahead = Number.isFinite(n) ? n : null; } // commit que não existe aqui: desconhecido
  }
  // sem saber o commit instalado (pacote antigo ou commit que não existe aqui), conta como mudança: melhor subir um número a mais do que esconder código novo
  const changed = !sinceCommit || ahead === null || ahead > 0 || (dirty ?? 1) > 0;
  return { head, ahead, dirty, changed };
}

// ---------- o processo destacado ----------
const psq = (s) => `'${String(s).replace(/'/g, "''")}'`; // literal do PowerShell entre aspas simples
const encoded = (script) => Buffer.from(script, 'utf16le').toString('base64');
/** Comando do envio: roda o send-win.ps1 com -Sim (a confirmação já foi feita na tela) e grava toda a saída, em UTF-8, no log. */
export function updateCommandLine({ script, log }) {
  const body = [
    "$ErrorActionPreference = 'Continue'",
    `$log = ${psq(log)}`,
    '$enc = New-Object System.Text.UTF8Encoding $false',
    'function Add-Linha([string]$t) { try { [IO.File]::AppendAllText($log, $t + "`r`n", $enc) } catch { } }',
    "Add-Linha ('FORGE-UPDATE-START ' + (Get-Date -Format 'o'))",
    '$c = 1',
    `try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File ${psq(script)} -Sim 2>&1 | ForEach-Object { Add-Linha ([string]$_) }; $c = $LASTEXITCODE } catch { Add-Linha ('ERRO: ' + $_.Exception.Message) }`,
    "Add-Linha ('FORGE-UPDATE-EXIT ' + $c)",
  ].join('\n');
  return `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -EncodedCommand ${encoded(body)}`;
}
/** Script que cria o processo pelo WMI (pai = WmiPrvSE, fora da árvore do FORGE) e devolve { code, pid }. */
export function launcherScript({ commandLine, cwd }) {
  return [
    '$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }', // sem janela: um terminal visível é fechado pela pessoa no meio do envio
    `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${psq(commandLine)}; CurrentDirectory = ${psq(cwd)}; ProcessStartupInformation = $si }`,
    "[Console]::Out.Write((@{ code = [int]$r.ReturnValue; pid = [int]$r.ProcessId } | ConvertTo-Json -Compress))",
  ].join('\n');
}
export function wmiLaunch({ commandLine, cwd }) {
  return new Promise((resolve) => {
    let out = '', done = false; const finish = (v) => { if (!done) { done = true; resolve(v); } };
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded(launcherScript({ commandLine, cwd }))], { windowsHide: true, env: cleanDevEnv(process.env), stdio: ['ignore', 'pipe', 'ignore'] });
    const t = setTimeout(() => { try { child.kill(); } catch { /* já saiu */ } finish({ ok: false, error: 'O Windows não respondeu ao iniciar a atualização (30 s).' }); }, 30000); t.unref?.();
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', (e) => { clearTimeout(t); finish({ ok: false, error: `Não foi possível iniciar o PowerShell (${e.code || e.message}).` }); });
    child.on('close', () => { clearTimeout(t); let r = null; try { r = JSON.parse(out.trim()); } catch { /* saída inesperada */ } finish(r && r.code === 0 && r.pid > 0 ? { ok: true, pid: r.pid } : { ok: false, error: `O Windows recusou iniciar a atualização${r ? ` (código ${r.code})` : ''}.` }); });
  });
}

// ---------- andamento ----------
const MAX_LINES = 60;
/** Lê o log do envio: as últimas linhas, o fim (código de saída) e a última mensagem de erro. */
export function readJob({ dir, alive = pidAlive, now = Date.now() }) {
  const st = readJson(path.join(dir, 'state.json'));
  if (!st || typeof st !== 'object' || typeof st.startedAt !== 'string') return { state: 'idle' };
  let text = ''; try { text = stripBom(fs.readFileSync(path.join(dir, 'update.log'), 'utf8')); } catch { /* ainda sem saída */ }
  const all = text.split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter(Boolean);
  const exitLine = [...all].reverse().find((l) => EXIT_RE.test(l));
  const lines = all.filter((l) => !/^FORGE-UPDATE-(START|EXIT)\b/.test(l)).slice(-MAX_LINES);
  const base = { startedAt: st.startedAt, from: st.from ?? null, to: st.to ?? null, big: st.big === true, lines };
  const lastErr = [...lines].reverse().find((l) => /\bERRO\b|não passou|falhou|recusou|não fechou|não abriu|não foi concluída/i.test(l));
  if (exitLine) {
    const code = Number(EXIT_RE.exec(exitLine)[1]);
    if (code === 0 && lines.some((l) => /\bFIM\b/.test(l))) return { ...base, state: 'done' };
    if (code === 0) return { ...base, state: 'unknown', error: 'O envio terminou sem confirmar a instalação. Veja as últimas linhas.' };
    return { ...base, state: 'error', error: lastErr ?? lines.at(-1) ?? `O envio terminou com o código ${code}.` };
  }
  if (lines.some((l) => /\bFIM\b/.test(l))) return { ...base, state: 'done' }; // o fim da instalação chega antes da linha de saída
  const started = Date.parse(st.startedAt);
  if (Number.isFinite(st.pid) && st.pid > 0 && !alive(st.pid)) return { ...base, state: 'error', error: lastErr ?? 'O processo da atualização terminou sem registrar o fim.' };
  if (Number.isFinite(started) && now - started > STALE_MS) return { ...base, state: 'error', error: 'A atualização não respondeu em 45 minutos.' };
  return { ...base, state: 'running' };
}

// ---------- uma atualização por repositório ----------
// O FORGE normal e o DEV têm pastas de dados diferentes: a trava fica no temporário do sistema, por repositório, criada com 'wx' (atômica).
export const repoLockPath = (repo, tmpDir = os.tmpdir()) => path.join(tmpDir, `forge-update-${createHash('sha256').update(path.resolve(repo).toLowerCase()).digest('hex').slice(0, 16)}.lock`);
const lockFresh = (cur, { alive, now }) => !!cur && Number.isFinite(cur.at) && now - cur.at < STALE_MS && (!(cur.pid > 0) || alive(cur.pid));
export function lockBusy(file, { alive = pidAlive, now = Date.now() } = {}) { return fs.existsSync(file) && lockFresh(readJson(file), { alive, now }); }
export function takeRepoLock(file, { alive = pidAlive, now = Date.now() } = {}) {
  const create = () => { const fd = fs.openSync(file, 'wx'); try { fs.writeSync(fd, JSON.stringify({ at: now, pid: null })); } finally { fs.closeSync(fd); } };
  try { create(); return true; } catch (e) { if (e.code !== 'EEXIST') return false; }
  if (lockFresh(readJson(file), { alive, now })) return false;
  try { fs.rmSync(file, { force: true }); create(); return true; } catch { return false; } // trava velha (processo morto ou passou do limite): outra instância pode ter pego antes
}

/**
 * appRoot: a pasta do app (a que tem server/ e package.json). dataDir: a pasta de dados deste FORGE (o log fica em <dataDir>/update).
 * enabled(): só com o token de sessão do app (sem ele qualquer processo local, inclusive um agente, poderia disparar o envio).
 */
export function createSelfUpdate({ appRoot, dataDir, enabled = () => false, platform = process.platform, env = process.env, git = gitRunner(), launch = wmiLaunch, alive = pidAlive, now = () => Date.now(), lockDir = os.tmpdir() }) {
  const dir = path.join(dataDir, 'update');
  let starting = false;
  const running = () => { const bi = readBuildInfo(appRoot); const pkg = readJson(path.join(appRoot, 'package.json')); return { version: bi?.version ?? pkg?.version ?? null, commit: bi?.commit ?? null, builtAt: bi?.builtAt ?? null, packaged: !!bi, dist: !!bi?.dist }; };
  const BUSY = 'Já há uma atualização em andamento.';

  async function status({ self = false } = {}) {
    const run = running(), job = readJob({ dir, alive, now: now() });
    const out = { supported: platform === 'win32', running: run, repo: { found: false }, local: null, next: null, job, canStart: false, blocked: null };
    if (run.dist) { out.blocked = 'Este FORGE se atualiza sozinho.'; return out; } // instalado pelo instalador: quem atualiza é a casca (desktop/updater.cjs)
    const repo = resolveRepo({ appRoot, buildInfo: readBuildInfo(appRoot), platform, env });
    if (!repo.ok) { out.repo = { found: false, path: repo.path ?? null, reason: repo.reason }; out.blocked = repo.reason; return out; }
    out.repo = { found: true, path: repo.path };
    const ch = await localChanges(git, repo.path, run.commit);
    const src = readJson(path.join(repo.path, 'package.json'))?.version ?? null, desk = readJson(path.join(repo.path, 'desktop', 'package.json'))?.version ?? null;
    out.local = { version: src, desktopVersion: desk, head: ch.head, ahead: ch.ahead, dirty: ch.dirty, changed: ch.changed };
    try {
      const inst = run.version ?? src;
      out.next = { patch: planVersion({ installed: inst, source: src, desktop: desk, changed: ch.changed, big: false }).to, big: planVersion({ installed: inst, source: src, desktop: desk, changed: ch.changed, big: true }).to, changed: ch.changed };
    } catch { out.blocked = 'A versão no package.json não está no formato 0.1.0; corrija-a antes de atualizar.'; return out; }
    if (!out.supported) out.blocked = 'A atualização pelo app existe só no Windows por enquanto (no macOS, use `npm run update:mac`).';
    else if (!enabled()) out.blocked = 'Só o app instalado pode atualizar (sem a sessão do app, use `npm run enviar` num terminal).';
    else if (repo.fromCode) out.blocked = 'Este FORGE roda direto do código (FORGE TESTE ou servidor de desenvolvimento): atualize pelo FORGE DEV ou com `npm run enviar`.';
    else if (job.state === 'running' || (starting && !self)) out.blocked = BUSY;
    else if (!self && lockBusy(repoLockPath(repo.path, lockDir), { alive, now: now() })) out.blocked = `${BUSY} (iniciada por outro FORGE)`;
    out.canStart = !out.blocked;
    return out;
  }

  async function start({ big = false } = {}) {
    if (starting) return { ok: false, code: 409, error: BUSY };
    starting = true;
    let lock = null;
    try {
      const s = await status({ self: true });
      if (!s.canStart) return { ok: false, code: s.job.state === 'running' ? 409 : 400, error: s.blocked ?? 'A atualização não está disponível.' };
      const repo = s.repo.path, script = path.join(repo, ...SEND_SCRIPT);
      lock = repoLockPath(repo, lockDir);
      if (!takeRepoLock(lock, { alive, now: now() })) { lock = null; return { ok: false, code: 409, error: `${BUSY} (iniciada por outro FORGE)` }; }
      const release = () => { try { fs.rmSync(lock, { force: true }); } catch { /* vence pelo tempo */ } };
      const plan = planVersion({ installed: s.running.version ?? s.local.version, source: s.local.version, desktop: s.local.desktopVersion, changed: s.local.changed, big });
      const log = path.join(dir, 'update.log');
      let undo = null;
      try { if (plan.write) undo = writeVersion(repo, plan.to); } catch (e) { release(); return { ok: false, code: 500, error: `Não foi possível gravar a versão ${plan.to} nos package.json: ${e.message}. Nada foi alterado.` }; }
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(log, '');
        fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ startedAt: new Date(now()).toISOString(), from: plan.from, to: plan.to, big: !!big }));
      } catch (e) { undo?.(); release(); return { ok: false, code: 500, error: `Não foi possível preparar o registro da atualização (${e.code || e.message}). Nada foi alterado.` }; }
      const r = await launch({ commandLine: updateCommandLine({ script, log }), cwd: repo });
      if (!r?.ok) { undo?.(); release(); try { fs.rmSync(path.join(dir, 'state.json'), { force: true }); } catch { /* sem estado, fica "parado" */ } return { ok: false, code: 500, error: r?.error ?? 'Não foi possível iniciar a atualização.' }; }
      // o pid na trava e no estado: quando o processo termina, a trava fica velha sozinha e a tela vê o fim
      try { fs.writeFileSync(lock, JSON.stringify({ at: now(), pid: r.pid })); } catch { /* vale o limite de tempo */ }
      try { const st = readJson(path.join(dir, 'state.json')); fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ ...st, pid: r.pid })); } catch { /* sem o pid, vale o limite de tempo */ }
      return { ok: true, from: plan.from, to: plan.to, versionChanged: plan.write };
    } finally { starting = false; }
  }
  return { status, start };
}

/** GET /api/update (estado) e POST /api/update { confirm: true, big?: boolean }. Qualquer outro campo é recusado: caminho, comando e argumentos nunca vêm do cliente. */
export function setupSelfUpdate(app, { updater }) {
  app.get('/api/update', async (req, res) => {
    try { res.set('Cache-Control', 'no-store').json(await updater.status()); } catch { res.status(500).json({ error: 'Não foi possível ler o estado da atualização.' }); }
  });
  app.post('/api/update', async (req, res) => {
    const b = req.body;
    if (!b || typeof b !== 'object' || Array.isArray(b) || Object.keys(b).some((k) => k !== 'confirm' && k !== 'big')) return res.status(400).json({ error: 'Pedido inválido: só são aceitos "confirm" e "big".' });
    if (b.confirm !== true) return res.status(400).json({ error: 'Confirme a atualização: ela fecha e reinstala o FORGE normal e o FORGE DEV.' });
    if (b.big !== undefined && typeof b.big !== 'boolean') return res.status(400).json({ error: '"big" deve ser verdadeiro ou falso.' });
    try {
      const r = await updater.start({ big: b.big === true });
      if (!r.ok) return res.status(r.code ?? 400).json({ error: r.error });
      res.status(202).json(r);
    } catch { res.status(500).json({ error: 'Não foi possível iniciar a atualização.' }); }
  });
}
