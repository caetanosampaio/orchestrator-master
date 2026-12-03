// Atualização do FORGE instalado por quem baixou o instalador: procura uma versão nova no GitHub (repositório só de instaladores, ver
// electron-builder.json > publish), baixa sozinho e pergunta se reinicia. Nunca reinicia sem a pessoa mandar: reiniciar encerra os terminais.
// Só roda no pacote de distribuição (build-info.json com dist: true); o FORGE montado pelo "enviar" de quem desenvolve não passa por aqui.
const fs = require('node:fs');
const path = require('node:path');

const EVERY_MS = 4 * 60 * 60 * 1000;

function isDistBuild(appDir) {
  try { return JSON.parse(fs.readFileSync(path.join(appDir, 'build-info.json'), 'utf8')).dist === true; } catch { return false; }
}

/** autoUpdater/dialog entram por injeção (testável sem Electron). beforeInstall encerra o servidor ANTES do instalador mexer nos arquivos. */
function createUpdater({ autoUpdater, dialog, getWindow = () => undefined, beforeInstall, log = () => {}, onInstallFail = () => {} }) {
  let manual = false, checking = false, ready = null, offering = false;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // quem escolhe "Depois" recebe a versão nova ao fechar o FORGE
  const say = (message, detail) => dialog.showMessageBox(getWindow(), { type: 'info', title: 'Atualização do FORGE', message, detail, buttons: ['OK'] });
  async function offer(version) {
    if (offering) return; // um aviso de cada vez (o menu pode pedir com a pergunta já aberta)
    offering = true;
    const r = await dialog.showMessageBox(getWindow(), { type: 'info', title: 'Atualização do FORGE', message: `A versão ${version} está pronta para instalar.`,
      detail: 'Reiniciar encerra os terminais abertos. Se escolher "Depois", ela é instalada quando você fechar o FORGE.', buttons: ['Reiniciar agora', 'Depois'], defaultId: 1, cancelId: 1 });
    offering = false;
    if (r.response !== 0) return;
    offering = true; // vai reiniciar: nada de segunda pergunta
    try { await beforeInstall(); } catch (e) { log(`--- atualização: falha ao encerrar o servidor: ${e?.message || e}`); }
    try { autoUpdater.quitAndInstall(true, true); } catch (e) { log(`--- atualização: instalação não iniciou: ${e?.message || e}`); onInstallFail(); }
  }
  autoUpdater.on('update-available', (i) => { log(`--- atualização: versão ${i?.version} encontrada, baixando`); if (manual) say(`Versão ${i?.version} encontrada.`, 'Ela está sendo baixada; o FORGE avisa quando estiver pronta.'); });
  autoUpdater.on('update-not-available', () => { if (manual) say('Você já está na versão mais nova.'); manual = false; });
  autoUpdater.on('update-downloaded', (i) => { manual = false; ready = i?.version ?? ''; offer(ready); });
  autoUpdater.on('error', (e) => { log(`--- atualização: ${e?.message || e}`); if (manual) say('Não foi possível procurar atualizações.', 'Confira a internet e tente de novo mais tarde.'); manual = false; });
  async function check(byUser = false) {
    if (ready !== null) { if (byUser) await offer(ready); return; }
    manual = manual || byUser;
    if (checking) return;
    checking = true;
    try { const r = await autoUpdater.checkForUpdates(); r?.downloadPromise?.catch(() => {}); } catch { /* o evento 'error' já avisa */ } finally { checking = false; }
  }
  return { check, start() { check(); setInterval(check, EVERY_MS).unref?.(); } };
}

module.exports = { createUpdater, isDistBuild };
