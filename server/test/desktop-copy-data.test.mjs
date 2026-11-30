// desktop/scripts/copy-data-to-dev.cjs: cópia dos dados do FORGE normal para o FORGE DEV. Só pastas temporárias como %APPDATA% (o --appdata aponta para elas).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'desktop', 'scripts', 'copy-data-to-dev.cjs');
const roots = [];
after(() => { for (const d of roots) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
const DB = (ws = []) => JSON.stringify({ version: 1, settings: {}, workspaces: ws, topics: [], activity: [], flows: [], flowRuns: [] });
function put(root, app, rel, name, content) { const d = path.join(root, app, 'data', rel); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), content); }
function mk({ normal = true, dev = null } = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orch-copydev-'))); roots.push(root);
  if (normal) { put(root, 'FORGE', '', 'db.json', DB([{ id: 'w1' }])); put(root, 'FORGE', 'history', 'conversa.txt', 'conversa'); put(root, 'FORGE', 'mcp', 'token.txt', 'segredo'); put(root, 'FORGE', '', 'server.lock', '{}'); }
  if (dev) put(root, 'FORGE DEV', '', 'db.json', DB(dev));
  return root;
}
const run = (root, ...extra) => { const r = spawnSync(process.execPath, [SCRIPT, '--appdata', root, ...extra], { encoding: 'utf8', windowsHide: true }); return { code: r.status, out: JSON.parse(r.stdout.trim().split('\n').pop()) }; };
const names = (d) => fs.readdirSync(d).sort();

test('copia o banco e o histórico (sem trava nem tokens), renomeia a origem como backup e guarda de lado o DEV vazio', () => {
  const root = mk({ dev: [] });
  const r = run(root);
  assert.equal(r.code, 0, JSON.stringify(r.out)); assert.equal(r.out.status, 'migrated');
  const dst = path.join(root, 'FORGE DEV', 'data');
  assert.deepEqual(names(dst), ['db.json', 'history']); // sem server.lock e sem mcp/
  assert.equal(fs.readFileSync(path.join(dst, 'history', 'conversa.txt'), 'utf8'), 'conversa');
  assert.match(fs.readFileSync(path.join(dst, 'db.json'), 'utf8'), /"w1"/);
  assert.ok(!fs.existsSync(path.join(root, 'FORGE', 'data')), 'o normal recomeça limpo');
  const backup = fs.readdirSync(path.join(root, 'FORGE')).find((n) => n.startsWith('data.copiado-para-dev-'));
  assert.ok(backup && fs.existsSync(path.join(root, 'FORGE', backup, 'db.json')), 'a original vira backup, intacta');
  assert.ok(fs.readdirSync(path.join(root, 'FORGE DEV')).some((n) => n.startsWith('data.vazio-')), 'o DEV vazio foi guardado, não apagado');
});

test('--manter-origem não renomeia a pasta do normal', () => {
  const root = mk(); const r = run(root, '--manter-origem');
  assert.equal(r.code, 0); assert.ok(fs.existsSync(path.join(root, 'FORGE', 'data', 'db.json')));
});

test('o DEV que já tem workspaces NÃO é sobrescrito (código 4); com --substituir-dev a pasta dele é guardada de lado', () => {
  const root = mk({ dev: [{ id: 'meu' }] });
  const r = run(root);
  assert.equal(r.code, 4); assert.equal(r.out.status, 'dev-has-data');
  assert.match(fs.readFileSync(path.join(root, 'FORGE DEV', 'data', 'db.json'), 'utf8'), /"meu"/, 'nada mudou');
  assert.ok(fs.existsSync(path.join(root, 'FORGE', 'data', 'db.json')));
  const s = run(root, '--substituir-dev');
  assert.equal(s.code, 0, JSON.stringify(s.out));
  assert.match(fs.readFileSync(path.join(root, 'FORGE DEV', 'data', 'db.json'), 'utf8'), /"w1"/);
  const guardada = fs.readdirSync(path.join(root, 'FORGE DEV')).find((n) => n.startsWith('data.antes-da-copia-'));
  assert.ok(guardada && /"meu"/.test(fs.readFileSync(path.join(root, 'FORGE DEV', guardada, 'db.json'), 'utf8')), 'o que o DEV tinha segue guardado');
});

test('o FORGE DEV aberto (trava viva) também bloqueia (código 2) e nada é renomeado', () => {
  const root = mk({ dev: [] });
  fs.writeFileSync(path.join(root, 'FORGE DEV', 'data', 'server.lock'), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), token: 't' }));
  const r = run(root);
  assert.equal(r.code, 2); assert.match(r.out.detail, /FORGE DEV está aberto/);
  assert.ok(fs.existsSync(path.join(root, 'FORGE DEV', 'data', 'db.json')) && fs.existsSync(path.join(root, 'FORGE', 'data', 'db.json')), 'nada mudou de lugar');
});

test('se a cópia falhar no meio, a pasta do DEV que foi guardada de lado VOLTA ao lugar e a origem fica intacta', () => {
  const root = mk({ dev: [{ id: 'meu' }] });
  fs.rmSync(path.join(root, 'FORGE', 'data', 'db.json')); fs.mkdirSync(path.join(root, 'FORGE', 'data', 'db.json')); // "banco" ilegível: a conferência da cópia falha
  const r = run(root, '--substituir-dev');
  assert.equal(r.code, 1, JSON.stringify(r.out));
  assert.match(fs.readFileSync(path.join(root, 'FORGE DEV', 'data', 'db.json'), 'utf8'), /"meu"/, 'o DEV continua com os dados dele');
  assert.ok(!fs.readdirSync(path.join(root, 'FORGE DEV')).some((n) => n.startsWith('data.antes-da-copia-')), 'nada ficou guardado de lado');
  assert.ok(fs.existsSync(path.join(root, 'FORGE', 'data')), 'a origem não foi renomeada');
});

test('--appdata é obrigatório (nunca cai no %APPDATA% real sem o chamador pedir)', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 1); assert.match(r.stdout, /--appdata/);
  const r2 = spawnSync(process.execPath, [SCRIPT, '--appdata', '--manter-origem'], { encoding: 'utf8', windowsHide: true });
  assert.equal(r2.status, 1);
});

test('sem banco no normal: código 3 e nada é criado; com o FORGE normal aberto (trava viva): código 2 e nada muda', () => {
  const vazio = mk({ normal: false });
  assert.equal(run(vazio).code, 3); assert.ok(!fs.existsSync(path.join(vazio, 'FORGE DEV')));
  const aberto = mk();
  fs.writeFileSync(path.join(aberto, 'FORGE', 'data', 'server.lock'), JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), token: 't' })); // o pid deste teste: vivo
  const r = run(aberto);
  assert.equal(r.code, 2); assert.equal(r.out.status, 'blocked');
  assert.ok(fs.existsSync(path.join(aberto, 'FORGE', 'data', 'db.json')) && !fs.existsSync(path.join(aberto, 'FORGE DEV', 'data')), 'nada foi copiado nem renomeado');
});
