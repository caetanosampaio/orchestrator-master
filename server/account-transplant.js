// Leva a transcrição de uma sessão do Claude Code da pasta de UMA conta para a pasta de OUTRA, para a MESMA conversa ser retomada (--resume) na conta nova
// (troca de conta quando a atual bateu o limite: terminals.switchAccount). O Claude Code guarda `<pasta da conta>/projects/<cwd codificado>/<sessão>.jsonl`; o nome da subpasta
// depende só do diretório de trabalho, então é o MESMO nas duas contas.
// Segurança: as duas pastas vêm de accounts.js (nunca do cliente); o id da sessão é UUID; só se lê um arquivo comum (lstat: link simbólico nunca é seguido, nem na origem nem no destino);
// a subpasta é um nome simples; cópia por arquivo temporário com nome aleatório (flag wx) e rename; teto de tamanho. Credenciais nunca são tocadas: só o `.jsonl` da conversa.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MAX_TRANSCRIPT_BYTES = 512 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_NAME = /^[^\\/:*?"<>|\x00-\x1f]+$/; // eslint-disable-line no-control-regex

/** Pasta do Claude da conta do computador (a mesma regra de conversations.js): CLAUDE_CONFIG_DIR ou ~/.claude. */
export const machineClaudeDir = (env = process.env) => (typeof env?.CLAUDE_CONFIG_DIR === 'string' && env.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR : path.join(os.homedir(), '.claude'));

const fail = (code, error) => ({ ok: false, code, error });
const regular = (f) => { try { const st = fs.lstatSync(f); return st.isFile() ? st : null; } catch { return null; } };

/**
 * Copia `<from>/projects/<x>/<sessionId>.jsonl` para `<to>/projects/<x>/<sessionId>.jsonl`. `from` e `to` são as pastas EFETIVAS das contas (a do computador já resolvida).
 * Se o destino já existe (troca de ida e volta), a origem vence: foi onde a conversa continuou. Assíncrona (a cópia não trava o servidor). Nunca lança: { ok:true, bytes, created, dest } ou { ok:false, code, error }.
 */
export async function transplantTranscript({ sessionId, from, to } = {}) {
  try {
    if (!UUID_RE.test(String(sessionId))) return fail('invalid_session', 'Identificador de sessão inválido.');
    if (typeof from !== 'string' || typeof to !== 'string' || !from || !to) return fail('invalid_dir', 'Pasta de conta inválida.');
    if (path.resolve(from) === path.resolve(to)) return fail('same_dir', 'A conta de origem e a de destino usam a mesma pasta.');
    const fromProjects = path.join(from, 'projects');
    let src = null, name = null;
    for (const d of fs.readdirSync(fromProjects, { withFileTypes: true })) {
      if (!d.isDirectory() || !SAFE_NAME.test(d.name)) continue; // d.isDirectory() é falso para link simbólico (withFileTypes não o segue)
      const f = path.join(fromProjects, d.name, `${String(sessionId).toLowerCase()}.jsonl`), f2 = path.join(fromProjects, d.name, `${sessionId}.jsonl`);
      const hit = [f, f2].find((x) => regular(x));
      if (hit) { src = hit; name = d.name; break; }
    }
    if (!src) return fail('transcript_missing', 'A transcrição da conversa não foi encontrada na conta de origem.');
    const st = regular(src); if (!st) return fail('transcript_missing', 'A transcrição da conversa não foi encontrada na conta de origem.');
    if (st.size > MAX_TRANSCRIPT_BYTES) return fail('transcript_too_big', 'A transcrição é grande demais para ser levada para a outra conta.');
    const toProjects = path.join(to, 'projects'), destDir = path.join(toProjects, name);
    for (const d of [to, toProjects, destDir]) { // cria o que falta; link simbólico no caminho = recusa (nunca se escreve através dele)
      const e = fs.lstatSync(d, { throwIfNoEntry: false });
      if (e) { if (!e.isDirectory()) return fail('dest_unsafe', 'A pasta da conta de destino não é uma pasta comum.'); }
      else fs.mkdirSync(d, { mode: 0o700 });
    }
    const dest = path.join(destDir, `${String(sessionId).toLowerCase()}.jsonl`);
    const existing = fs.lstatSync(dest, { throwIfNoEntry: false });
    if (existing && !existing.isFile()) return fail('dest_unsafe', 'O destino da transcrição não é um arquivo comum.');
    const tmp = `${dest}.${randomBytes(6).toString('hex')}.tmp`;
    try { await fs.promises.copyFile(src, tmp, fs.constants.COPYFILE_EXCL); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, dest); }
    catch (e) { try { fs.rmSync(tmp, { force: true }); } catch { /* resíduo inofensivo */ } throw e; }
    return { ok: true, bytes: st.size, created: !existing, dest };
  } catch (e) {
    return fail('copy_failed', `Não foi possível levar a conversa para a outra conta (${e?.code ?? 'erro'}).`);
  }
}
