// Anexos do campo de mensagem do chat: logica pura, sem React nem DOM.
import { dropText } from './forge-shell.js';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.avif', '.heic', '.heif', '.ico', '.tif', '.tiff']);

/** Diz se o caminho aponta para uma imagem pela extensao. */
export function isImagePath(filePath) {
  const s = String(filePath ?? '').trim().toLowerCase();
  const dot = s.lastIndexOf('.');
  if (dot < 0) return false;
  const slash = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  if (dot < slash) return false;
  return IMAGE_EXTS.has(s.slice(dot));
}

/** Nome curto do arquivo (ultima parte do caminho). */
export function attachmentName(filePath) {
  const parts = String(filePath ?? '').trim().split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) || String(filePath ?? '').trim();
}

/** Converte um caminho local em item de anexo padronizado. */
export function toAttachment(filePath, fallbackName = '') {
  const p = String(filePath ?? '').trim();
  if (!p) return null;
  return { path: p, name: attachmentName(p) || String(fallbackName || p), kind: isImagePath(p) ? 'image' : 'file' };
}

/** Extrai anexos com caminho real a partir dos arquivos escolhidos no seletor ou soltos no painel. */
export function extractAttachments(files, desk = null) {
  const hasDesktop = typeof desk?.pathForFile === 'function';
  const items = [];
  const seen = new Set();
  let missingPathCount = 0;

  for (const f of Array.from(files ?? [])) {
    if (!f) continue;
    const raw = (hasDesktop ? desk.pathForFile(f) : '') || (typeof f.path === 'string' ? f.path : '');
    const item = toAttachment(raw, f.name);
    if (!item) { missingPathCount++; continue; }
    if (seen.has(item.path)) continue;
    seen.add(item.path);
    items.push(item);
  }
  return { items, missingPathCount, hasDesktop };
}

/** Junta novos anexos a lista atual sem repetir caminhos. */
export function mergeAttachments(current, incoming) {
  const base = Array.isArray(current) ? current : [];
  const next = [];
  const seen = new Set();
  for (const item of [...base, ...(Array.isArray(incoming) ? incoming : [])]) {
    const att = item && typeof item === 'object' ? toAttachment(item.path, item.name) : null;
    if (!att || seen.has(att.path)) continue;
    seen.add(att.path);
    next.push(att);
  }
  return next;
}

/** Remove um anexo pelo caminho. */
export function removeAttachment(current, targetPath) {
  return (Array.isArray(current) ? current : []).filter((item) => item?.path !== targetPath);
}

/** Mensagem amigavel em portugues quando algum arquivo selecionado nao entrega o caminho. */
export function attachmentsError({ missingPathCount = 0, hasDesktop = false, addedCount = 0 } = {}) {
  if (!missingPathCount) return '';
  if (addedCount === 0) {
    return hasDesktop
      ? 'Não foi possível ler o caminho do arquivo selecionado.'
      : 'Anexar arquivos pelo caminho funciona no app desktop do FORGE (o navegador não revela o caminho).';
  }
  return hasDesktop
    ? 'Alguns arquivos não puderam ser lidos pelo caminho.'
    : 'Alguns arquivos ficaram sem caminho no navegador.';
}

/**
 * Monta o texto entregue ao agente no mesmo formato do arrastar-e-soltar (caminhos citados por dropText).
 * Se nao houver texto digitado e o caminho comecar com prefixo de comando da CLI (ex.: '/' no macOS/Linux),
 * prefixa com "Anexo: " para nao acionar o bloqueio de comando.
 */
export function composeAttachmentMessage(text, attachments, platform = 'darwin') {
  const paths = (Array.isArray(attachments) ? attachments : []).map((a) => a?.path).filter(Boolean);
  const pathsText = dropText(paths, platform).trim();
  const raw = typeof text === 'string' ? text : '';
  const body = raw.trim();
  if (!pathsText) return raw;
  if (!body) return /^[!/#&]/.test(pathsText) ? `Anexo: ${pathsText}` : pathsText;
  return `${body} ${pathsText}`;
}
