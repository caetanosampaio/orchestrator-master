// Preferências visuais e de navegação da interface (db.settings.ui): a fonte principal é o servidor, para sobreviver à troca de porta do Electron (o localStorage
// é por origem, e a origem inclui a porta). O navegador guarda só um cache. NÃO inclui layout da grade de terminais (etapa própria).
import * as store from './store.js';
import { now } from './store.js';

export const FONT_RANGE = Object.freeze({ min: 11, max: 18 });
export const MAX_NAME = 40;
export const MAX_EXPANDED = 200;
export const DEFAULT_UI = Object.freeze({ name: '', isolate: false, role: 'builder', provider: 'claude', providerChosen: false, view: null, autoRestore: true, liveAutoOpen: true, forgeDelegation: true, fontSize: 13, motion: 'auto', theme: 'marfim', setupDone: false, aiPrepUser: '', sidebarCollapsed: false, expandedWorkspaces: {} });
export const UI_VIEWS = Object.freeze(['chat', 'terminal', 'ask']); // modo em que os workspaces abrem; `ask` = perguntar em cada um; null = ainda não escolheu (a tela inicial pergunta)
export const THEME_IDS = Object.freeze(['marfim', 'bigorna', 'obsidiana', 'crepusculo', 'brasa', 'musgo', 'pergaminho', 'ascii']); // os mesmos de client/src/themes.js (há teste de paridade). 'marfim' (claro) é o padrão: só vale para quem não tem tema salvo; o tema já gravado no banco nunca é trocado
const KEYS = Object.keys(DEFAULT_UI);
const AI_PREP_USER_RE = /^[A-Za-z0-9_-]{1,128}$/;
const ID_RE = /^(?!__proto__$)[A-Za-z0-9_-]{1,64}$/; // __proto__ fora: defesa em profundidade (hoje já não seria explorável)
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const cleanName = (s) => s.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();

/** Só os ids de workspaces que existem entram no mapa de expandidos (workspace removido sai sozinho). */
const pruneExpanded = (map, db) => {
  const ids = new Set((db.workspaces ?? []).map((w) => w.id)), out = {};
  for (const [k, v] of Object.entries(map)) if (ids.has(k) && typeof v === 'boolean') out[k] = v;
  return out;
};

/** Leitura TOLERANTE do que está no banco (banco antigo, editado à mão ou corrompido nunca derruba nada): campo inválido volta ao padrão. */
export function readUi(db) {
  const r = isObj(db.settings?.ui) ? db.settings.ui : {};
  const fs = Number(r.fontSize);
  const expanded = isObj(r.expandedWorkspaces) ? Object.fromEntries(Object.entries(r.expandedWorkspaces).filter(([k, v]) => ID_RE.test(k) && typeof v === 'boolean')) : {};
  return {
    name: typeof r.name === 'string' ? cleanName(r.name).slice(0, MAX_NAME) : DEFAULT_UI.name,
    isolate: r.isolate === true,
    role: typeof r.role === 'string' && /^[a-z]{1,20}$/.test(r.role) ? r.role : DEFAULT_UI.role,
    provider: typeof r.provider === 'string' && /^[a-z]{1,20}$/.test(r.provider) ? r.provider : DEFAULT_UI.provider,
    providerChosen: r.providerChosen === true, // escolhida no instalador ou no setup (não só o valor de fábrica)
    view: UI_VIEWS.includes(r.view) ? r.view : null,
    autoRestore: r.autoRestore === false ? false : true, // padrão LIGADO: só um valor explícito `false` desliga
    liveAutoOpen: r.liveAutoOpen === false ? false : true, // abrir o painel Live quando a equipe começa a trabalhar: padrão LIGADO, só `false` explícito desliga
    forgeDelegation: r.forgeDelegation === false ? false : true, // delegação nos times e tarefas pelos panes do FORGE (bloqueia subagentes da sessão): padrão LIGADO, só `false` explícito desliga
    fontSize: Number.isFinite(fs) ? Math.min(FONT_RANGE.max, Math.max(FONT_RANGE.min, Math.round(fs))) : DEFAULT_UI.fontSize,
    motion: r.motion === 'reduced' ? 'reduced' : 'auto',
    theme: THEME_IDS.includes(r.theme) ? r.theme : DEFAULT_UI.theme,
    setupDone: r.setupDone === true || (r.setupDone === undefined && (db.workspaces ?? []).length > 0), // setup animado do 1º uso: quem já tem workspace (instalação anterior ao setup) não o vê de novo
    aiPrepUser: typeof r.aiPrepUser === 'string' && AI_PREP_USER_RE.test(r.aiPrepUser) ? r.aiPrepUser : '', // id da conta do FORGE para a qual a preparação das IAs já rodou ('' = ainda não)
    sidebarCollapsed: r.sidebarCollapsed === true,
    expandedWorkspaces: pruneExpanded(expanded, db),
  };
}

