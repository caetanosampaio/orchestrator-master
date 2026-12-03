// Navegação da página de Configurações: grupos, seções, busca e nomes antigos. PURO (sem React). Cada seção é um componente em components/settings/ (o mapa fica em pages/Settings.jsx).
const item = (id, label, icon, hint, keywords = [], extra = {}) => Object.freeze({ id, label, icon, title: label, hint, keywords: Object.freeze(keywords), ...extra });
const group = (id, label, items) => Object.freeze({ id, label, items: Object.freeze(items) });

export const NAV = Object.freeze([
  group('ias', 'IAs e contas', [
    item('ias', 'Suas IAs', 'cpu', 'Os agentes que rodam nos terminais do FORGE e as outras IAs que podem vir.', ['claude', 'codex', 'provider', 'agentes', 'cli', 'instalado', 'login']),
    item('accounts', 'Contas', 'key', 'As contas de cada IA (Claude Code, Codex CLI): conecte, renomeie e desvincule.', ['login', 'claude', 'codex', 'entrar', 'assinatura']),
    item('ferreiro', 'Ferreiro', 'flame', 'O seu ferreiro: sobe de nível com os tokens que as suas IAs consomem e ganha roupa, joias e forja novas.', ['golem', 'nível', 'martelo', 'roupa', 'bichinho', 'pet', 'mascote', 'tokens', 'evolução', 'forja']),
  ]),
  group('times', 'Missões e times', [
    item('equipes', 'Times prontos', 'layers', 'Os times que aparecem no Cockpit vêm daqui: instale os prontos, edite e monte os seus.', ['squad', 'squads', 'equipes', 'times', 'modelo', 'esforço', 'predefinições', 'instalar'], { tag: 'Squads', own: true }), // `own`: a seção desenha o próprio cabeçalho (título, ação e as páginas de ver e editar)
    item('tarefas', 'Quem faz cada tarefa', 'route', 'Para cada tipo de tarefa, qual IA faz, com qual modelo, quanto ela pensa e com qual agente.', ['harness', 'roteamento', 'maestro', 'piloto', 'ajudantes', 'modelo', 'esforço', 'skills', 'agentes', 'tabela'], { tag: 'Harness', own: true }),
    item('skills', 'Skills', 'book', 'As instruções que cada papel do squad carrega ao abrir um terminal.', ['skill', 'papéis', 'loadout', 'instruções', 'mcp', 'protocolo', 'mapear', 'revisar'], { tag: 'Squad', own: true }),
    item('orquestracao', 'Orquestração', 'network', 'Como o Maestro envia tarefas aos outros terminais.', ['maestro', 'autônomo', 'aprovação']),
    item('worktrees', 'Workspaces e Worktrees', 'branch', 'As branches Git dos terminais isolados: estado, snapshot e limpeza.', ['git', 'branch', 'isolado']),
  ]),
  group('app', 'App e computador', [
    item('perfil', 'Perfil', 'user', 'O nome que aparece na barra lateral. Fica salvo só neste computador.', ['nome', 'conta']),
    item('geral', 'Preferências gerais', 'sliders', 'Como os novos terminais são abertos.', ['isolar', 'worktree']),
    item('visualizacao', 'Visualização', 'grid', 'Como os terminais do workspace aberto são organizados na tela.', ['grade', 'colunas', 'linhas', 'foco', 'layout']),
    item('aparencia', 'Aparência', 'sun', 'Tema, animações e a fonte dos terminais.', ['tema', 'animações', 'fonte', 'movimento', 'claro', 'escuro', 'preto', 'branco', 'anoitecer', 'bigorna', 'obsidiana', 'marfim', 'crepúsculo', 'brasa', 'musgo', 'pergaminho']),
    item('arquivos', 'Arquivos', 'folderOpen', 'Os workspaces: as pastas de projeto onde os agentes trabalham.', ['pasta', 'projeto', 'workspace']),
    item('git', 'Git', 'branch', 'O Git deste computador e o nome e e-mail que assinam os commits.', ['git', 'github', 'commit', 'email', 'instalar']),
    item('atualizacao', 'Atualização', 'refresh', 'A versão em uso e o botão que monta o código desta máquina e instala no FORGE normal e no FORGE DEV.', ['versão', 'atualizar', 'enviar', 'instalar', 'commit', 'update']),
  ]),
]);

export const DEFAULT_TAB = 'perfil';
/** Nomes antigos de seções que foram reunidas em outras (o link continua levando ao lugar certo). */
export const ALIASES = Object.freeze({ cli: 'ias', providers: 'ias', mascotes: 'ferreiro', bichinho: 'ferreiro', golem: 'ferreiro' }); // links antigos: a seção Mascotes virou o Bichinho, o Golem e depois o Ferreiro
export const flatItems = () => NAV.flatMap((g) => g.items);
export const itemById = (id) => flatItems().find((x) => x.id === id) ?? null;
/** Seção válida para um id qualquer: nome antigo vira o novo; desconhecido (ou algo que não é texto) cai em `fallback`. */
export const resolveTab = (id, fallback = DEFAULT_TAB) => { const k = typeof id === 'string' ? (ALIASES[id] ?? id) : null; return k && itemById(k) ? k : fallback; };

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
/** Grupos com só as seções que combinam com a busca (nome, título, descrição ou palavras-chave; sem diferenciar maiúsculas nem acentos). Busca vazia = tudo. Grupo sem resultado some. */
export function filterNav(query) {
  const q = fold(query).trim(); if (!q) return NAV;
  return NAV.map((g) => ({ ...g, items: g.items.filter((it) => [it.label, it.hint, ...it.keywords].some((t) => fold(t).includes(q))) })).filter((g) => g.items.length);
}
