// Provedor Codex CLI: o que é específico do `codex` num terminal interativo (pane). Mesma interface do claude.js; o terminals.js só conhece essa interface.
//
// Diferenças em relação ao Claude Code (verificadas contra o codex-cli 0.167.0, sem login e sem rede):
//   - NÃO aceita id de sessão escolhido por quem chama: o id interno do FORGE (agentSessionId) é só uma chave nossa; por isso o pane do Codex não é retomável nem bifurcável (capabilities);
//   - o MCP do Maestro entra por `-c mcp_servers.<nome>.*` e o token vai SÓ no ambiente do processo (`bearer_token_env_var`): nenhum arquivo é escrito e nada vai para ~/.codex;
//   - o prompt do papel vai em `developer_instructions`; não há plugins (loadouts) nem hooks de estado ligados ainda (capabilities), então a tela cai na leitura pela saída;
//   - `--no-alt-screen` mantém a saída no fluxo normal do terminal, que é o que o `read_pane_output` do Maestro consegue ler;
//   - `--no-daemon`: o FORGE sempre passa `-c` (papel, MCP, confiança), e isso obriga o Codex ao modo embutido (sem o "servidor compartilhado em segundo plano"); pedir o modo embutido explicitamente evita os avisos
//     "Running without the shared background server" e "Running as administrator: shared background server disabled" (verificado no 0.167.0).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { killTreeSync } from '../orphans.js';
import { cmdSafe } from '../win-cmdline.js';
import { createCodexRateLimitsReader, codexHomeDir } from '../codex-usage.js';