/** Validação ESTRITA do corpo do PUT (parcial): devolve { patch } ou { error }. Propriedade desconhecida ou valor fora do tipo é recusada, nunca corrigida em silêncio. */
export function validateUiPatch(b) {
  if (!isObj(b)) return { error: 'O corpo deve ser um objeto com as preferências.' };
  const extra = Object.keys(b).filter((k) => !KEYS.includes(k));
  if (extra.length) return { error: `Propriedades não permitidas: ${extra.join(', ')}.` };
  const p = {};
  if (b.name !== undefined) { if (typeof b.name !== 'string' || cleanName(b.name).length > MAX_NAME) return { error: `name deve ser um texto de até ${MAX_NAME} caracteres.` }; p.name = cleanName(b.name); }
  for (const k of ['isolate', 'sidebarCollapsed', 'autoRestore', 'liveAutoOpen', 'forgeDelegation', 'setupDone', 'providerChosen']) if (b[k] !== undefined) { if (typeof b[k] !== 'boolean') return { error: `${k} deve ser verdadeiro ou falso.` }; p[k] = b[k]; }
  if (b.aiPrepUser !== undefined) { if (typeof b.aiPrepUser !== 'string' || (b.aiPrepUser !== '' && !AI_PREP_USER_RE.test(b.aiPrepUser))) return { error: 'aiPrepUser deve ser vazio ou o id da conta (letras, números, _ e -).' }; p.aiPrepUser = b.aiPrepUser; }
  if (b.role !== undefined) { if (typeof b.role !== 'string' || !/^[a-z]{1,20}$/.test(b.role)) return { error: 'role deve ter de 1 a 20 letras minúsculas.' }; p.role = b.role; }
  if (b.provider !== undefined) { if (typeof b.provider !== 'string' || !/^[a-z]{1,20}$/.test(b.provider)) return { error: 'provider deve ter de 1 a 20 letras minúsculas.' }; p.provider = b.provider; }
  if (b.view !== undefined) { if (b.view !== null && !UI_VIEWS.includes(b.view)) return { error: `view deve ser um destes: ${UI_VIEWS.join(', ')}.` }; p.view = b.view; }
  if (b.fontSize !== undefined) { if (!Number.isInteger(b.fontSize) || b.fontSize < FONT_RANGE.min || b.fontSize > FONT_RANGE.max) return { error: `fontSize deve ser um inteiro de ${FONT_RANGE.min} a ${FONT_RANGE.max}.` }; p.fontSize = b.fontSize; }
  if (b.motion !== undefined) { if (b.motion !== 'auto' && b.motion !== 'reduced') return { error: 'motion deve ser "auto" ou "reduced".' }; p.motion = b.motion; }
  if (b.theme !== undefined) { if (!THEME_IDS.includes(b.theme)) return { error: `theme deve ser um destes: ${THEME_IDS.join(', ')}.` }; p.theme = b.theme; }
  if (b.expandedWorkspaces !== undefined) {
    const m = b.expandedWorkspaces;
    if (!isObj(m) || Object.keys(m).length > MAX_EXPANDED) return { error: `expandedWorkspaces deve ser um objeto { idDoWorkspace: verdadeiro|falso } com até ${MAX_EXPANDED} itens.` };
    for (const [k, v] of Object.entries(m)) if (!ID_RE.test(k) || typeof v !== 'boolean') return { error: 'expandedWorkspaces só aceita ids de workspace válidos com valor verdadeiro ou falso.' };
    p.expandedWorkspaces = m;
  }
  return { patch: p };
}

/** GET /api/ui e PUT /api/ui (parcial: só os campos enviados mudam; expandedWorkspaces é mesclado chave a chave). Falha ao gravar desfaz e responde 500. */
export function setupUiSettings(app, { db }) {
  const view = () => ({ ui: readUi(db), persisted: isObj(db.settings.ui) }); // persisted=false: banco antigo/primeira execução; o cliente pode migrar o cache dele

  app.get('/api/ui', (req, res) => res.json(view()));

  app.put('/api/ui', (req, res) => {
    const v = validateUiPatch(req.body);
    if (v.error) return bad(res, v.error);
    const had = Object.hasOwn(db.settings, 'ui'), prev = db.settings.ui;
    const cur = readUi(db), next = { ...cur, ...v.patch };
    if (v.patch.expandedWorkspaces) next.expandedWorkspaces = { ...cur.expandedWorkspaces, ...v.patch.expandedWorkspaces };
    next.expandedWorkspaces = pruneExpanded(next.expandedWorkspaces, db);
    try { db.settings.ui = next; store.saveOrThrow(); } catch {
      if (had) db.settings.ui = prev; else delete db.settings.ui;
      return bad(res, 'Não foi possível gravar as preferências: o banco não pôde ser gravado; nada foi alterado.', 500);
    }
    res.json({ ui: next, persisted: true, savedAt: now() });
  });
}
