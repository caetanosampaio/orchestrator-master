// Os 16 tipos de tarefa e as rotas de fábrica: copiados de server/harness.js (TASK_TYPES e PILOT_DEFAULT). Só leitura: o site não importa o servidor.
const M = { claude: { sonnet: 'Sonnet', opus: 'Opus', haiku: 'Haiku' }, codex: { null: 'automático' } };
const B = ['implementar-em-passos-pequenos', 'relato-de-conclusao'], R = ['revisar-alteracoes', 'relato-de-conclusao'], P = ['mapear-codigo', 'relato-de-conclusao'];
const row = (id, label, group, role, provider, model, effort, skills = []) => ({ id, label, group, role, provider, model, effort, skills, modelLabel: M[provider][String(model)] });
export const TASK_LIST = [
  row('fix-bug', 'Consertar um defeito', 'Desenvolvimento', 'builder', 'claude', 'sonnet', 'medium', B),
  row('new-feature', 'Fazer uma parte nova', 'Desenvolvimento', 'builder', 'claude', 'sonnet', 'medium', B),
  row('tools', 'Ferramentas e scripts', 'Desenvolvimento', 'builder', 'codex', null, 'medium', ['implementar-em-passos-pequenos']),
  row('release', 'Publicar uma versão', 'Desenvolvimento', 'builder', 'claude', 'sonnet', 'high', ['relato-de-conclusao']),
  row('review-code', 'Revisar o trabalho de outro', 'Desenvolvimento', 'reviewer', 'claude', 'sonnet', 'medium', R),
  row('map-code', 'Entender um código', 'Investigação', 'scout', 'claude', 'haiku', 'medium', ['mapear-codigo']),
  row('find-cause', 'Achar a causa de um erro', 'Investigação', 'scout', 'claude', 'opus', 'high', P),
  row('map-risks', 'Mapear os riscos de uma mudança', 'Investigação', 'scout', 'claude', 'sonnet', 'medium', ['mapear-codigo']),
  row('write-tests', 'Escrever testes', 'Testes e segurança', 'builder', 'codex', null, 'medium', ['implementar-em-passos-pequenos']),
  row('security', 'Revisar a segurança', 'Testes e segurança', 'reviewer', 'claude', 'opus', 'max', R),
  row('make-page', 'Fazer uma página', 'Páginas e design', 'builder', 'codex', null, 'medium', ['implementar-em-passos-pequenos']),
  row('copy-page', 'Copiar uma página que já existe', 'Páginas e design', 'builder', 'claude', 'sonnet', 'medium', ['implementar-em-passos-pequenos']),
  row('copy-style', 'Tirar o estilo de um site', 'Páginas e design', 'scout', 'claude', 'opus', 'high', ['mapear-codigo']),
  row('review-text', 'Revisar um texto', 'Texto', 'reviewer', 'claude', 'haiku', 'low', []),
  row('write-text', 'Escrever', 'Texto', 'builder', 'claude', 'sonnet', 'medium', ['relato-de-conclusao']),
  row('docs', 'Documentar', 'Texto', 'builder', 'claude', 'haiku', 'low', []),
];
export const TASKS = Object.fromEntries(TASK_LIST.map((t) => [t.id, t]));
export const GROUPS = [...new Set(TASK_LIST.map((t) => t.group))];
export const PILOT = { provider: 'claude', modelLabel: 'Opus', effort: 'high' };
