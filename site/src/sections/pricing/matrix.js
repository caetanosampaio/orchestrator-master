// Matriz "Compare os planos" (a mesma do site antigo, _old/index.html). Colunas: Grátis, Pro, Equipes.
// Valor `true` = incluído, `false` = não incluído; texto = como está incluído.

export const MATRIX = [
  { cat: 'Agentes e IAs', icon: 'users', rows: [
    { t: 'Assinaturas de IA (BYO)', d: 'Claude Code, Codex CLI, Gemini, Cursor, Copilot, Grok e outras: mais de 8 IAs compatíveis', v: [true, true, true] },
    { t: 'Terminais em paralelo', d: 'PTY real, com estado de cada agente', v: ['até 4', 'até 50', 'até 50 por pessoa'] },
    { t: 'Workspaces', d: 'um por projeto, com layout salvo', v: ['1', 'ilimitados', 'ilimitados'] },
    { t: 'Multi-conta por IA', d: 'pessoal e trabalho, com conta padrão', v: [false, true, true] },
  ] },
  { cat: 'Orquestração', icon: 'route', rows: [
    { t: 'Maestro via MCP', d: 'list_panes, send_task, list_tasks e report_done', v: [true, true, true] },
    { t: 'Aprovação por tarefa', d: 'com token de sessão a cada abertura do app', v: [true, true, true] },
    { t: 'Modo autônomo', d: 'sem aprovação por tarefa, ligado por você nas Configurações', v: [false, true, true] },
    { t: 'Missões em etapas', d: 'dependências, paralelo isolado, verificação, agenda e briefing com o Planejador', v: [false, '12 etapas · 4 em paralelo', '12 etapas · 4 em paralelo'] },
  ] },
  { cat: 'Harness, skills e times', icon: 'layers', rows: [
    { t: 'Harness de roteamento', d: '16 tipos de tarefa com IA, modelo, esforço e skills; piloto do Maestro', v: ['padrão de fábrica', 'editável', 'editável e compartilhado'] },
    { t: 'Agentes personalizados', d: 'instrução própria, usada pelo harness', v: [false, 'até 20', 'até 20, compartilhados'] },
    { t: 'Skills prontas e loadouts', d: 'skills e MCPs por papel, sem tocar no seu projeto', v: ['skills do papel', '17 skills prontas', '17 skills prontas'] },
    { t: 'Times prontos', d: 'Web, Backend, Full stack, Bugs, Pesquisa, Construção e Auditoria', v: ['Dupla, Squad e Squad de 6', '+ 7 times prontos e times seus', '+ times compartilhados'] },
    { t: 'Exportar e importar o harness', d: 'leve as suas rotas e agentes para outra máquina', v: [false, true, true] },
  ] },
  { cat: 'Código e Git', icon: 'branch', rows: [
    { t: 'Worktrees isolados', d: 'por agente ou por equipe, com checagem de conflitos', v: [true, true, true] },
    { t: 'Revisão por outro agente', d: 'com outro contexto e, se quiser, outra IA', v: [true, true, true] },
    { t: 'Relatório de entrega', d: 'branches, testes, revisão e consumo', v: [false, true, true] },
  ] },
  { cat: 'Visibilidade', icon: 'chart', rows: [
    { t: 'Estado em tempo real', d: 'executando, aguardando você, concluído, falha', v: [true, true, true] },
    { t: 'Limites das assinaturas', d: 'janela de 5 h e semana, na barra de status', v: [true, true, true] },
    { t: 'Telemetria de tokens e custo', d: 'por agente, com a sua tabela de preços', v: [false, true, true] },
    { t: 'Sessões', d: 'histórico e retomada da equipe ao reabrir', v: ['retomar', 'retomar e bifurcar', 'retomar e bifurcar'] },
    { t: 'Painel Live', d: 'preview do servidor local ao lado dos terminais', v: [false, true, true] },
  ] },
  { cat: 'Conta', icon: 'key', rows: [
    { t: 'Gestão de assentos', d: 'adicione e remova pessoas', v: [false, false, true] },
    { t: 'Faturamento', d: 'cobrança em reais', v: [false, 'individual', 'único para a empresa'] },
  ] },
];
