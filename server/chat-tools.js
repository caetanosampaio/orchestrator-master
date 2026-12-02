// Modo chat (docs/chat-spec.md): o uso de ferramentas em linguagem comum, o que aparece no cartão de permissão e o diff dos arquivos. PURO (sem disco, sem rede).
// Nada daqui decide permissão: só traduz. O comando e o caminho de um PEDIDO nunca são resumidos nem mascarados; o que não cabe inteiro vira `canAllow: false`.
import { redact } from './conversations.js';

export const MAX_REVIEW = 20_000, MAX_SUBJECT = 8000, MAX_DETAIL = 4000, MAX_DIFF_LINES = 400, MAX_LINE = 400;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const s = (v) => (typeof v === 'string' ? v : '');
const one = (v, n = 120) => { const t = s(v).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** Só o nome do arquivo (o caminho completo não diz nada a quem não programa; ele aparece no cartão de permissão). */
const base = (p) => one(s(p).split(/[\\/]/).filter(Boolean).at(-1) ?? '', 80);

// [feito, fazendo, alvo(input)]
const TOOLS = {
  Read: ['Leu', 'Lendo', (i) => base(i.file_path)], NotebookRead: ['Leu', 'Lendo', (i) => base(i.notebook_path)],
  Write: ['Escreveu', 'Escrevendo', (i) => base(i.file_path)], Edit: ['Editou', 'Editando', (i) => base(i.file_path)], MultiEdit: ['Editou', 'Editando', (i) => base(i.file_path)], NotebookEdit: ['Editou', 'Editando', (i) => base(i.notebook_path)],
  Bash: ['Rodou um comando', 'Rodando um comando', (i) => one(i.description) || one(i.command)], PowerShell: ['Rodou um comando', 'Rodando um comando', (i) => one(i.description) || one(i.command)],
  BashOutput: ['Conferiu um comando', 'Conferindo um comando', () => ''], KillShell: ['Parou um comando', 'Parando um comando', () => ''], Monitor: ['Acompanhou um comando', 'Acompanhando um comando', (i) => one(i.description)],
  Glob: ['Procurou arquivos', 'Procurando arquivos', (i) => one(i.pattern, 60)], Grep: ['Procurou no projeto', 'Procurando no projeto', (i) => one(i.pattern, 60)], LS: ['Olhou uma pasta', 'Olhando uma pasta', (i) => base(i.path)],
  WebFetch: ['Abriu uma página', 'Abrindo uma página', (i) => one(i.url, 80)], WebSearch: ['Pesquisou na internet', 'Pesquisando na internet', (i) => one(i.query, 80)],
  Agent: ['Pediu ajuda a um assistente', 'Pedindo ajuda a um assistente', (i) => one(i.description, 80)], Task: ['Pediu ajuda a um assistente', 'Pedindo ajuda a um assistente', (i) => one(i.description, 80)],
  TodoWrite: ['Organizou as tarefas', 'Organizando as tarefas', () => ''], TaskCreate: ['Organizou as tarefas', 'Organizando as tarefas', () => ''], TaskUpdate: ['Organizou as tarefas', 'Organizando as tarefas', () => ''],
  AskUserQuestion: ['Perguntou a você', 'Perguntando a você', () => ''], ExitPlanMode: ['Apresentou um plano', 'Apresentando um plano', () => ''], EnterPlanMode: ['Começou a planejar', 'Começando a planejar', () => ''],
  Skill: ['Usou uma skill', 'Usando uma skill', (i) => one(i.skill, 60)], ToolSearch: ['Procurou uma ferramenta', 'Procurando uma ferramenta', () => ''],
};
const MCP = { send_task: ['Passou uma tarefa', 'Passando uma tarefa'], report_done: ['Entregou o resultado', 'Entregando o resultado'], list_panes: ['Consultou a equipe', 'Consultando a equipe'], list_tasks: ['Conferiu as tarefas', 'Conferindo as tarefas'], list_routes: ['Consultou quem faz cada tarefa', 'Consultando quem faz cada tarefa'], propose_mission: ['Propôs uma missão', 'Propondo uma missão'] };
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : null);
const mcpName = (name) => /^mcp__(.+?)__(.+)$/.exec(name);

/** { label (feito), doing (em curso), target } em linguagem comum. Ferramenta desconhecida nunca mostra o nome interno. */
export function describeTool(name, input) {
  const i = isObj(input) ? input : {}, t = own(TOOLS, s(name));
  if (t) { let target = ''; try { target = t[2](i); } catch { /* entrada inesperada: sem alvo */ } return { label: t[0], doing: t[1], target }; }
  const m = mcpName(s(name)), k = m ? own(MCP, m[2]) : null;
  if (k) return { label: k[0], doing: k[1], target: '' };
  if (m) return { label: 'Usou uma integração', doing: 'Usando uma integração', target: one(m[2].replace(/_/g, ' '), 60) };
  return { label: 'Usou uma ferramenta', doing: 'Usando uma ferramenta', target: '' };
}

const json = (v) => { try { return JSON.stringify(v, null, 2) ?? ''; } catch { return ''; } };
const cut = (t, n) => (t.length > n ? `${t.slice(0, n)}\n[…cortado]` : t);
const isShell = (n) => n === 'Bash' || n === 'PowerShell' || n === 'Monitor';

