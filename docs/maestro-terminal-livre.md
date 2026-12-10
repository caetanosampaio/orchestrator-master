# Maestro usando um terminal livre (só quando o usuário pedir)

## Regra do usuário (decisão de 2026-12-10)
- O Maestro NUNCA usa um terminal livre aberto sem o usuário ter pedido isso. Se precisa de um agente, abre OUTRO (open_agents), nunca aproveita o livre que estiver aberto.
- Quando o usuário pede ("usa o Livre 2"): com o modo autônomo DESLIGADO a tarefa espera a aprovação dele (como já é no "entrar no time"); com o autônomo LIGADO, vai sem aprovação.
- Sem prova de que o usuário pediu, o comportamento é o de hoje: o pedido de entrar no time SEMPRE espera a aprovação, mesmo no autônomo.

## Estado atual (server/maestro.js)
- `canJoin(c, p)` (~linha 492): só `c.role === 'maestro'` pode pedir para um terminal livre entrar no time; `sendTask` (~494) cria a tarefa com `task.join` e SEMPRE espera o usuário (`if (join) return ok(... AGUARDANDO ...)`, mesmo no autônomo). Quem coordena mas é um terminal livre (`coordinatesRole`) recebe a recusa `noTaskMsg('assistant')`.
- O usuário digita no terminal pela rota `POST /api/terminals/:id/input` (server/terminals.js ~1081), que chama `manager.write`. Os textos que o servidor digita sozinho (tarefas, relatórios) chamam `manager.write` direto, nunca pela rota.

## O que fazer
1. **Prova de que o usuário pediu, verificada no servidor**: na rota de entrada do usuário, registrar em memória, por terminal, as últimas linhas que ELE digitou (montar a linha dos pedaços, tratar Enter, backspace e colagem; guardar as últimas ~20 linhas dos últimos ~10 min; nada vai a disco nem a log). Expor para o Maestro algo como `userSaid(paneId, needles, withinMs)`. Só texto digitado pela rota conta: texto que um agente escreveu (relatório, tarefa) nunca conta.
2. **sendTask**: quem coordena (Maestro OU terminal livre que coordena, ver `coordinatesRole`) pode pedir para pôr um terminal livre no time com as condições de `canJoin` de hoje (mesmo workspace, IA com coordenação conectada, não chat). Se o último pedido do usuário no terminal de quem chama cita o título ou o id do alvo, o pedido é "autorizado pelo usuário": autônomo ligado entrega direto e põe o terminal no time (`setTeamRole` com `announce`); autônomo desligado fica pendente para aprovar. Sem essa prova, SEMPRE pendente, mesmo no autônomo (comportamento atual).
3. **Nunca reaproveitar livre**: confira `open_agents` e o reaproveitamento de panes parados: terminal livre jamais é escolhido sozinho como destino ou "pane parado do mesmo tipo". `list_panes` pode listá-lo, marcado como livre, para o Maestro saber que ele existe.
4. A mensagem de recusa passa a dizer: peça ao usuário para dizer qual terminal livre usar, ou abra outro agente com open_agents.
5. Testes: prova só pela rota (texto de agente não conta), título ou id citados, janela de tempo, autônomo ligado e desligado, sem prova, alvo em outro workspace, IA sem coordenação, nunca escolhido sozinho em open_agents/reuso, limites (memória) e que a tarefa de join continua levando o aviso "Você entrou no time...".
Segurança (nível alto: contrato do Maestro e entrada do usuário): nada novo em disco, sem expor o texto digitado fora do processo, sem permitir que texto de agente forje o pedido.
