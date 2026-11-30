/**
 * Roteiro da janela do app no hero (AppDemo): uma sessão real do FORGE, simulada do começo ao fim.
 * Pedido -> Maestro lê o projeto e planeja -> você aprova -> 3 agentes trabalham em paralelo, cada um na sua cópia ->
 * revisor de outra IA confere -> o Maestro pergunta se integra na main -> você integra.
 * `x` é a API do diretor (AppDemo): sleep, say, feed, patch, agent, sub, status, tl, term, tline, tok, ask, compose.
 * Tudo é simulado; a página diz isso logo abaixo da janela.
 */
export async function appScript(x) {
  x.status('Rascunho', 'idle');
  await x.sleep(600);

  // 1. o pedido, digitado no campo do Maestro
  await x.compose('Adicionar cupom de desconto no checkout, com testes');
  x.feed({ type: 'user', text: 'Adicionar cupom de desconto no checkout, com testes' });
  x.tl('14:02', 'Você', 'criou o pedido');
  x.status('Planejando', 'work');
  x.agent('maestro', 'work');
  x.term('maestro');

  // 2. o Maestro lê o projeto e consulta a equipe
  const read = x.feed({ type: 'event', icon: 'search', text: 'Lendo o projeto', live: true });
  for (const [k, t] of [['tool', 'Lendo package.json'], ['tool', 'Buscando "total|price" em src/checkout'], ['tool', 'list_panes  5 terminais'], ['tool', 'list_routes  16 tipos de tarefa']]) {
    await x.sleep(650); x.tline(k, t); x.tok('claude', 900);
  }
  x.patch(read, { live: false, text: 'Leu o projeto e consultou quem faz cada tipo de tarefa', meta: '4 arquivos' });
  await x.sleep(500);

  // 3. o plano, com arquivos separados por agente
  x.feed({
    type: 'plan', who: 'maestro', text: 'Plano em 4 tarefas, com arquivos separados:',
    rows: [
      ['task_a1', 'construtor-a1', 'claude', 'cupom e cálculo do total'],
      ['task_b2', 'construtor-a2', 'codex', 'testes do cupom'],
      ['task_c3', 'batedor', 'claude', 'casos de borda'],
      ['task_d4', 'revisor', 'gemini', 'revisão da entrega'],
    ],
  });
  for (const id of ['a1', 'a2', 'scout', 'review']) x.sub(id, 'pending');
  x.tline('plain', 'Plano em 4 tarefas · send_task pendente');
  x.agent('maestro', 'wait');
  x.status('Aguardando você', 'wait');
  x.tl('14:03', 'Maestro', 'propôs o plano em 4 tarefas');

  // 4. aprovação (clicável; sem clique, segue sozinha)
  await x.ask('plan');
  x.feed({ type: 'user', text: 'Aprovar' });
  x.tl('14:03', 'Você', 'aprovou o plano');
  x.agent('maestro', 'work');
  x.status('Em andamento', 'work');
  await x.sleep(350);

  // 5. despacho: cada construtor na sua cópia do código
  for (const [id, task, br] of [['a1', 'task_a1', 'forge/cupom-a1'], ['a2', 'task_b2', 'forge/cupom-a2'], ['scout', 'task_c3', 'somente leitura']]) {
    x.feed({ type: 'event', icon: 'branch', text: `Enviou ${task} para ${x.name(id)}`, meta: br });
    x.agent(id, 'work'); x.sub(id, 'work');
    await x.sleep(380);
  }
  x.tl('14:04', 'Maestro', 'enviou 3 tarefas, cada uma numa cópia isolada');
  x.agent('maestro', 'idle');
  x.term('a1');

  // 6. trabalho em paralelo; o terminal da direita mostra o construtor-a1 ao vivo
  const a1 = (async () => {
    for (const [k, t] of [['cmd', 'Tarefa task_a1 · cópia forge/cupom-a1'], ['tool', 'Lendo src/checkout/total.ts'], ['tool', 'Criando src/checkout/coupon.ts  +48'], ['tool', 'Editando src/checkout/total.ts  +6 −2'], ['cmd', '$ npm test -- checkout'], ['ok', '  ✔ checkout (9 testes)']]) {
      await x.sleep(900); x.tline(k, t); x.tok('claude', 1400);
    }
  })();
  const scout = (async () => {
    await x.sleep(2600);
    x.tok('claude', 2200);
    x.feed({ type: 'msg', who: 'scout', text: 'Três casos de borda para cobrir: arredondamento em centavos, cupom expirado ou no limite de uso, e frete fora do desconto.' });
    x.agent('scout', 'ok'); x.sub('scout', 'ok');
    x.tl('14:06', 'batedor', 'entregou 3 casos de borda');
  })();
  const a2 = (async () => {
    await x.sleep(4400);
    x.tok('codex', 5200);
    x.feed({ type: 'event', icon: 'check', tone: 'ok', text: 'construtor-a2 entregou test/coupon.test.ts', meta: '14 de 14 passando' });
    x.agent('a2', 'ok'); x.sub('a2', 'ok');
    x.tl('14:08', 'construtor-a2', 'entregou os testes · 14 passando');
  })();
  await Promise.all([a1, scout, a2]);
  await x.sleep(600);
  x.tline('ok', '✓ report_done · entregue ao Maestro');
  x.feed({ type: 'msg', who: 'a1', text: 'Pronto. O desconto entra em `applyCoupon()` antes do frete; cupom expirado e limite de uso são checados antes de aplicar.', worked: '4m 12s' });
  x.agent('a1', 'ok'); x.sub('a1', 'ok');
  x.tl('14:09', 'construtor-a1', 'entregou o cupom · 3 arquivos');
  await x.sleep(700);

  // 7. revisão por outra IA
  x.agent('maestro', 'work');
  x.feed({ type: 'event', icon: 'review', text: 'Enviou task_d4 para revisor', meta: 'outra IA confere' });
  x.agent('maestro', 'idle');
  x.agent('review', 'work'); x.sub('review', 'work');
  x.status('Em revisão', 'work');
  x.term('review');
  for (const [k, t] of [['cmd', '$ git diff main...forge/cupom-a1'], ['tool', 'Lendo src/checkout/coupon.ts'], ['ok', '  ok   limite de uso checado antes'], ['ok', '  ok   cupom expirado coberto'], ['dim', '  sug  arredondar em money.ts']]) {
    await x.sleep(850); x.tline(k, t); x.tok('gemini', 1500);
  }
  await x.sleep(500);
  x.feed({ type: 'event', icon: 'check', tone: 'ok', text: 'revisor aprovou a entrega', meta: '0 bloqueadores · 1 sugestão' });
  x.agent('review', 'ok'); x.sub('review', 'ok');
  x.tl('14:11', 'revisor', '0 bloqueadores, 1 sugestão');
  await x.sleep(600);

  // 8. a decisão é sua: integrar na main
  x.agent('maestro', 'wait');
  x.status('Pronta para integrar', 'wait');
  x.feed({ type: 'msg', who: 'maestro', text: 'Entrega pronta em `forge/cupom-a1`: 3 arquivos, +115 −2, 14 testes passando e revisada. Integro na main?' });
  await x.ask('merge');
  x.feed({ type: 'user', text: 'Integrar' });
  await x.sleep(450);
  x.feed({ type: 'event', icon: 'merge', tone: 'ok', text: 'Você integrou forge/cupom-a1 na main', meta: '+115 −2' });
  x.tl('14:12', 'Você', 'integrou na main');
  x.agent('maestro', 'ok');
  x.status('Concluída', 'ok');
  x.done();
}
