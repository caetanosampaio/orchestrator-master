/**
 * Roteiro da grade de terminais do hero (AppDemo). Tudo é função do passo `t` (0..END): o Maestro planeja, delega uma
 * tarefa para cada terminal, eles trabalham ao mesmo tempo, o Revisor confere e o Maestro pede para integrar.
 * Cada linha: [passo em que aparece, tipo, texto]. Simulado; a página diz isso.
 */
export const END = 24;

export const PANES = [
  {
    id: 'maestro', name: 'Maestro', ai: 'claude', model: 'Opus', where: 'loja-api', start: 0, done: 22, cost: 'US$ 0,42',
    lines: [
      [0, 'cmd', '> Cupom de desconto no checkout, com testes'],
      [0, 'tool', 'list_panes  4 agentes livres'],
      [0, 'tool', 'list_routes  16 tipos de tarefa'],
      [0, 'plain', 'Plano em 4 tarefas, arquivos separados'],
      [4, 'send', 'send_task → batedor'],
      [5, 'send', 'send_task → construtor-a1'],
      [6, 'send', 'send_task → construtor-a2'],
      [12, 'ok', '✓ batedor: 3 casos de borda'],
      [17, 'send', 'send_task → revisor'],
      [22, 'ok', '✓ entrega revisada. Integrar na main?'],
    ],
  },
  {
    id: 'a1', name: 'construtor-a1', ai: 'claude', model: 'Sonnet', where: 'forge/cupom-a1', start: 5, done: 16, cost: 'US$ 0,31',
    lines: [
      [5, 'cmd', 'Tarefa task_a1 · cupom no checkout'],
      [7, 'tool', 'Lendo src/checkout/total.ts'],
      [9, 'tool', 'Criando coupon.ts  +48'],
      [11, 'tool', 'Editando total.ts  +6 −2'],
      [13, 'cmd', '$ npm test -- checkout'],
      [15, 'ok', '✓ 9 passando · commit feito'],
    ],
  },
  {
    id: 'a2', name: 'construtor-a2', ai: 'codex', model: 'Codex', where: 'forge/cupom-a2', start: 6, done: 15, cost: '12,4k tokens',
    lines: [
      [6, 'cmd', 'Tarefa task_b2 · testes do cupom'],
      [8, 'tool', 'Lendo coupon.ts'],
      [10, 'tool', 'Criando coupon.test.ts  +61'],
      [12, 'cmd', '$ npm test -- coupon'],
      [14, 'ok', '✓ 14 passando · commit feito'],
    ],
  },
  {
    id: 'scout', name: 'batedor', ai: 'claude', model: 'Haiku', where: 'somente leitura', start: 4, done: 11, cost: 'US$ 0,03',
    lines: [
      [4, 'cmd', 'Tarefa task_c3 · casos de borda'],
      [6, 'tool', 'Buscando "price" em src/'],
      [8, 'tool', 'Lendo checkout.test.ts'],
      [10, 'plain', 'centavos, cupom vencido, frete'],
      [11, 'ok', '✓ entregue ao Maestro'],
    ],
  },
  {
    id: 'review', name: 'revisor', ai: 'gemini', model: 'Gemini', where: 'lê as branches', start: 17, done: 21, cost: '8,1k tokens',
    lines: [
      [17, 'cmd', 'Tarefa task_d4 · revisar a entrega'],
      [18, 'tool', '$ git diff main...cupom-a1'],
      [19, 'plain', 'sugestão: arredondar em money.ts'],
      [21, 'ok', '✓ 0 bloqueadores'],
    ],
  },
];
