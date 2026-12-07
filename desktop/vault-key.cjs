// Chave do cofre da sessão do login (FORGE_VAULT_KEY). Módulo puro: o safeStorage do Electron entra por injeção.
// A chave (32 bytes aleatórios, base64) é guardada no disco CIFRADA pelo cofre do sistema (DPAPI no Windows, Keychain no macOS, libsecret/kwallet no Linux):
// só este usuário, neste computador, a abre. O servidor a usa para cifrar o auth.json (AES-256-GCM) e a remove do ambiente antes de abrir processos filhos.
// Sem cofre real (safeStorage indisponível, ou o Linux sem keyring que cai em "basic_text") devolve null: o servidor grava em claro (0600), limite documentado em server/auth.js.
// NUNCA lança: uma chave inválida deixaria o login indisponível, então na dúvida não entrega chave nenhuma.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const FILE = 'vault.key';

/** base64 de exatamente 32 bytes (o mesmo critério do servidor). */
const isValidKey = (k) => typeof k === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(k) && Buffer.from(k, 'base64').length === 32;

/** Lê (ou cria) a chave. `dir` = pasta do usuário do app (userData). Devolve o texto base64 ou null. */
function loadOrCreateVaultKey({ dir, safeStorage, fsImpl = fs, random = crypto.randomBytes } = {}) {
  try {
    if (!dir || !safeStorage || typeof safeStorage.isEncryptionAvailable !== 'function' || !safeStorage.isEncryptionAvailable()) return null;
    if (typeof safeStorage.getSelectedStorageBackend === 'function' && safeStorage.getSelectedStorageBackend() === 'basic_text') return null; // Linux sem keyring: não é cofre de verdade
    const file = path.join(dir, FILE);
    try {
      const key = safeStorage.decryptString(fsImpl.readFileSync(file));
      if (isValidKey(key)) return key;
    } catch { /* ausente, ilegível ou de outro usuário/computador: gera uma nova abaixo (a sessão cifrada com a antiga pede novo login) */ }
    const key = random(32).toString('base64');
    if (!isValidKey(key)) return null;
    fsImpl.mkdirSync(dir, { recursive: true });
    fsImpl.writeFileSync(file, safeStorage.encryptString(key), { mode: 0o600 });
    return key;
  } catch {
    return null;
  }
}

module.exports = { loadOrCreateVaultKey, isValidKey, VAULT_KEY_FILE: FILE };
