/**
 * Roteiro da janela simulada do hero (porte do cockpit do site antigo): pedido -> plano -> aprovação -> execução em paralelo
 * -> revisão -> entrega. `x` é a API do diretor (HeroDemo): line, typeLine, lines, sleep, state, task, clear, fire, waitApproval.
 * Tudo é simulado; a página diz isso logo abaixo da janela.
 */
export async function heroScript(x) {
  for (const n of ['builder', 'scout', 'review']) x.line(n, 'aguardando tarefa…', 'dim');
  x.line('maestro', 'maestro · ~/projetos/loja-api', 'dim');
  await x.sleep(700);
  x.state('maestro', 'work');
  await x.typeLine('maestro', '> Adicionar cupom de desconto no checkout, com testes');
  await x.lines('maestro', [
    ['tool', 'Lendo package.json'],
    ['tool', 'Buscando "total|price" em src/checkout'],
    ['tool', 'list_panes  4 terminais'],
    ['plain', 'Plano em 3 tarefas:', 700],
    ['dim', '  task_a1 → Construtor · cupom', 240],
    ['dim', '  task_b2 → Batedor · regras de preço', 240],
    ['dim', '  task_c3 → Revisor · revisão', 240],
  ], { tok: 1400 });
  x.state('maestro', 'wait');
  x.line('maestro', '⏸ aguardando a sua aprovação', 'wait');
  await x.waitApproval();
  x.state('maestro', 'work');
  x.line('maestro', '✓ plano aprovado por você', 'ok');
  await x.sleep(260);
  x.line('maestro', '⚡ send_task ×2 · distribuindo', 'cmd');
  x.task('builder', 'task_a1');
  x.task('scout', 'task_b2');
  x.task('review', 'task_c3');
  x.fire('maestro', 'scout');
  await x.sleep(160);
  x.fire('maestro', 'builder');

  const scout = (async () => {
    await x.sleep(380);
    x.clear('scout');
    x.state('scout', 'work');
    x.line('scout', 'Tarefa task_b2 · regras de preço', 'cmd');
    await x.lines('scout', [
      ['tool', 'Buscando "applyDiscount|price" em src/'],
      ['tool', 'Lendo src/checkout/total.js'],
      ['tool', 'Lendo test/checkout.test.mjs'],
      ['plain', 'Casos de borda encontrados:', 600],
      ['dim', '  · arredondamento em centavos', 280],
      ['dim', '  · cupom expirado e limite de uso', 280],
      ['dim', '  · frete fica fora do desconto', 280],
    ], { gap: 760 });
    await x.sleep(600);
    x.line('scout', '✓ report_done · entregue ao Maestro', 'ok');
    x.state('scout', 'ok');
    await x.fire('scout', 'maestro', 'ok');
    x.line('maestro', '✓ task_b2 · 3 casos de borda', 'ok');
  })();

  const builder = (async () => {
    await x.sleep(540);
    x.clear('builder');
    x.state('builder', 'work');
    x.line('builder', 'Tarefa task_a1 · cópia forge/construtor-a1', 'cmd');
    await x.lines('builder', [
      ['tool', 'Lendo src/checkout/total.js'],
      ['tool', 'Criando src/checkout/coupon.js  +48'],
      ['tool', 'Editando src/checkout/total.js  +6 −2'],
      ['tool', 'Criando test/coupon.test.mjs  +61'],
    ], { gap: 820, tok: 1700 });
    await x.sleep(700);
    await x.typeLine('builder', '$ npm test', 'cmd');
    await x.lines('builder', [
      ['dim', '  ✔ checkout (9 testes)', 900],
      ['dim', '  ✔ coupon (5 testes)', 320],
      ['ok', '  14 passando · 0 falhando', 320],
      ['ok', '✓ report_done · entregue', 600],
    ], { tok: 600 });
    x.state('builder', 'ok');
    await x.fire('builder', 'maestro', 'ok');
  })();

  await Promise.all([scout, builder]);
  await x.lines('maestro', [['ok', '✓ task_a1 · 14 testes passando', 200]]);
  await x.sleep(420);
  x.line('maestro', '⚡ send_task task_c3 → Revisor', 'cmd');
  await x.fire('maestro', 'review');

  x.clear('review');
  x.state('review', 'work');
  x.line('review', 'Tarefa task_c3 · revisar a task_a1', 'cmd');
  await x.sleep(500);
  await x.typeLine('review', '$ git diff main...forge/construtor-a1', 'cmd');
  await x.lines('review', [
    ['tool', 'Lendo src/checkout/coupon.js'],
    ['tool', 'Lendo test/coupon.test.mjs'],
    ['ok', '  ok   limite de uso checado antes', 700],
    ['ok', '  ok   cupom expirado coberto', 360],
    ['dim', '  sug  arredondar em money.js', 360],
    ['ok', '✓ 0 bloqueadores · entregue', 700],
  ], { gap: 760, tok: 1200 });
  x.state('review', 'ok');
  await x.fire('review', 'maestro', 'ok');
  await x.lines('maestro', [
    ['ok', '✓ revisão: 0 bloqueadores, 1 sugestão', 300],
    ['cmd', '◆ entrega pronta: forge/construtor-a1', 600],
  ]);
  x.state('maestro', 'ok');
}
