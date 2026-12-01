// O que cada terminal do Cockpit de demonstração escreve. Linhas: [tipo, texto]. Tipos: cmd, tool, out, add, del, ok, dim, wait (para e espera "Permitir"), done (fim da tarefa).
// PURO: `paneAt(pane, t)` devolve o estado no passo t, sem relógio nem sorteio (a mesma entrada dá a mesma tela).

const S = {
  maestro: [['cmd', '> cupom de desconto no checkout, com testes'], ['tool', 'list_panes · 5 agentes'], ['tool', 'list_routes · 16 tipos de tarefa'], ['out', 'Plano em 4 partes, arquivos separados'], ['tool', 'send_task → construtor-a1'], ['tool', 'send_task → construtor-a2'], ['tool', 'send_task → batedor'], ['tool', 'list_tasks · 3 em andamento'], ['tool', 'read_pane_output · construtor-a1'], ['ok', '✓ 3 entregas consolidadas'], ['done', 'Pronto para integrar']],
  coupon: [['cmd', 'Tarefa task_a1b2c3d4'], ['tool', 'Read src/checkout/total.ts'], ['tool', 'Write src/checkout/coupon.ts'], ['add', '+ export function applyCoupon(cart, c) {'], ['add', '+   if (c.expired) throw new CouponError()'], ['add', '+   return round(cart.total * (1 - c.rate))'], ['tool', 'Edit src/checkout/total.ts'], ['del', '- const total = sum(items)'], ['add', '+ const total = applyCoupon(sum(items))'], ['wait', 'permitir "npm test -- checkout"?'], ['cmd', '$ npm test -- checkout'], ['ok', '✔ 9 testes passando'], ['tool', 'git commit · forge/cupom-a1'], ['done', 'report_done']],
  tests: [['cmd', 'Tarefa task_b2c3d4e5'], ['tool', 'read src/checkout/coupon.ts'], ['tool', 'apply_patch test/coupon.test.ts'], ['add', "+ test('cupom expirado', () => {"], ['add', "+ test('limite de uso', () => {"], ['add', "+ test('arredonda em centavos', () => {"], ['cmd', '$ npm test -- coupon'], ['del', '✖ arredonda em centavos'], ['tool', 'apply_patch test/coupon.test.ts'], ['cmd', '$ npm test -- coupon'], ['ok', '✔ 14 de 14 passando'], ['done', 'report_done']],
  scout: [['cmd', 'Tarefa task_c3d4e5f6'], ['tool', 'Grep "total|price" src/'], ['tool', 'Read src/checkout/cart.ts'], ['tool', 'Read src/money.ts'], ['out', '3 casos de borda:'], ['out', '· centavos no arredondamento'], ['out', '· cupom expirado ou no limite'], ['out', '· frete fora do desconto'], ['done', 'report_done · nada alterado']],
  review: [['dim', 'aguardando as branches…'], ['cmd', 'Tarefa task_d4e5f607'], ['cmd', '$ git diff main...forge/cupom-a1'], ['tool', 'ReadFile src/checkout/coupon.ts'], ['ok', 'ok   limite de uso checado antes'], ['ok', 'ok   cupom expirado coberto'], ['out', 'sug  arredondar em money.ts:42'], ['out', '0 bloqueadores · 1 sugestão'], ['done', 'report_done']],
  security: [['cmd', 'Tarefa task_e5f60718'], ['tool', 'Read src/auth/session.ts'], ['tool', 'Grep "req.query" src/routes'], ['out', 'entrada validada no servidor'], ['out', 'sem segredo em log'], ['ok', 'ok   OWASP: nada crítico'], ['done', 'report_done']],
  page: [['cmd', 'Tarefa task_f6071829'], ['tool', 'Read src/pages/Cart.tsx'], ['tool', 'Edit src/pages/Cart.tsx'], ['add', '+ <CouponField value={code} onApply={apply} />'], ['tool', 'Edit src/styles/cart.css'], ['add', '+ .coupon { display: grid; gap: 8px }'], ['wait', 'permitir "npm run build"?'], ['cmd', '$ npm run build'], ['ok', '✓ built in 2.1s'], ['done', 'report_done']],
  docs: [['cmd', 'Tarefa task_0718293a'], ['tool', 'Read README.md'], ['tool', 'Edit docs/checkout.md'], ['add', '+ ## Cupons'], ['add', '+ O desconto entra antes do frete.'], ['done', 'report_done']],
  free: [['cmd', '> explica o fluxo de pagamento'], ['tool', 'lendo src/payment/'], ['out', 'O pagamento começa em charge.ts,'], ['out', 'que chama o gateway e grava o'], ['out', 'recibo antes de confirmar.'], ['dim', 'pronto para a próxima pergunta']],
  migrate: [['cmd', 'Tarefa task_18293a4b'], ['tool', 'Read db/schema.sql'], ['tool', 'Write db/014_coupons.sql'], ['add', '+ create table coupons ('], ['add', '+   code text primary key,'], ['add', '+   rate numeric not null );'], ['cmd', '$ npm run db:check'], ['ok', '✓ migração reversível'], ['done', 'report_done']],
};
const P = (id, name, role, ai, model, branch, script, offset = 0) => ({ id, name, role, ai, model, branch, script: S[script], offset });

