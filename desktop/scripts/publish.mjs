// "Publicar": monta o instalador do Windows para quem vai USAR o FORGE e o coloca no repositório de instaladores (GitHub Releases).
// Só roda quando quem desenvolve manda: `npm run publicar` (na raiz ou em desktop). `-- --so-montar` monta e verifica sem publicar nada.
// Usa o `gh` já conectado nesta máquina; nenhum token fica no projeto nem no instalador.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DESKTOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(DESKTOP, '..');
const only = process.argv.includes('--so-montar');
const { publish } = JSON.parse(fs.readFileSync(path.join(DESKTOP, 'electron-builder.json'), 'utf8'));
const REPO = `${publish.owner}/${publish.repo}`;
const { version } = JSON.parse(fs.readFileSync(path.join(DESKTOP, 'package.json'), 'utf8'));
const out = path.join(DESKTOP, 'release'), setup = `FORGE-${version}-Setup.exe`;
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', windowsHide: true, cwd: DESKTOP, ...opts });
const stop = (m) => { console.error(`\nNada foi publicado: ${m}`); process.exit(1); };

if (process.platform !== 'win32') stop('a publicação monta o instalador do Windows e roda só no Windows.');
if (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version !== version) stop('o package.json da raiz e o de desktop estão com versões diferentes.');
if (!only) {
  if (execFileSync('git', ['-C', ROOT, 'status', '--porcelain'], { encoding: 'utf8' }).trim()) stop('há mudanças sem commit; o que se publica tem de estar no Git.');
  if (spawnSync('gh', ['repo', 'view', REPO], { stdio: 'ignore' }).status !== 0) stop(`o repositório de instaladores ${REPO} não foi encontrado (ou o gh não está conectado).`);
  if (spawnSync('gh', ['release', 'view', `v${version}`, '--repo', REPO], { stdio: 'ignore' }).status === 0) stop(`a versão ${version} já foi publicada; suba o número antes (o botão Atualizar faz isso).`);
}

run(process.execPath, [path.join(DESKTOP, 'scripts', 'prepare.mjs')], { env: { ...process.env, FORGE_DIST: '1' } });
run(process.execPath, [path.join(DESKTOP, 'node_modules', 'electron-builder', 'cli.js'), '--win', 'nsis', '--publish', 'never']);

console.log('\n== verificando o pacote (banco temporário)');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-publicar-'));
try {
  const env = { ...process.env, ORCH_DESKTOP_SMOKE: path.join(tmp, 'smoke.json'), ORCH_DESKTOP_DATA: path.join(tmp, 'data') };
  delete env.ELECTRON_RUN_AS_NODE;
  spawnSync(path.join(out, 'win-unpacked', 'FORGE.exe'), [], { env, timeout: 120000 });
  let ok = false;
  try { ok = JSON.parse(fs.readFileSync(env.ORCH_DESKTOP_SMOKE, 'utf8')).ok === true; } catch { /* sem relatório: reprovado */ }
  if (!ok) stop('o pacote não passou na verificação.');
} finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* o temporário some depois */ } }

fs.copyFileSync(path.join(out, setup), path.join(out, 'FORGE-Setup.exe')); // nome fixo: o botão Baixar do site aponta para releases/latest/download/FORGE-Setup.exe
const files = [setup, 'FORGE-Setup.exe', `${setup}.blockmap`, 'latest.yml'].map((f) => path.join(out, f));
for (const f of files) if (!fs.existsSync(f)) stop(`faltou ${path.basename(f)} em desktop/release.`);
if (only) { console.log(`\nPronto: ${path.join(out, setup)} (nada foi publicado).`); process.exit(0); }
run('gh', ['release', 'create', `v${version}`, ...files, '--repo', REPO, '--title', `FORGE ${version}`, '--notes', `FORGE ${version} para Windows. Baixe ${setup}.`]);
console.log(`\nPublicado: https://github.com/${REPO}/releases/latest`);
