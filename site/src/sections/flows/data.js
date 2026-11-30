/**
 * Exemplos de fluxo da demonstração (porte do site antigo). Espelham o formato real de server/flows.js: etapas com papel, IA, modelo
 * e esforço, dependências (`deps`), limite de paralelo (`par`) e `cont` = continua no terminal de outra etapa (continueFrom).
 * `dur` = segundos simulados; `wait` = o agente pede permissão no meio da etapa (a etapa fica "aguardando você").
 */
export const PROV = { claude: 'Claude Code', codex: 'Codex CLI' };
export const MODELS = { fable: 'Fable', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', conta: 'modelo da conta' };
export const EFFORTS = { low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' };
export const ROLE = { maestro: 'Maestro', builder: 'Construtor', reviewer: 'Revisor', scout: 'Batedor' };
export const MAX_PARALLEL = 4;

export const FLOWS = {
  feature: {
    tab: 'Funcionalidade com testes', icon: 'flow',
    goal: 'Adicionar cupom de desconto no checkout, com testes e revisão de segurança.', par: 2,
    done: '4 etapas · 2 IAs · 14 testes · 0 bloqueadores',
    steps: [
      { id: 's1', title: 'Mapear regras de preço', role: 'scout', prov: 'claude', model: 'haiku', effort: 'medium', deps: [], dur: 3.2, log: ['Buscando "price|total" em src/', 'Lendo src/checkout/total.js', '3 casos de borda mapeados'] },
      { id: 's2', title: 'Implementar o cupom', role: 'builder', prov: 'claude', model: 'sonnet', effort: 'medium', deps: ['s1'], dur: 6, wait: { at: 0.55, text: 'permitir "npm test"?', ok: 'permitido por você' }, log: ['Criando src/checkout/coupon.js', 'Editando src/checkout/total.js', '$ npm test', '9 passando · commit na a1'] },
      { id: 's3', title: 'Escrever os testes', role: 'builder', prov: 'codex', model: 'conta', effort: 'medium', deps: ['s1'], dur: 4.6, log: ['Lendo src/checkout/coupon.js', 'Criando test/coupon.test.mjs', '$ npm test -- coupon', '5 passando · commit na a2'] },
      { id: 's4', title: 'Revisar a segurança', role: 'reviewer', prov: 'claude', model: 'opus', effort: 'max', deps: ['s2', 's3'], dur: 4, log: ['git diff main...a1 a2', 'Conferindo o limite de uso', '0 bloqueadores · 1 sugestão'] },
    ],
  },
  audit: {
    tab: 'Auditoria com duas IAs', icon: 'approve',
    goal: 'Auditar o pull request #42 antes do merge, com duas revisões independentes.', par: 3,
    done: '5 etapas · 3 em paralelo · 1 achado confirmado pelas duas IAs',
    steps: [
      { id: 's1', title: 'Mapear o que mudou', role: 'scout', prov: 'codex', model: 'conta', effort: 'medium', deps: [], dur: 3, log: ['git diff --stat main...pr-42', '12 arquivos · 3 áreas de risco', 'mapa entregue'] },
      { id: 's2', title: 'Revisão do Claude', role: 'reviewer', prov: 'claude', model: 'opus', effort: 'max', deps: ['s1'], dur: 5.2, log: ['Lendo src/auth/session.js', 'Conferindo a validação da entrada', '2 achados · 1 alto'] },
      { id: 's3', title: 'Revisão do Codex', role: 'reviewer', prov: 'codex', model: 'conta', effort: 'high', deps: ['s1'], dur: 4.6, wait: { at: 0.4, text: 'on-request: ler .env.example?', ok: 'permitido por você' }, log: ['Lendo src/auth/', 'Procurando regressões', '2 achados · 1 em comum'] },
      { id: 's4', title: 'Mapear os riscos', role: 'scout', prov: 'claude', model: 'sonnet', effort: 'medium', deps: ['s1'], dur: 3.6, log: ['Procurando usos de session()', '4 chamadores afetados', 'riscos entregues'] },
      { id: 's5', title: 'Consolidar os achados', role: 'reviewer', prov: 'claude', model: 'sonnet', effort: 'medium', deps: ['s2', 's3', 's4'], dur: 3, log: ['Cruzando as duas revisões', 'achado das duas IAs pesa mais', 'relatório com arquivo e linha'] },
    ],
  },
  bug: {
    tab: 'Bug pela causa', icon: 'bug',
    goal: 'O total do checkout erra por um centavo com cupom de 15%.', par: 1,
    done: '4 etapas em sequência · a etapa s3 continuou no terminal da s2',
    steps: [
      { id: 's1', title: 'Reproduzir e isolar a causa', role: 'scout', prov: 'claude', model: 'opus', effort: 'high', deps: [], dur: 4, log: ['Reproduzindo com cupom de 15%', 'Hipótese: arredondamento duplo', 'causa: src/money.js:42'] },
      { id: 's2', title: 'Teste que falha e correção', role: 'builder', prov: 'claude', model: 'sonnet', effort: 'medium', deps: ['s1'], dur: 4.4, wait: { at: 0.5, text: 'permitir editar money.js?', ok: 'permitido por você' }, log: ['Criando test/rounding.test.mjs', 'o teste falha, como esperado', 'Corrigindo src/money.js:42', 'o teste passa'] },
      { id: 's3', title: 'Rodar a suíte inteira', role: 'builder', prov: 'claude', model: 'sonnet', effort: 'medium', deps: ['s2'], cont: 's2', dur: 3, log: ['$ npm test', '128 passando · 0 falhando', 'commit na branch do construtor'] },
      { id: 's4', title: 'Conferir a causa e os vizinhos', role: 'reviewer', prov: 'claude', model: 'opus', effort: 'high', deps: ['s3'], dur: 3.4, log: ['Lendo o diff', 'Procurando o mesmo erro em tax.js', 'causa resolvida · 0 bloqueadores'] },
    ],
  },
};
export const FLOW_KEYS = Object.keys(FLOWS);

/** Colunas do grafo: a fase de cada etapa é 1 + a maior fase das dependências. A última coluna é a entrega. */
export function phasesOf(flow) {
  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  const depth = new Map();
  const dep = (s) => {
    if (!depth.has(s.id)) depth.set(s.id, s.deps.length ? 1 + Math.max(...s.deps.map((x) => dep(byId.get(x)))) : 0);
    return depth.get(s.id);
  };
  flow.steps.forEach(dep);
  const n = Math.max(...depth.values()) + 1;
  const cols = Array.from({ length: n }, () => []);
  for (const s of flow.steps) cols[depth.get(s.id)].push(s);
  return cols;
}

/** Arestas: dependências + ligação das etapas finais à entrega. */
export function edgesOf(flow) {
  const out = [];
  for (const s of flow.steps) for (const d of s.deps) out.push({ from: d, to: s.id, cont: s.cont === d });
  const isDep = new Set(flow.steps.flatMap((s) => s.deps));
  for (const s of flow.steps) if (!isDep.has(s.id)) out.push({ from: s.id, to: 'delivery', cont: false });
  return out;
}