export const WORKSPACES = [
  { id: 'loja-api', path: '~/dev/loja-api', panes: [
    P('m', 'Maestro', 'maestro', 'claude', 'Opus', null, 'maestro'), P('a1', 'construtor-a1', 'builder', 'claude', 'Sonnet', 'forge/cupom-a1', 'coupon', 3), P('a2', 'construtor-a2', 'builder', 'codex', 'GPT-5 Codex', 'forge/cupom-a2', 'tests', 4),
    P('s', 'batedor', 'scout', 'claude', 'Haiku', null, 'scout', 5), P('r', 'revisor', 'reviewer', 'gemini', 'Pro', null, 'review', 2), P('sec', 'segurança', 'reviewer', 'claude', 'Opus', null, 'security', 8),
    P('b3', 'construtor-a3', 'builder', 'cursor', 'Automático', 'forge/cupom-a3', 'page', 6), P('d', 'docs', 'builder', 'copilot', 'Automático', 'forge/cupom-a4', 'docs', 11), P('mg', 'banco', 'builder', 'claude', 'Sonnet', 'forge/cupom-a5', 'migrate', 1),
    P('f1', 'grok', null, 'grok', 'terminal livre', null, 'free', 7), P('f2', 'opencode', null, 'opencode', 'terminal livre', null, 'free', 2), P('f3', 'kimi', null, 'kimi', 'terminal livre', null, 'free', 10),
  ] },
  { id: 'app-mobile', path: '~/dev/app-mobile', panes: [
    P('m', 'Maestro', 'maestro', 'codex', 'GPT-5', null, 'maestro', 2), P('a1', 'construtor-b1', 'builder', 'codex', 'GPT-5 Codex', 'forge/tela-b1', 'page', 1), P('a2', 'construtor-b2', 'builder', 'claude', 'Sonnet', 'forge/tela-b2', 'tests', 5), P('r', 'revisor', 'reviewer', 'claude', 'Opus', null, 'review', 4),
    P('s', 'batedor', 'scout', 'gemini', 'Flash', null, 'scout', 3), P('d', 'docs', 'builder', 'copilot', 'Automático', 'forge/tela-b3', 'docs', 8), P('sec', 'segurança', 'reviewer', 'codex', 'GPT-5', null, 'security', 6), P('mg', 'banco', 'builder', 'claude', 'Sonnet', 'forge/tela-b4', 'migrate', 9), P('f1', 'kimi', null, 'kimi', 'terminal livre', null, 'free', 5),
  ] },
  { id: 'site', path: '~/dev/site', panes: [
    P('m', 'Maestro', 'maestro', 'claude', 'Opus', null, 'maestro', 5), P('a1', 'construtor-c1', 'builder', 'claude', 'Sonnet', 'forge/home-c1', 'page', 2), P('a2', 'construtor-c2', 'builder', 'codex', 'GPT-5 Codex', 'forge/home-c2', 'docs', 1), P('r', 'revisor', 'reviewer', 'gemini', 'Pro', null, 'review', 7), P('s', 'batedor', 'scout', 'claude', 'Haiku', null, 'scout', 0), P('f1', 'opencode', null, 'opencode', 'terminal livre', null, 'free', 3),
  ] },
];
const HOLD = 7, WAIT = 5; // passos parados no fim da tarefa e esperando "Permitir" (sem clique, a demonstração segue)
/** Estado de um terminal no passo `t`: { lines, state: work | wait | ok | idle, tokens }. `allowed` = permitido por você: pula a espera. */
export function paneAt(pane, t, allowed = false) {
  const n = pane.script.length, wi = pane.script.findIndex((l) => l[0] === 'wait'), wait = wi >= 0 && !allowed ? WAIT : 0, span = n + wait + HOLD, u = (((t + pane.offset) % span) + span) % span;
  let i = u, state = 'work';
  if (wi >= 0 && u > wi) { if (u <= wi + wait) { i = wi; state = 'wait'; } else i = u - wait; }
  if (i >= n) { i = n - 1; state = pane.role ? 'ok' : 'idle'; }
  const cyc = Math.floor((t + pane.offset) / span);
  return { lines: pane.script.slice(0, i + 1), state, tokens: Math.max(0, cyc) * n * 900 + (i + 1) * 870 + pane.offset * 310 };
}