/** Codex no PATH (arquivo real, nunca por shell). `.cmd`/`.bat` (npm no Windows) precisam do cmd.exe. null se não achar. */
export function resolveCodex({ env = process.env, platform = process.platform } = {}) {
  const dirs = String(env.PATH ?? env.Path ?? '').split(path.delimiter).filter(Boolean);
  const names = platform === 'win32' ? ['codex.exe', 'codex.cmd', 'codex.bat'] : ['codex'];
  for (const d of dirs) for (const n of names) {
    const f = path.join(d.replace(/^"|"$/g, ''), n);
    try { if (fs.statSync(f).isFile()) return /\.(cmd|bat)$/i.test(f) ? { file: env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', f], viaShell: true } : { file: f, args: [], viaShell: false }; } catch { /* próximo */ }
  }
  return null;
}

/**
 * O Codex está com a conta conectada? Usa `codex login status` (argumentos fixos, sem shell, timeout curto): só o código de saída conta (0 = conectado, 1 = não conectado; qualquer outro resultado é "desconhecido"). O FORGE não lê arquivo de credencial
 * e o texto da CLI nunca é repassado (pode trazer e-mail). Estourou o tempo: encerra a ÁRVORE do processo (no Windows o execFile mata só o cmd.exe do wrapper e o codex neto ficaria vivo). Devolve { known, loggedIn, detail }; `known: false` quando a CLI não responde. Cache de `ttlMs` e uma única chamada em andamento.
 * Atualização rápida: o cache vale `ttlMs` (conectado) ou `retryMs` (desconectado ou desconhecido, para notar o login logo) e também cai quando a ASSINATURA do arquivo de login muda
 * (`authSignature`: só data e tamanho de `<CODEX_HOME>/auth.json`, o conteúdo NUNCA é lido). `resolve`/`run`/`killTree`/`signature` só existem para os testes.
 * `reset()` descarta o cache e a consulta em andamento (o resultado dela, antiga, não volta ao cache).
 */
export function createCodexAuthProbe({ resolve = resolveCodex, env = () => process.env, ttlMs = 30_000, retryMs = 8_000, timeoutMs = 6000, run = execFile, now = Date.now, killTree = killTreeSync, signature = authSignature } = {}) {
  let cache = { at: 0, value: null, sig: null }, inFlight = null, gen = 0;
  const sigNow = () => { try { return signature(env()); } catch { return 'erro'; } };
  const fresh = () => cache.value && now() - cache.at < (cache.value.loggedIn === true ? ttlMs : retryMs) && cache.sig === sigNow();
  const unknown = (detail) => ({ known: false, loggedIn: null, detail });
  function probe() {
    if (fresh()) return Promise.resolve(cache.value);
    if (inFlight) return inFlight;
    inFlight = new Promise((done) => {
      const g = gen, sig = sigNow();
      const finish = (value) => { if (g === gen) { cache = { at: now(), value, sig }; inFlight = null; } done(value); };
      let spec; try { spec = resolve({ env: env() }); } catch { spec = null; }
      if (!spec) return finish(unknown('O Codex CLI não foi encontrado no PATH.'));
      try {
        const cmd = loginStatusCommand(spec);
        if (!cmd) return finish(unknown('Não foi possível consultar o login do Codex (caminho do Codex não suportado).'));
        let child = null;
        child = run(spec.file, cmd.args, { timeout: timeoutMs, windowsHide: true, env: codexProvider.envFor(env()), ...cmd.opts }, (err) => {
          if (!err) return finish({ known: true, loggedIn: true, detail: 'Codex conectado.' });
          if (err.killed === true) { try { killTree(child?.pid); } catch { /* informativo */ } return finish(unknown('O Codex não respondeu a tempo ao consultar o login.')); }
          if (err.code === 1) return finish({ known: true, loggedIn: false, detail: 'O Codex não está conectado: rode "codex login" num terminal.' });
          finish(unknown('Não foi possível consultar o login do Codex.'));
        });
      } catch { finish(unknown('Não foi possível consultar o login do Codex.')); }
    });
    return inFlight;
  }
  probe.reset = () => { gen++; cache = { at: 0, value: null, sig: null }; inFlight = null; };
  return probe;
}

// O Codex avisa o estado por sequência OSC 7501 no próprio terminal (verificado no 0.167.0 contra um modelo falso): ESC ] 7501 ; state=<estado>:app=codex [:kind=...] (BEL ou ESC \).
// Mapa fechado para os estados do FORGE (agent-status.js); estado novo/desconhecido é ignorado e nunca derruba nada.
const OSC_STATE = Object.freeze({ idle: 'idle', working: 'running', blocked: 'waiting', done: 'completed', error: 'error' }); // `error`: falha do turno (HTTP 4xx/5xx, resposta `failed`), verificado no 0.167.0; sem ele o painel ficava em "executando" depois do erro
const OSC_RE = /\x1b\]7501;state=([a-z]{1,12}):app=codex(?::[A-Za-z0-9=_-]{0,40})*(?:\x07|\x1b\\)/g;
/** Estado mais recente anunciado nos dados do terminal (ou null). `carry` = resto da leitura anterior, para sequência cortada entre dois pedaços; devolve o novo `carry`. */
export function codexOscState(data, carry = '') {
  const text = carry + String(data);
  let state = null;
  for (const m of text.matchAll(OSC_RE)) state = OSC_STATE[m[1]] ?? state;
  const open = text.lastIndexOf('\x1b]7501;');
  return { state, carry: open >= 0 && text.length - open < 120 && !/(?:\x07|\x1b\\)/.test(text.slice(open)) ? text.slice(open) : '' };
}

/** Assinatura do arquivo de login do Codex (`<CODEX_HOME ou ~/.codex>/auth.json`): data e tamanho, ou "sem-arquivo". Só um `stat`: o conteúdo (credencial) nunca é aberto. Login e logout mudam a assinatura. */
export function authSignature(env = process.env) {
  const file = path.join(typeof env.CODEX_HOME === 'string' && env.CODEX_HOME ? env.CODEX_HOME : path.join(os.homedir(), '.codex'), 'auth.json');
  try { const s = fs.statSync(file); return `${s.mtimeMs}:${s.size}`; } catch { return 'sem-arquivo'; }
}

/**
 * Argumentos de `codex login status`. Wrapper .cmd (cmd.exe /d /s /c): o `/s` tira as aspas externas da linha, então o caminho do .cmd (que pode ter espaço, ex.: "C:\Users\Nome Sobrenome\...") vai entre aspas
 * DENTRO das externas e a linha segue verbatim. Caminho com aspa ou metacaractere do cmd.exe não é executado (null: login desconhecido, nunca "não conectado").
 */
export function loginStatusCommand(spec) {
  if (!spec?.viaShell) return { args: [...(spec?.args ?? []), 'login', 'status'], opts: {} };
  const f = spec.args.at(-1);
  if (typeof f !== 'string' || !f || /["&|<>^%!\r\n]/.test(f)) return null;
  return { args: [...spec.args.slice(0, -1), `""${f}" login status"`], opts: { windowsVerbatimArguments: true } };
}

export const MCP_TOKEN_ENV = 'FORGE_MCP_TOKEN';

// ---- Codex sem perguntas ao abrir (terminais de time, de missão e o "Testar integração": ninguém está olhando a tela) ----
// Verificado no binário do codex-cli 0.172.0 (nomes das chaves) e no ~/.codex do usuário (o que a resposta manual grava), 25/11/2026:
//   - `check_for_update_on_startup=false`: sem a pergunta "atualizar agora?" ao abrir (o Codex desatualizado parava nela);
//   - `notice.model_migrations`: o mapa "modelo antigo -> novo" das migrações JÁ respondidas. A pergunta "usar o modelo novo ou o atual?" aparece quando o modelo em uso tem
//     `upgrade` no catálogo e o par ainda não está nesse mapa; responder "manter o atual" grava o par (ex.: "gpt-5.6-terra" = "gpt-6.1-terra"). O FORGE passa os pares do
//     catálogo que o próprio Codex mantém em <CODEX_HOME>/models_cache.json (atualizado pela internet; o embutido no binário tem outros destinos): equivale a responder
//     "manter o atual" sem perguntar, e o modelo NUNCA é trocado pelo FORGE. Tabela inline (mesclada ao config, como a de `projects`), chaves em aspas simples (valem no cmd.exe);
//   - `notice.hide_rate_limit_model_nudge=true`: sem a sugestão de trocar de modelo perto do limite (outra pergunta que travaria um terminal de time).
// Limite: uma migração publicada depois da última atualização do models_cache.json ainda pode perguntar uma vez.
const MIGRATION_SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/; // nunca aspas, espaço nem metacaractere do cmd.exe na linha de comando
// Teto do argumento: o cmd.exe (wrapper .cmd do npm) aceita 8191 caracteres na linha INTEIRA, que ainda leva o papel e o MCP. O que não couber fica de fora (no pior caso,
// aquela migração pergunta uma vez): nunca uma linha que impeça o terminal de abrir.
const MODELS_CACHE_MAX_BYTES = 8 * 1024 * 1024, MAX_MIGRATIONS = 32, MAX_MIGRATIONS_CHARS = 1500;
const CATALOG_MAX_MODELS = 200;
const EFFORT_LABELS = Object.freeze({ minimal: 'Mínimo', low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo', ultra: 'Ultra' });
const catalogMemo = new Map(); // arquivo -> { mtimeMs, size, models }: relido só quando o Codex atualiza o catálogo

/** Leitura do arquivo sem seguir link simbólico (O_NOFOLLOW, onde existe) e com o tamanho conferido no próprio descritor: nada trocado entre o lstat e a leitura passa do teto. */
function readCatalogText(file, fsImpl) {
  if (fsImpl !== fs) return fsImpl.readFileSync(file, 'utf8');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > MODELS_CACHE_MAX_BYTES) throw new Error('catálogo inválido');
    return fs.readFileSync(fd, 'utf8');
  } finally { fs.closeSync(fd); }
}

/** Converte o JSON do catálogo na lista enxuta e validada que o FORGE usa (ids, rótulos e níveis de esforço passam por regras estritas). Lança se o JSON for inválido. */
function parseCatalog(text) {
  const j = JSON.parse(text), list = Array.isArray(j?.models) ? j.models : [], models = [];
  for (const m of list) {
    if (models.length >= CATALOG_MAX_MODELS) break;
    const slug = m?.slug;
    if (typeof slug !== 'string' || !MIGRATION_SLUG_RE.test(slug) || models.some((x) => x.slug === slug)) continue;
    // o que não é letra, número, espaço, ponto, sublinhado ou hífen vira espaço (sem juntar palavras); espaços repetidos se fundem
    const name = typeof m.display_name === 'string' ? m.display_name.replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 40) : '';
    // letra inicial: um nível nunca é lido como número ou booleano TOML no `-c model_reasoning_effort=<nível>`
    const efforts = Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels.map((x) => x?.effort).filter((e) => typeof e === 'string' && /^[a-z][a-z0-9_-]{0,15}$/.test(e)) : [];
    const up = m.upgrade && typeof m.upgrade === 'object' ? m.upgrade.model : null;
    models.push({ slug, name: name || slug, listed: m.visibility === 'list', priority: Number.isFinite(m.priority) ? m.priority : 1e6, efforts, upgrade: typeof up === 'string' && MIGRATION_SLUG_RE.test(up) && up !== slug ? up : null });
  }
  return models;
}

/**
 * Catálogo de modelos que o PRÓPRIO Codex mantém em <codexHome>/models_cache.json (baixado da conta, com as migrações e os níveis de esforço de cada modelo). Devolve só o que o FORGE
 * usa, já validado: [{ slug, name, listed, priority, efforts[], upgrade }]. Arquivo ausente, link simbólico, grande demais ou ilegível = null (nunca lança). O resultado, inclusive o
 * "ilegível", fica em memória enquanto a data e o tamanho do arquivo não mudam (um arquivo ruim não é relido a cada consulta).
 */
export function codexCatalog(codexHome, { fsImpl = fs } = {}) {
  try {
    if (typeof codexHome !== 'string' || !codexHome) return null;
    const file = path.join(codexHome, 'models_cache.json'), st = fsImpl.lstatSync(file); // lstat: link simbólico no lugar do catálogo não é seguido
    if (!st.isFile() || st.size > MODELS_CACHE_MAX_BYTES) return null;
    const hit = catalogMemo.get(file); if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.models;
    let models = null;
    try { models = parseCatalog(readCatalogText(file, fsImpl)); } catch { models = null; }
    catalogMemo.set(file, { mtimeMs: st.mtimeMs, size: st.size, models });
    return models;
  } catch { return null; }
}

/** Pares [modelo, destino] das migrações do catálogo (ver acima), com o teto de tamanho do argumento. Sem catálogo = []. */
export function codexModelMigrations(codexHome, { fsImpl = fs } = {}) {
  const pairs = []; let chars = 0;
  for (const m of codexCatalog(codexHome, { fsImpl }) ?? []) {
    if (!m.upgrade) continue;
    const cost = m.slug.length + m.upgrade.length + 6; // 'a'='b',
    if (chars + cost > MAX_MIGRATIONS_CHARS || pairs.length >= MAX_MIGRATIONS) break;
    pairs.push([m.slug, m.upgrade]); chars += cost;
  }
  return pairs;
}

/**
 * Modelos e esforços que o usuário pode ESCOLHER numa vaga, a partir do catálogo do Codex: só os modelos listados (`visibility: list`), na ordem de prioridade dele, e os níveis de
 * esforço que TODOS esses modelos aceitam (assim nenhuma combinação modelo + esforço é inválida). null = sem catálogo (ver CODEX_OPTIONS, a lista de reserva).
 */
export function codexCatalogOptions(codexHome, { fsImpl = fs } = {}) {
  const all = codexCatalog(codexHome, { fsImpl }); if (!all) return null;
  const shown = all.filter((m) => m.listed).sort((a, b) => a.priority - b.priority);
  if (!shown.length) return null;
  // Modelo sem níveis informados não entra na interseção (uma entrada atípica do catálogo não pode zerar o esforço de todo o Codex); interseção vazia = esforços da lista de reserva.
  const withLevels = shown.filter((m) => m.efforts.length), common = withLevels.length ? withLevels[0].efforts.filter((e) => withLevels.every((m) => m.efforts.includes(e))) : [];
  return { models: frozenList(shown.map((m) => [m.slug, m.name])), efforts: common.length ? frozenList(common.map((e) => [e, EFFORT_LABELS[e] ?? e])) : CODEX_OPTIONS.efforts };
}

// Pasta do Codex cujo catálogo vale para as listas acima. Só o servidor de verdade a define (index.js, `configureCodexCatalog`): sem isso (testes, usos soltos) vale a lista de reserva e
// NADA é lido do ~/.codex do usuário.
let catalogHome = null;
export function configureCodexCatalog({ home = null } = {}) { catalogHome = typeof home === 'string' && home ? home : null; }
/** Argumentos que tiram as perguntas interativas da abertura do Codex (ver acima). `codexHome` = a pasta do Codex da conta do terminal. */
export function codexQuietArgs({ codexHome = null, fsImpl = fs } = {}) {
  const args = ['-c', 'check_for_update_on_startup=false', '-c', 'notice.hide_rate_limit_model_nudge=true'];
  const pairs = codexModelMigrations(codexHome, { fsImpl });
  if (pairs.length) args.push('-c', `notice.model_migrations={${pairs.map(([a, b]) => `'${a}'='${b}'`).join(',')}}`);
  return args;
}
const SERVER_KEY_RE = /^[A-Za-z0-9_-]{1,64}$/; // chave TOML simples: o nome do servidor (forge_<hex>) sempre cabe aqui; qualquer outra coisa não vira argumento
// Variáveis do Claude Code que não fazem sentido no Codex (e a sessão pai do Claude que abriu o servidor).
const DROP_ENV = /^(CLAUDE_|ANTHROPIC_)/i;

/** Valor TOML de texto: entre aspas (JSON é um subconjunto válido de string TOML). Num wrapper .cmd (cmd.exe) as aspas quebram a linha de comando: vai o texto cru, que o Codex aceita como literal. */
// Wrapper .cmd (quote: false): o texto livre vai ao cmd.exe, então é limpo aqui também (a mesma função que terminals.js aplica a todos os argumentos de wrapper; ver win-cmdline.js).
export { cmdSafe };
const tomlStr = (v, quote) => (quote ? JSON.stringify(String(v)) : cmdSafe(v));

// Listas FECHADAS de modelo e esforço (nunca texto livre na linha de comando). Esforço = `-c model_reasoning_effort=<nível>` (valores minimal/low/medium/high/xhigh confirmados no binário do codex-cli 0.167.0).
// A lista de verdade vem do CATÁLOGO do próprio Codex (<CODEX_HOME>/models_cache.json: modelos da conta e níveis de esforço), lida a cada consulta e relida quando o Codex o atualiza:
// ver codexCatalogOptions e o getter `options` do provedor. CODEX_OPTIONS é só a lista de RESERVA, usada enquanto não há catálogo (o Codex ainda não rodou, ou fora do servidor, como nos testes).
// Os ids dela não acompanham a conta (o Codex 0.172 já não oferece gpt-5-codex nem gpt-5-mini): por isso os times prontos e a tabela de tarefas NÃO fixam modelo no Codex.
const frozenList = (items) => Object.freeze(items.map(([id, label]) => Object.freeze({ id, label })));
export const CODEX_OPTIONS = Object.freeze({
  models: frozenList([['gpt-5-codex', 'GPT-5 Codex'], ['gpt-5', 'GPT-5'], ['gpt-5-mini', 'GPT-5 mini']]),
  efforts: frozenList([['low', 'Baixo'], ['medium', 'Médio'], ['high', 'Alto'], ['xhigh', 'Muito alto']]),
});

// ---- Conta (contrato `account`, ver providers/index.js) ----
// O Codex lê a pasta de configuração de CODEX_HOME (padrão ~/.codex); o FORGE já usa a mesma regra para os rollouts (codex-usage.js, codexHomeDir) e para a assinatura do login (authSignature).
export const CODEX_HOME_ENV = 'CODEX_HOME';
// Variáveis que desviariam a conta isolada para outra credencial/endpoint. HIPÓTESE (não verificada contra a CLI real, sem login nesta máquina): o Codex aceita chave de API por OPENAI_API_KEY/CODEX_API_KEY
// e endpoint por OPENAI_BASE_URL. Remover a mais é o lado seguro: no pior caso a conta isolada usa só o próprio login.
const CODEX_AUTH_ENV = Object.freeze(['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL']);

/** Ambiente do `codex` de uma conta. Sempre sem as variáveis do Claude (envFor). `home` null = conta da máquina (CODEX_HOME do processo, se houver, e as chaves do ambiente). `home` = pasta isolada: CODEX_HOME nela e sem as chaves do ambiente. */
export function codexAccountEnv(base = process.env, home = null) {
  const env = codexProvider.envFor(base);
  if (typeof home !== 'string' || !home) return env;
  for (const k of Object.keys(env)) if (CODEX_AUTH_ENV.includes(k.toUpperCase())) delete env[k];
  env[CODEX_HOME_ENV] = home;
  return env;
}

/**
 * Estado de login de UMA conta do Codex, numa única consulta: reaproveita a sonda existente (`codex login status`, só o código de saída) sem cache, com o ambiente da conta.
 * O Codex não informa plano/e-mail/organização por esse comando (e o texto da CLI nunca é repassado): esses campos ficam null. Nunca lança nem rejeita.
 * ctx: { home, env (ambiente BASE), run (assinatura do execFile; testes), resolve, timeoutMs, killTree }.
 */
async function codexStatus({ home = null, env = process.env, run = execFile, resolve = resolveCodex, timeoutMs = 6000, killTree = killTreeSync } = {}) {
  const empty = { checked: false, loggedIn: null, plan: null, authMethod: null, email: null, orgName: null, loginExpiresAt: null, error: null };
  try {
    const probe = createCodexAuthProbe({ resolve, env: () => codexAccountEnv(env, home), run, ttlMs: 0, retryMs: 0, timeoutMs, killTree, signature: () => '' });
    const r = await probe();
    if (r?.known === true && typeof r.loggedIn === 'boolean') return { ...empty, checked: true, loggedIn: r.loggedIn };
    return { ...empty, error: typeof r?.detail === 'string' ? r.detail : 'Não foi possível consultar o login do Codex.' };
  } catch { return { ...empty, error: 'Não foi possível consultar o login do Codex.' }; }
}

export const CODEX_LOGIN_NOTE = 'O login é feito no próprio Codex CLI ("codex login" num terminal); o FORGE não gerencia contas do Codex.';

export const codexAccount = Object.freeze({
  label: 'Codex CLI',
  note: CODEX_LOGIN_NOTE,
  homeEnv: CODEX_HOME_ENV,
  detect(env = process.env) { try { return !!resolveCodex({ env }); } catch { return false; } },
  status: codexStatus,
  env: codexAccountEnv,
  canLogin: false, // sem loginSpec: o acesso genérico (providers/index.js) responde "login não suportado" com a nota
  // Limites da conta: delega ao leitor dos rollouts que já existe (codex-usage.js; somente leitura, nenhuma credencial). Leitor novo a cada chamada (sem o cache do rate-limits.js, que segue
  // sendo o consumidor de verdade nesta etapa). Devolve { planType, session, week, at } ou null.
  limits: async ({ home = null, env = process.env, now = Date.now } = {}) => createCodexRateLimitsReader({ codexHome: typeof home === 'string' && home ? home : codexHomeDir(env), now }).read(),
});

export const codexProvider = Object.freeze({
  id: 'codex',
  label: 'Codex CLI',
  resolve: resolveCodex,
  get options() { return codexCatalogOptions(catalogHome) ?? CODEX_OPTIONS; }, // dinâmico: o catálogo do Codex quando o servidor o configurou e ele existe; senão a lista de reserva
  account: codexAccount, // contrato de conta (providers/index.js > accountSpecOf)
  oscState: codexOscState, // estado do agente lido do terminal (terminals.js), no lugar de hooks
  authProbe: createCodexAuthProbe(), // login do Codex (o terminals.js expõe em /api/terminals > providers[].auth)
  notFoundMessage: 'O Codex CLI não foi encontrado no PATH (instale com "npm i -g @openai/codex" e faça "codex login").',
  permissionModes: Object.freeze(['auto', 'plan', 'bypass']), // permissions.js (o padrão já pede aprovação quando o modelo precisa sair do sandbox)
  capabilities: Object.freeze({ resume: false, fork: false, hooks: false, plugins: false, accounts: false, transcript: false }),
  mcpTransport: 'env', mcpTokenEnv: MCP_TOKEN_ENV, // credencial do Maestro só no ambiente do processo
  // O TUI do Codex detecta colagem em rajada; o bloco vai entre marcadores de colagem entre colchetes e o Enter segue separado.
  submit: Object.freeze({ bracketed: true, delayMs: 300 }),
  // Configuração de projeto que o Codex carrega e executa: toda a pasta .codex (config.toml, hooks.json…); sem parser TOML, qualquer arquivo não versionado ou alterado pede confirmação.
  projectConfig: Object.freeze({ files: Object.freeze([]), dirs: Object.freeze(['.codex']) }),
  /** Ambiente do filho: o do processo, sem variáveis do Claude. O token do Maestro é acrescentado pelo terminals.js (só no ambiente do PTY). */
  envFor(base) {
    const env = { ...base };
    for (const k of Object.keys(env)) if (DROP_ENV.test(k)) delete env[k];
    return env;
  },
  /**
   * Argumentos do pane (sempre sessão nova). `mcp` = { url, serverName } quando o pane tem coordenação; o token vai no ambiente (MCP_TOKEN_ENV), nunca na linha de comando.
   * `quote: false` é para wrapper .cmd. As ferramentas do Maestro são pré-aprovadas só nesse servidor (default_tools_approval_mode), como o --allowedTools do Claude;
   * a aprovação humana das TAREFAS continua no próprio Maestro (send_task fica pendente até o usuário decidir).
   */
  paneArgs({ mode = 'new', prompt, mcp = null, quote = true, trustDir = null, model = null, effort = null, fullAccess = false, readOnly = false, permission = null, env = null }) {
    if (mode !== 'new') throw new Error('O Codex CLI não oferece retomada nem bifurcação neste adaptador.');
    // `fullAccess` (acesso total da missão): SÓ o booleano true estrito troca o sandbox + aprovação padrão pelo modo sem confirmação e sem sandbox. A flag é exclusiva de -s/-a na CLI, por isso substitui os dois.
    // `readOnly` (papel somente leitura, hoje o planejador; decidido no terminals.js a partir do PAPEL): sandbox `read-only` no lugar de `workspace-write`, com a mesma aprovação `on-request`, e o acesso
    // total nunca liga. HIPÓTESE (não verificada contra a CLI real nesta máquina, sem login): o sandbox do Codex restringe os comandos de shell e a aplicação de patches que o MODELO pede; as chamadas às
    // ferramentas MCP (mission_options/propose_mission) são feitas pelo próprio processo do Codex (cliente MCP por HTTP), fora do sandbox, e continuam funcionando.
    const ro = readOnly === true;
    const args = ['--no-alt-screen', '--no-daemon', ...(fullAccess === true && !ro ? ['--dangerously-bypass-approvals-and-sandbox'] : permission === 'auto' && !ro ? ['--approve-for-me'] : ['-s', ro || permission === 'plan' ? 'read-only' : 'workspace-write', '-a', 'on-request'])]; // `auto` = revisão automática dos pedidos, no mesmo sandbox (exclusiva de -s/-a)
    // Confiança da pasta SÓ para este processo (o Codex não pergunta "confiar nesta pasta?"): nada é gravado no config do usuário. O caminho vai como CHAVE de uma tabela inline (`projects={'<pasta>'={trust_level='trusted'}}`) e não como
    // `projects.'<pasta>'.trust_level=...`: o parser do -c do Codex quebra a chave no PONTO mesmo entre aspas, e uma pasta com ponto (ex.: `C:\proj.orch-worktrees\wt_x`, a dos worktrees do FORGE) tinha a confiança IGNORADA, com o aviso
    // "Codex is ignoring 1 unrecognized configuration setting" e a pergunta de confiança na tela (verificado no 0.167.0). A tabela inline é mesclada ao config: as pastas que o usuário já confiou continuam valendo. Aspas simples (literal TOML) valem até no cmd.exe;
    // pasta com aspa simples, controle ou metacaractere do cmd.exe fica sem o argumento (a pergunta aparece normalmente).
    if (typeof trustDir === 'string' && trustDir && !/['\u0000-\u001f]/.test(trustDir) && (quote || !/[&|<>^%"!]/.test(trustDir))) args.push('-c', `projects={'${trustDir}'={trust_level='trusted'}}`);
    // Modelo e esforço (já validados contra as listas fechadas): ids só com [a-z0-9.-], então valem inclusive no cmd.exe.
    if (model) args.push('-m', model);
    if (effort) args.push('-c', `model_reasoning_effort=${tomlStr(effort, quote)}`);
    if (prompt) args.push('-c', `developer_instructions=${tomlStr(prompt, quote)}`);
    if (mcp && SERVER_KEY_RE.test(String(mcp.serverName)) && mcp.url) {
      const k = `mcp_servers.${mcp.serverName}`;
      args.push('-c', `${k}.url=${tomlStr(mcp.url, quote)}`, '-c', `${k}.bearer_token_env_var=${tomlStr(MCP_TOKEN_ENV, quote)}`, '-c', `${k}.default_tools_approval_mode=${tomlStr('approve', quote)}`, '-c', `${k}.startup_timeout_sec=20`);
    }
    // Sem perguntas ao abrir (atualização, migração de modelo, troca perto do limite). `env` = o ambiente do pane (o terminals.js sempre passa): dele sai o CODEX_HOME da conta,
    // ou a pasta padrão do Codex. Sem `env` (chamada direta), nada é lido do disco: só as chaves fixas.
    args.push(...codexQuietArgs({ codexHome: env && typeof env === 'object' ? codexHomeDir(env) : null }));
    return args;
  },
});
