// Tabela de rotas de fábrica do FORGE (a mesma do site antigo, _old/index.html): 16 tipos de tarefa em 5 grupos, cada um com
// quem faz (papel), IA:modelo, esforço e skills. É o padrão; no app, cada linha é editável.

export const MODELS = [
  { id: 'claude:opus', name: 'Opus', cli: 'Claude Code', ai: 'claude' },
  { id: 'claude:sonnet', name: 'Sonnet', cli: 'Claude Code', ai: 'claude' },
  { id: 'claude:haiku', name: 'Haiku', cli: 'Claude Code', ai: 'claude' },
  // O Codex não tem modelo fixo na tabela: usa o modelo da conta (server/harness.js, model: null).
  { id: 'codex:conta', name: 'Modelo da conta', cli: 'Codex CLI', ai: 'codex' },
];

export const EFFORTS = { low: ['Baixo', 1], medium: ['Médio', 2], high: ['Alto', 3], xhigh: ['Muito alto', 4], max: ['Máximo', 5] };
export const ROLES = { builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' };

const t = (id, label, to, role, effort, skills) => ({ id, label, to, role, effort, skills });
export const GROUPS = [
  { name: 'Desenvolvimento', tasks: [
    t('fix-bug', 'Consertar um defeito', 'claude:sonnet', 'builder', 'medium', ['implementar-em-passos-pequenos', 'relato-de-conclusao']),
    t('new-feature', 'Fazer uma parte nova', 'claude:sonnet', 'builder', 'medium', ['implementar-em-passos-pequenos', 'relato-de-conclusao']),
    t('tools', 'Ferramentas e scripts', 'codex:conta', 'builder', 'medium', ['implementar-em-passos-pequenos']),
    t('release', 'Publicar uma versão', 'claude:sonnet', 'builder', 'high', ['relato-de-conclusao']),
    t('review-code', 'Revisar o trabalho de outro', 'claude:sonnet', 'reviewer', 'medium', ['revisar-alteracoes', 'relato-de-conclusao']),
  ] },
  { name: 'Investigação', tasks: [
    t('map-code', 'Entender um código', 'claude:haiku', 'scout', 'medium', ['mapear-codigo']),
    t('find-cause', 'Achar a causa de um erro', 'claude:opus', 'scout', 'high', ['mapear-codigo', 'relato-de-conclusao']),
    t('map-risks', 'Mapear os riscos de uma mudança', 'claude:sonnet', 'scout', 'medium', ['mapear-codigo']),
  ] },
  { name: 'Testes e segurança', tasks: [
    t('write-tests', 'Escrever testes', 'codex:conta', 'builder', 'medium', ['implementar-em-passos-pequenos']),
    t('security', 'Revisar a segurança', 'claude:opus', 'reviewer', 'max', ['revisar-alteracoes', 'relato-de-conclusao']),
  ] },
  { name: 'Páginas e design', tasks: [
    t('make-page', 'Fazer uma página', 'codex:conta', 'builder', 'medium', ['implementar-em-passos-pequenos']),
    t('copy-page', 'Copiar uma página que já existe', 'claude:sonnet', 'builder', 'medium', ['implementar-em-passos-pequenos']),
    t('copy-style', 'Tirar o estilo de um site', 'claude:opus', 'scout', 'high', ['mapear-codigo']),
  ] },
  { name: 'Texto', tasks: [
    t('review-text', 'Revisar um texto', 'claude:haiku', 'reviewer', 'low', []),
    t('write-text', 'Escrever', 'claude:sonnet', 'builder', 'medium', ['relato-de-conclusao']),
    t('docs', 'Documentar', 'claude:haiku', 'builder', 'low', []),
  ] },
];

/** Lista plana, com o grupo de cada tarefa (ordem da tabela). */
export const TASKS = GROUPS.flatMap((g) => g.tasks.map((x) => ({ ...x, group: g.name })));
/** Quantas tarefas cada modelo recebe no padrão. */
export const COUNT = Object.fromEntries(MODELS.map((m) => [m.id, TASKS.filter((x) => x.to === m.id).length]));
