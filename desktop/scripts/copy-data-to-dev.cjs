// Primeira vez: copia os dados do FORGE normal (%APPDATA%\FORGE\data) para o FORGE DEV (%APPDATA%\FORGE DEV\data), com as garantias de migrate-userdata.cjs:
// COPIA (nunca move), recusa se o FORGE normal estiver aberto, confere o banco por SHA-256 e nunca copia links nem tokens de terminais (mcp/).
// Depois da cópia conferida, a pasta de dados do FORGE normal é RENOMEADA (não apagada) para `data.copiado-para-dev-<data>`: vira o backup, e o FORGE normal recomeça limpo.
// Recusa se o FORGE DEV já tiver dados do usuário (workspaces ou missões): nunca sobrescreve o que o usuário já fez nele. Com --substituir-dev a pasta dele é só GUARDADA de lado (`data.antes-da-copia-<data>`), nunca apagada.
// Se a cópia não terminar, a pasta do DEV que foi guardada de lado VOLTA ao lugar: nunca deixa o DEV sem os dados dele.
// Uso: node copy-data-to-dev.cjs --appdata <pasta> [--manter-origem] [--substituir-dev]    Saída: uma linha JSON; código 0 = copiado, 2 = algum dos dois está aberto, 3 = nada a copiar, 4 = DEV já tem dados, 1 = erro.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrateUserData } = require('../migrate-userdata.cjs');

const args = process.argv.slice(2);
const out = (code, o) => { console.log(JSON.stringify(o)); process.exit(code); };
const i = args.indexOf('--appdata');
const appData = i >= 0 ? args[i + 1] : null; // sem valor ou valor que parece outra opção: erro (nunca cai em %APPDATA% sem o chamador pedir)
if (!appData || appData.startsWith('--')) out(1, { status: 'error', error: '--appdata <pasta> é obrigatório' });
const keepSource = args.includes('--manter-origem'), replaceDev = args.includes('--substituir-dev');

const src = path.join(appData, 'FORGE', 'data'), dst = path.join(appData, 'FORGE DEV', 'data');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');

/** O FORGE DEV já foi usado de verdade? (um banco só com a tela de boas-vindas e as contas adotadas não conta) */
function hasUserData(dir) {
  try {
    const db = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
    return (db.workspaces?.length ?? 0) > 0 || (db.flows?.length ?? 0) > 0 || (db.topics?.length ?? 0) > 0;
  } catch { return fs.existsSync(path.join(dir, 'db.json')); } // ilegível: não presume vazio
}
/** PID vivo que segura a trava do servidor naquela pasta, ou null (trava anterior ao boot do sistema não vale: o PID pode ter sido reaproveitado). */
function lockHolder(dir) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(dir, 'server.lock'), 'utf8'));
    if (!Number.isInteger(info.pid) || info.pid <= 0) return null;
    if (Date.parse(info.startedAt) < Date.now() - os.uptime() * 1000 - 5000) return null;
    try { process.kill(info.pid, 0); return info.pid; } catch (e) { return e.code === 'EPERM' ? info.pid : null; }
  } catch { return null; }
}

let aside = null; // para onde a pasta do DEV foi guardada de lado (volta ao lugar se a cópia não terminar)
const restore = () => { if (aside && !fs.existsSync(dst)) { try { fs.renameSync(aside, dst); aside = null; } catch { /* o aviso final diz onde ela está */ } } };
const fail = (code, o) => { restore(); out(code, aside ? { ...o, guardadaEm: aside } : o); };

try {
  if (!fs.existsSync(path.join(src, 'db.json'))) out(3, { status: 'none', detail: `não há banco em ${src}` });
  // os dois fechados ANTES de mexer em qualquer pasta
  const pNormal = lockHolder(src), pDev = lockHolder(dst);
  if (pNormal) out(2, { status: 'blocked', pid: pNormal, detail: 'o FORGE normal está aberto (trava do servidor viva)' });
  if (pDev) out(2, { status: 'blocked', pid: pDev, detail: 'o FORGE DEV está aberto (trava do servidor viva)' });
  const devTemDados = hasUserData(dst);
  if (devTemDados && !replaceDev) out(4, { status: 'dev-has-data', detail: `${dst} já tem workspaces ou missões; nada foi copiado (use --substituir-dev para guardá-la de lado e copiar)` });
  if (fs.existsSync(path.join(dst, 'db.json'))) { aside = `${dst}.${devTemDados ? 'antes-da-copia' : 'vazio'}-${stamp}`; fs.renameSync(dst, aside); } // guardada, nunca apagada
  const r = migrateUserData({ appData, from: 'FORGE', to: 'FORGE DEV' });
  if (r.status === 'blocked') fail(2, { status: 'blocked', pid: r.pid, detail: 'o FORGE normal está aberto (trava do servidor viva)' });
  if (r.status !== 'migrated') fail(1, { status: r.status, error: r.error ?? null });
  let backup = null, warning = null;
  if (!keepSource) {
    const alvo = `${src}.copiado-para-dev-${stamp}`;
    try { fs.renameSync(src, alvo); backup = alvo; } // a cópia já está conferida: falhar aqui é só um aviso (o normal reabriria com os dados antigos até alguém renomear)
    catch (e) { warning = `a pasta original NÃO foi renomeada (${e?.message || e}); o FORGE normal ainda tem os dados antigos em ${src}`; }
  }
  out(0, { status: 'migrated', from: src, to: dst, backup, guardadaEm: aside, warning, skippedLinks: r.skippedLinks });
} catch (e) { fail(1, { status: 'error', error: e?.message || String(e) }); }
