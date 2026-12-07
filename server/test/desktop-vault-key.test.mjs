// Chave do cofre da sessão do login (desktop/vault-key.cjs): safeStorage falso, só diretórios temporários.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadOrCreateVaultKey, isValidKey, VAULT_KEY_FILE } = require('../../desktop/vault-key.cjs');

const dirs = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orch-vault-')); dirs.push(d); return d; };
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

// "Cifra" reversível e reconhecível: o texto em claro nunca pode aparecer no arquivo.
const fakeStore = (over = {}) => ({
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from('ENC:' + Buffer.from(s).toString('hex')),
  decryptString: (b) => { const t = Buffer.from(b).toString(); if (!t.startsWith('ENC:')) throw new Error('não é nosso'); return Buffer.from(t.slice(4), 'hex').toString(); },
  ...over,
});

test('gera uma chave válida (32 bytes em base64), grava CIFRADA e devolve a mesma nas aberturas seguintes', () => {
  const dir = tmp(), ss = fakeStore();
  const k1 = loadOrCreateVaultKey({ dir, safeStorage: ss });
  assert.ok(isValidKey(k1)); assert.equal(Buffer.from(k1, 'base64').length, 32);
  const raw = fs.readFileSync(path.join(dir, VAULT_KEY_FILE)); assert.ok(!raw.toString('latin1').includes(k1), 'a chave não fica em claro no disco');
  assert.equal(loadOrCreateVaultKey({ dir, safeStorage: ss }), k1);
  assert.notEqual(loadOrCreateVaultKey({ dir: tmp(), safeStorage: ss }), k1, 'cada instalação tem a sua');
});

test('sem cofre do sistema não entrega chave: safeStorage ausente/indisponível, "basic_text" do Linux, ou erro', () => {
  const dir = tmp();
  for (const ss of [undefined, null, {}, fakeStore({ isEncryptionAvailable: () => false }), fakeStore({ getSelectedStorageBackend: () => 'basic_text' }), fakeStore({ isEncryptionAvailable: () => { throw new Error('x'); } })]) assert.equal(loadOrCreateVaultKey({ dir, safeStorage: ss }), null);
  assert.equal(loadOrCreateVaultKey({ dir: '', safeStorage: fakeStore() }), null);
  assert.equal(loadOrCreateVaultKey({ dir, safeStorage: fakeStore({ getSelectedStorageBackend: () => 'gnome_libsecret' }) }) !== null, true, 'keyring real vale');
  assert.equal(fs.existsSync(path.join(tmp(), VAULT_KEY_FILE)), false, 'nada é gravado quando não há cofre');
});

test('arquivo corrompido ou de outro usuário: gera uma chave nova; gravação que falha devolve null (nunca lança)', () => {
  const dir = tmp(), ss = fakeStore();
  fs.writeFileSync(path.join(dir, VAULT_KEY_FILE), 'lixo');
  const k = loadOrCreateVaultKey({ dir, safeStorage: ss }); assert.ok(isValidKey(k)); assert.equal(loadOrCreateVaultKey({ dir, safeStorage: ss }), k);
  fs.writeFileSync(path.join(dir, VAULT_KEY_FILE), ss.encryptString('curta')); // decifra, mas não é uma chave válida
  assert.ok(isValidKey(loadOrCreateVaultKey({ dir, safeStorage: ss })));
  const roFs = { ...fs, writeFileSync: () => { throw new Error('disco cheio'); }, readFileSync: () => { throw new Error('ausente'); } };
  assert.equal(loadOrCreateVaultKey({ dir: tmp(), safeStorage: ss, fsImpl: roFs }), null);
});

test('isValidKey: só base64 de 32 bytes', () => {
  assert.ok(isValidKey(Buffer.alloc(32, 7).toString('base64')));
  for (const bad of ['', 'curta', Buffer.alloc(31).toString('base64'), Buffer.alloc(33).toString('base64'), null, 42, 'x'.repeat(44)]) assert.equal(isValidKey(bad), false, String(bad));
});

test('main.cjs: a chave do cofre vem só do safeStorage (nunca herdada do ambiente) e o módulo vai no pacote', () => {
  const main = fs.readFileSync(path.join(process.cwd(), 'desktop', 'main.cjs'), 'utf8');
  assert.match(main, /delete env\.FORGE_VAULT_KEY/); assert.match(main, /loadOrCreateVaultKey\(\{ dir: app\.getPath\('userData'\), safeStorage \}\)/); assert.match(main, /if \(vaultKey\) env\.FORGE_VAULT_KEY = vaultKey/);
  assert.ok(JSON.parse(fs.readFileSync(path.join(process.cwd(), 'desktop', 'electron-builder.json'), 'utf8')).files.includes('vault-key.cjs'));
});