/**
 * O cartão de um pedido de permissão. `subject` é LITERAL (nunca redigido nem resumido): é o que o usuário está autorizando. `detail` é apoio: o que a IA diz que vai fazer, ou a mudança no arquivo.
 * `canAllow: false` = o assunto não cabe inteiro na tela: só dá para negar ou ver no terminal.
 */
export function permissionCard(name, input) {
  const i = isObj(input) ? input : {}, n = s(name), m = mcpName(n);
  let label, subject, detail = '', review = null; // review = o que vai ser ESCRITO: tem de caber inteiro na tela, senão não dá para aprovar por aqui
  if (isShell(n)) { label = 'Rodar um comando'; subject = s(i.command); detail = s(i.description) && `O agente diz: ${one(i.description, 300)}`; }
  else if (n === 'Write') { label = 'Criar ou substituir um arquivo'; subject = s(i.file_path); review = s(i.content); }
  else if (n === 'Edit' || n === 'MultiEdit' || n === 'NotebookEdit') { label = 'Alterar um arquivo'; subject = s(i.file_path) || s(i.notebook_path); review = editsOf(n, i).map((e) => `${pre('- ', e.old)}\n${pre('+ ', e.neu)}`).join('\n\n'); }
  else if (n === 'Read') { label = 'Ler um arquivo'; subject = s(i.file_path); }
  else if (n === 'WebFetch') { label = 'Abrir uma página da internet'; subject = s(i.url); }
  else if (n === 'WebSearch') { label = 'Pesquisar na internet'; subject = s(i.query); }
  else if (m) { label = `Usar a integração ${one(m[1].replace(/_/g, ' '), 40)}`; subject = `${m[2]}\n${json(i)}`; }
  else { label = `Usar a ferramenta ${one(n, 40) || 'desconhecida'}`; subject = json(i); }
  const extra = isShell(n) ? Object.entries(i).filter(([k]) => !['command', 'description', 'timeout', 'run_in_background'].includes(k)) : []; // campo que muda o que roda (ex.: desligar o isolamento) nunca fica escondido
  if (extra.length) subject += `\n\n${extra.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : json(v)}`).join('\n')}`;
  // Campos que mudam o efeito da escrita (trocar todas as ocorrências, apagar uma célula...) aparecem junto do conteúdo, nunca ficam escondidos.
  if (review !== null) { const more = Object.entries(i).filter(([k]) => !['file_path', 'notebook_path', 'content', 'old_string', 'new_string', 'new_source', 'edits'].includes(k)); if (more.length) review = `${more.map(([k, v]) => `${k}: ${typeof v === 'string' ? v : json(v)}`).join('\n')}\n\n${review}`; detail = cut(review, MAX_REVIEW); }
  const bigReview = review !== null && review.length > MAX_REVIEW;
  const big = subject.length > MAX_SUBJECT;
  return { label, subject: big ? subject.slice(0, MAX_SUBJECT) : subject, subjectTruncated: big || bigReview, ...(detail ? { detail } : {}), ...(review !== null ? { mustSee: true } : {}), canAllow: !big && !bigReview && subject.trim() !== '' };
}
const pre = (p, t) => s(t).split('\n').map((l) => p + l).join('\n');
const editsOf = (n, i) => (n === 'NotebookEdit' ? [{ old: '', neu: s(i.new_source) }] : Array.isArray(i.edits) ? i.edits.filter(isObj).map((e) => ({ old: s(e.old_string), neu: s(e.new_string) })) : [{ old: s(i.old_string), neu: s(i.new_string) }]);

/** Diff legível de Write/Edit: do `structuredPatch` que a CLI grava, ou montado da própria entrada. null para as demais. */
export function diffOf(name, input, result) {
  const n = s(name), i = isObj(input) ? input : {}; if (!['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(n)) return null;
  const lines = []; let added = 0, removed = 0, truncated = false;
  const push = (t, text) => { if (t === '+') added++; else if (t === '-') removed++; if (lines.length >= MAX_DIFF_LINES) { truncated = true; return; } lines.push({ t, s: text.length > MAX_LINE ? `${text.slice(0, MAX_LINE)}…` : text }); };
  const patch = Array.isArray(result?.structuredPatch) ? result.structuredPatch.filter((h) => isObj(h) && Array.isArray(h.lines)) : [];
  const create = n === 'Write' && !patch.length;
  if (patch.length) for (const h of patch) for (const l of h.lines) { if (typeof l !== 'string') continue; const t = l[0] === '+' || l[0] === '-' ? l[0] : ' '; push(t, l.slice(1)); }
  else if (n === 'Write') for (const l of s(i.content).replace(/\n$/, '').split('\n')) push('+', l);
  else for (const e of editsOf(n, i)) { if (e.old) for (const l of e.old.split('\n')) push('-', l); if (e.neu) for (const l of e.neu.split('\n')) push('+', l); }
  return { path: s(i.file_path) || s(i.notebook_path), kind: create ? 'create' : 'edit', added, removed, lines, truncated };
}

/** Saída da ferramenta para quem quiser abrir o detalhe: sem ANSI, com o que parece segredo omitido, curta. */
export function resultText(content) {
  const raw = typeof content === 'string' ? content : Array.isArray(content) ? content.filter((b) => isObj(b) && b.type === 'text').map((b) => s(b.text)).join('\n') : '';
  const t = raw.slice(0, MAX_DETAIL * 3).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim();
  return cut(redact(t), MAX_DETAIL);
}
