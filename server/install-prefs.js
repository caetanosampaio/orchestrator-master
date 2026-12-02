// Agente padrão escolhido no INSTALADOR (desktop/build/installer.nsh): ele grava `install-prefs.json` ao lado da pasta de dados e o FORGE o lê UMA vez, na primeira abertura depois de instalar.
// O arquivo é dado não confiável: tamanho limitado, só arquivo comum, só a chave `provider` e só uma IA conhecida. Nada dele vira comando, caminho ou argumento.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import { isProvider } from './providers/index.js';
import { readUi } from './ui-settings.js';

export const INSTALL_FILE = 'install-prefs.json', MAX_BYTES = 1024;

/** Lê no máximo MAX_BYTES + 1 do arquivo já aberto: se ele for trocado entre o lstat e a leitura, um arquivo grande não é lido inteiro (vira JSON inválido). */
function readCapped(file) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(MAX_BYTES + 1), n = fs.readSync(fd, b, 0, b.length, 0); if (n > MAX_BYTES || !fs.fstatSync(fd).isFile()) throw new Error('arquivo grande demais'); return b.subarray(0, n).toString('utf8'); } finally { fs.closeSync(fd); }
}

/** Aplica e apaga o arquivo. Devolve a IA aplicada ou null. Nunca lança: o FORGE abre igual sem ele. Falha ao gravar o banco mantém o arquivo, para tentar de novo na próxima abertura. */
export function applyInstallPrefs({ db, dataDir, save = store.saveOrThrow }) {
  const home = path.dirname(path.resolve(dataDir)), file = path.join(home, INSTALL_FILE);
  if (!/^FORGE( DEV| TESTE)?$/i.test(path.basename(home))) return null; // só a pasta do app (%APPDATA%\FORGE...): nunca uma pasta compartilhada, como a temporária
  let provider = null;
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink()) return null;
    if (st.size <= MAX_BYTES) { const j = JSON.parse(readCapped(file).replace(/^﻿/, '')); if (j && typeof j === 'object' && typeof j.provider === 'string' && isProvider(j.provider)) provider = j.provider; }
  } catch (e) { if (e?.code === 'ENOENT') return null; }
  if (provider) {
    db.settings ??= {};
    const had = Object.hasOwn(db.settings, 'ui'), prev = db.settings.ui;
    db.settings.ui = { ...readUi(db), provider, providerChosen: true };
    try { save(); } catch { if (had) db.settings.ui = prev; else delete db.settings.ui; return null; }
  }
  try { fs.rmSync(file, { force: true }); } catch { /* sem permissão: aplicar de novo dá no mesmo */ }
  return provider;
}
