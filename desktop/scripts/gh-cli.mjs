// O GitHub CLI oficial (github.com/cli/cli, licença MIT) que vai DENTRO do pacote, para "Conectar ao GitHub" funcionar sem instalar nada.
// Versão e assinaturas fixas: o arquivo baixado só é usado se o SHA-256 bater com o publicado pelo GitHub. Para atualizar, troque os dois aqui.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const GH_VERSION = '2.106.0';
const FILES = {
  'win32-x64': ['windows_amd64', 'd406f442ca0baa3d3e9c695e9cded1aa48e67dad3294b8947e5ab84f980b4844'],
  'darwin-arm64': ['macOS_arm64', '22b2b723dfbc69b6022b1b08604ff51c0db5aa8b6774b4ced1a47b8413a995d6'],
  'darwin-x64': ['macOS_amd64', 'f43a04a5ffe0717e2e39d7591cbc50db24c6c38d09d0ea4998be27cd197758e3'],
};

/** Deixa em `dest` o gh (dest/bin/gh[.exe]) e a licença. `cache` guarda o download entre montagens. Sistema sem pacote aqui: pasta só com um aviso. */
export async function stageGh({ dest, cache, platform = process.platform, arch = process.arch }) {
  fs.mkdirSync(path.join(dest, 'bin'), { recursive: true });
  const entry = FILES[`${platform}-${arch}`];
  if (!entry) { fs.writeFileSync(path.join(dest, 'SEM-GH.txt'), 'Este sistema usa o GitHub CLI instalado no computador.\n'); return null; }
  const [os_, sha] = entry, name = `gh_${GH_VERSION}_${os_}`, zip = path.join(cache, `${name}.zip`);
  const hash = () => createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
  if (!fs.existsSync(zip) || hash() !== sha) {
    fs.mkdirSync(cache, { recursive: true });
    const r = await fetch(`https://github.com/cli/cli/releases/download/v${GH_VERSION}/${name}.zip`);
    if (!r.ok) throw new Error(`não foi possível baixar o GitHub CLI (HTTP ${r.status})`);
    fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  }
  if (hash() !== sha) { fs.rmSync(zip, { force: true }); throw new Error('o GitHub CLI baixado não confere com a assinatura esperada'); }
  const out = path.join(cache, name);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  // no Windows, o tar do sistema (bsdtar) lê zip; o do Git Bash, que pode vir antes no PATH, não lê
  if (platform === 'win32') execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', out], { windowsHide: true });
  else execFileSync('unzip', ['-q', zip, '-d', out]);
  // o zip do Windows traz bin/ e LICENSE na raiz; o do macOS, dentro de uma pasta com o nome do pacote
  const root = fs.existsSync(path.join(out, 'bin')) ? out : path.join(out, name);
  const exe = platform === 'win32' ? 'gh.exe' : 'gh';
  fs.copyFileSync(path.join(root, 'bin', exe), path.join(dest, 'bin', exe));
  if (platform !== 'win32') fs.chmodSync(path.join(dest, 'bin', exe), 0o755);
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(dest, 'LICENSE'));
  fs.rmSync(out, { recursive: true, force: true });
  return path.join(dest, 'bin', exe);
}
