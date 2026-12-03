// Configurações > Atualização: textos a partir do GET /api/update. PURO (sem React nem rede); testado em server/test/self-update.test.mjs.

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** "03/12/2026 14:20" (hora local); vazio se a data não vier. */
export function formatWhen(iso) {
  const d = new Date(typeof iso === 'string' ? iso : NaN);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export const shortCommit = (c) => (typeof c === 'string' && /^[0-9a-f]{7,40}$/i.test(c) ? c.slice(0, 7) : '');

/** Linha "instalada": data e commit do pacote em uso. */
export function installedText(running) {
  if (!running?.packaged) return 'Sem registro de montagem (pacote antigo ou rodando do código).';
  const parts = [formatWhen(running.builtAt), !running.dist && shortCommit(running.commit) && `commit ${shortCommit(running.commit)}`].filter(Boolean);
  return parts.join(' · ') || 'Sem data registrada.';
}

/** O que o código local tem a mais do que a versão instalada. */
export function changesText(local) {
  if (!local) return '';
  const bits = [];
  if (Number.isInteger(local.ahead) && local.ahead > 0) bits.push(plural(local.ahead, 'commit novo', 'commits novos'));
  if (Number.isInteger(local.dirty) && local.dirty > 0) bits.push(plural(local.dirty, 'arquivo não commitado', 'arquivos não commitados'));
  if (bits.length) return `${bits.join(' e ')} ainda não enviados.`;
  if (local.ahead === null || local.ahead === undefined) return local.changed ? 'Não dá para comparar com a versão instalada; o envio leva o código como está.' : 'Nada novo desde a versão instalada.';
  return 'Nada novo desde a versão instalada.';
}

/** A versão que o envio vai levar (sobe o último número; "versão grande" sobe o do meio). */
export function targetVersion(status, big) {
  const n = status?.next; if (!n) return null;
  return big ? n.big : n.patch;
}

/** Avisos da confirmação: o que o envio faz de verdade. */
export function confirmLines(status) {
  const lines = [
    'Monta o código desta máquina (não baixa nada) e o verifica antes de tocar nos apps.',
    'Instala no FORGE normal e no FORGE DEV. O FORGE normal é fechado e não reabre; o FORGE DEV é fechado e reaberto.',
    'Os terminais voltam pela restauração do workspace; missões em andamento esperam o Retomar.',
  ];
  const d = status?.local?.dirty;
  if (Number.isInteger(d) && d > 0) lines.push(`${plural(d, 'arquivo não commitado vai', 'arquivos não commitados vão')} junto.`);
  if (status?.next?.changed) lines.push('O número da versão é registrado no Git e enviado ao GitHub, junto com os commits ainda não enviados.');
  lines.push('A versão anterior fica guardada em "FORGE.prev" e "FORGE DEV.prev".');
  return lines;
}

/** Estado do último envio: { tone: 'run' | 'ok' | 'err' | null, text }. */
export function jobView(job) {
  switch (job?.state) {
    case 'running': return { tone: 'run', text: 'Atualizando… o FORGE vai fechar e abrir de novo sozinho.' };
    case 'done': return { tone: 'ok', text: job.to ? `Atualizado para a versão ${job.to} em ${formatWhen(job.startedAt)}.` : 'Atualização concluída.' };
    case 'error': return { tone: 'err', text: job.error || 'A atualização não foi concluída.' };
    case 'unknown': return { tone: 'err', text: job.error || 'A atualização terminou sem confirmar.' };
    default: return { tone: null, text: '' };
  }
}

/** Depois de subir o número: o que acontece com ele no Git (send-win.ps1: commit só da versão e push). */
export function commitHint(job) {
  if (!job?.to || !job.from || job.to === job.from || (job.state !== 'done' && job.state !== 'running')) return '';
  return `O envio registra "chore: versão ${job.to}" no Git e manda ao GitHub. Se não conseguir, o aviso aparece no andamento.`;
}
