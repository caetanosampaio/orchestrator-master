# Fase 1b, interface parte B: painel completo do bot

Contrato do servidor: `docs/automacoes-spec.md`, seção "Fase 1b" (já implementado em `server/bots.js`). Referência visual: `design-automacoes2.png` e `design-automacoes-3.png` (painel do OpenBot: seções Sabe, Faz e Regras). Componentes novos em `client/src/components/bots/`, ligados no `BotPanel`.

1. **PermissionsSection**: "Pergunta antes" (padrão) ou "Acesso completo". Acesso completo abre um diálogo claro: o que o bot passa a poder fazer sem perguntar (enviar mensagens, navegar, mexer em arquivos das pastas liberadas) e só então envia `PATCH { permission: 'full', acknowledgeFull: true }`. Voltar para "Pergunta antes" não pede nada.
2. **FoldersSection**: lista dos workspaces vinculados (nome e caminho curto), adicionar a partir dos cadastrados (`GET /api/workspaces`), remover, no máximo 5; estado vazio explica que sem pasta o bot usa só a própria. `PATCH { folders: [{ workspaceId }] }`.
3. **RoutinesSection**: lista com liga/desliga, título, horário em linguagem comum ("A cada 6 horas", "Diariamente às 18:05", "Dias úteis às 09:00", "Todo dia 5 às 08:00", cron cru) e próxima execução (`nextRunAt`). Criar e editar num diálogo: título, prompt (cresce com o texto), tipo de horário com os campos de cada tipo (intervalo, diária, semanal com dias, mensal com dia 1 a 28 ou último, cron com exemplos); o erro do servidor aparece no campo. Excluir com confirmação. Nota discreta de uma linha: as rotinas passam a rodar quando o chat do agente estiver ativo.
4. **UsageSection**: tokens de entrada e saída em formato curto (12,4 mil), execuções, tabela por IA, modelo e esforço, estado vazio "Ainda sem uso". Dados de `usage` do bot e de `GET /api/bots/:id/usage`.

Lógica pura (descrever horário, validar rascunho de rotina, formatar tokens, ordenar) em `client/src/bots-view.js`, com testes em `server/test/bots-view.test.mjs`.

Cuidados (os mesmos da parte A): nenhuma barra de rolagem visível, ícones de 16 a 18 px com área de 32 px, só tokens de cor do app, teclado e foco visível, textos curtos em português, confirmar no Edge headless (1440x900 e 390x844, escuro e claro). Nada de animações novas aqui: elas são a parte C.
