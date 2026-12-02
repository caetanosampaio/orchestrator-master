// Permissões da IA em cada terminal (escolha do usuário, por terminal ou como padrão do workspace). Lista FECHADA de modos e, por provedor, flags FIXAS: nada do cliente vira argumento.
// `bypass` (acesso total) é opt-in: só pela interface com token de sessão, com confirmação explícita, e fica na trilha de atividade. Nunca é o padrão do produto.
// Compatível com o que já existia: sem escolha vale `default`, que não acrescenta nenhuma flag (o comportamento de sempre de cada IA).
export const PERMISSIONS = Object.freeze(['default', 'ask', 'edits', 'auto', 'plan', 'bypass']);
export const isPermission = (v) => PERMISSIONS.includes(v);
/** Modos que a IA oferece DE FATO (providers/*.js: permissionModes). `default` vale para todas. */
export const modesOf = (prov) => ['default', ...PERMISSIONS.filter((m) => m !== 'default' && Array.isArray(prov?.permissionModes) && prov.permissionModes.includes(m))];
export const supports = (prov, mode) => modesOf(prov).includes(mode);
/** Padrão gravado no workspace, lido de forma tolerante (banco antigo ou editado volta ao padrão). */
export const permissionOf = (ws) => (isPermission(ws?.permission) ? ws.permission : 'default');

export const BYPASS_NEEDS_APP = 'O acesso total só pode ser ligado pelo aplicativo do FORGE: com o servidor aberto num navegador, outro programa do computador conseguiria ligá-lo sozinho.';
export const BYPASS_NEEDS_ACK = 'Confirme o acesso total: a IA vai rodar comandos e alterar arquivos sem pedir permissão.';

/**
 * Permissão de um terminal novo. `asked` = o que veio do pedido (undefined/null = usar o padrão do workspace). Devolve { permission, warning? } ou { error, status, code }.
 * Padrão do workspace que a IA não oferece (ou bypass fora do app) cai em `default` com aviso: um padrão nunca impede de abrir. Já um pedido EXPLÍCITO que não dá para atender é recusado.
 */
export function resolvePermission({ asked, ack = false, ws, prov, forced = false, allowBypass = () => false }) {
  if (forced) return { permission: 'default' }; // missão e planejador têm as próprias regras
  const explicit = asked !== undefined && asked !== null;
  if (explicit && !isPermission(asked)) return { status: 400, code: 'permission_invalid', error: `permission deve ser um destes: ${PERMISSIONS.join(', ')}.` };
  const want = explicit ? asked : permissionOf(ws);
  if (!supports(prov, want)) return explicit ? { status: 409, code: 'permission_unsupported', error: `${prov.label} não oferece esse modo de permissão.` } : { permission: 'default', warning: `${prov.label} não oferece o modo de permissão deste workspace; este terminal abriu no padrão da IA.` };
  if (want !== 'bypass') return { permission: want };
  if (!allowBypass()) return explicit ? { status: 403, code: 'bypass_unavailable', error: BYPASS_NEEDS_APP } : { permission: 'default', warning: `${BYPASS_NEEDS_APP} Este terminal abriu no padrão da IA.` };
  if (explicit && ack !== true) return { status: 409, code: 'bypass_ack', error: BYPASS_NEEDS_ACK };
  return { permission: 'bypass', source: explicit ? 'escolha do usuário neste terminal' : 'padrão do workspace' };
}
