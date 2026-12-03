# Modo chat

Chat e terminal são **duas visões da mesma sessão** (o mesmo processo, conta, worktree, Maestro e permissões). O chat é para quem não usa terminal; o terminal, para quem tem experiência. Troca-se a qualquer momento, sem reiniciar nada.

## Decisões

- A conversa vem do **transcript** que a CLI grava; permissões, perguntas e planos são respondidos pelo hook oficial **`PermissionRequest`** (decisão presa àquele pedido). **Nunca por teclas**: o chat não responde diálogo digitando, nem quando "parece" seguro. (Na pergunta de confiança da pasta, por exemplo, Enter escolhe "No, exit".)
- Mensagem só é digitada no terminal com o agente comprovadamente livre; senão espera na fila do FORGE.
- Quem já usa continua em terminal (`view` ausente = `terminal`). Ao cadastrar um workspace, o usuário escolhe entre dois cartões, **sem sugestão pré-marcada**.
- Permissões no chat (2026-12-02): um botão só, ao lado do nome da IA no campo de mensagem, mostra o modo atual ("Acesso total" em laranja) e troca ao clicar. Vale SÓ para a conversa (decisão do usuário em 2026-12-02: um chat pode ter acesso total e um terminal do mesmo workspace não): na conversa aberta, troca a sessão (reinicia na mesma conversa, fixada em `rec.permissionPinned`); no começo do chat, vai como `permission` no `POST /api/terminals` da conversa que abre. Nenhum dos dois grava o padrão do workspace, que continua sendo só o ponto de partida (Editar workspace). Acesso total pede a confirmação marcada no próprio menu.
- Maestro autônomo: mesma permissão nos dois modos; o botão mostra "Acesso total" travado e o menu aponta Configurações > Orquestração para desligar.
- Chat completo: Claude Code. As outras IAs abrem no terminal, com aviso ("Esta IA ainda não tem chat no FORGE").

## Ensaio com o Claude Code 2.1.333 (2026-12-01)

| O que | Resultado |
|---|---|
| Hook `http` por `--plugin-dir`, com `Bearer $FORGE_HOOK_TOKEN` e `allowedEnvVars` | funciona (o cliente é axios, sem `Origin` nem `Sec-Fetch-*`) |
| `SessionStart` por http | **não chega**: usar o hook `command` que já existe |
| Diálogo do terminal enquanto o hook espera | aparece; quem responde primeiro vence e o diálogo some |
| Terminal responde primeiro | a conexão do hook **não fecha sozinha**; a resposta tardia é inofensiva. O cartão sai por outro evento (`PostToolUse`, `Stop`, `UserPromptSubmit`…) |
| Negar com `message` | o agente recebe o texto; o comando não roda |
| `updatedPermissions` com `destination: "session"` (`setMode acceptEdits`) | funciona: o 2º arquivo não pergunta |
| `AskUserQuestion` por `PermissionRequest` com `updatedInput.answers` | funciona, também no modo `auto` |
| `ExitPlanMode` com `updatedInput` igual ao original | funciona; volta ao modo manual e pede cada edição |
| Colagem entre colchetes com várias linhas + Enter | chega como uma mensagem só |
| ESC | não há `Stop`; o transcript ganha uma linha de usuário `[Request interrupted by user]` com `interruptedMessageId` |
| Perfil que inicia em modo `auto` | não há pedido de permissão para comandos simples (igual ao terminal) |

## API (interface)

Tudo sob `/api/terminals/:id`, com as guardas que já existem (Host, Origin, token de sessão). Erros: `{ error, code? }`.

- `GET /chat?since=<rev>` → `Chat` (com `since` igual à `rev` atual: `{ rev, unchanged: true }`). Sempre a conversa em memória (até 600 itens; `hasMore` se cortou o começo; arquivo acima de 8 MB é lido a partir do fim).
- `POST /chat/messages` `{ clientId, text }` → 202 `{ item }`. `clientId` = `[A-Za-z0-9_-]{8,40}`; repetir o mesmo devolve o mesmo item. Texto de 1 a 16000 caracteres. 400 `chat_prefix` se começa (depois de espaços) com `!`, `/`, `#` ou `&`. 409 `chat_queue_full` (5 na fila), `chat_unavailable` (IA sem chat, sessão encerrada).
- `DELETE /chat/messages/:itemId` → 200 (só `queued`; senão 409).
- `POST /chat/model` `{ model?, effort?, permission?, acknowledgeBypass?, acknowledgeProjectConfig? }` → 200 `{ session }` (terminal novo, MESMA conversa: para o agente e retoma com `--resume`). Só com o agente livre (409 `chat_busy`), só IA com `modelOnResume`, nunca etapa de missão nem planejador. `permission`: um dos modos da IA; a CLI recebe `--permission-mode` (ou a flag do acesso total), e a escolha fica no registro para as próximas retomadas. Acesso total: 403 `bypass_unavailable` sem o app, 409 `bypass_ack` sem a confirmação. Com o Maestro autônomo ligado, outro modo dá 409 `autonomous_full`. Só a permissão mudando não fixa o modelo.
- `POST /chat/stop` → 200 `{ stopped }` (409 se não há trabalho em curso ou há pedido aberto).
- `POST /chat/requests/:reqId` → 200 `{ request }`:
  - permissão: `{ decision: "allow" | "allow_session" | "deny", message? }`
  - pergunta: `{ answers: [{ options: [índices], other?: "texto" }] }` (um por pergunta, na ordem)
  - plano: `{ decision: "allow" | "deny", message? }`
  - 404 pedido inexistente; 409 `request_closed` (já respondido ou retirado); 400 inválido.
- `POST /view` `{ view: "chat" | "terminal" }` → 200 `{ session }`. 409 `chat_unavailable` se a IA não tem chat. Ir para o terminal libera os pedidos abertos **sem decisão** (o diálogo continua no terminal).
- `POST /api/terminals` aceita `view?`; sem ele vale a do workspace. A sessão (`GET /api/terminals`, SSE `init`) ganha `view: "chat" | "terminal"` e `chat: "full" | "none"`.
- `POST /api/workspaces` aceita `view?`; `POST /api/workspaces/:id/view` `{ view }` → o workspace. O campo aparece em `workspace.view` (ausente = `terminal`).
- SSE existente (`/api/terminals/stream`): evento novo `chat` com `{ id, rev }`, só uma campainha para buscar de novo.

```
Chat = { rev, id, view, chat: "full"|"none", reason?, health: "ok"|"waiting_file"|"unreadable",
  state: "starting"|"ready"|"working"|"needs_you"|"error"|"ended"|"unknown",
  activity: { label, target } | null,        // "Lendo", "index.html"
  permissionMode: string|null, fullAccess: bool, model: string|null, hasMore: bool,
  items: Item[], requests: Request[] }

Item = { id, at, kind }  +
  user    { text, truncated, status: "queued"|"sent"|"confirmed"|"unconfirmed", source: "you"|"maestro" }
  text    { text, truncated }                        // Markdown da IA: NUNCA HTML
  tool    { label, target, status: "running"|"ok"|"error"|"denied", detail?, diff? }
  notice  { code: "compacted"|"interrupted", text }
  error   { code: "limit"|"login"|"billing"|"model"|"server"|"unknown", text }
diff = { path, kind: "create"|"edit", added, removed, lines: [{ t: "+"|"-"|" ", s }], truncated }

Request = { id, at, kind: "permission"|"question"|"plan"|"unknown", status: "open"|"sent",
  label?, subject?, subjectTruncated, detail?,      // permission: "Rodar um comando", o comando LITERAL
  canAllow, canAllowSession, sessionText?, mustSee?,          // "Permitir alterações de arquivos nesta conversa"
  questions?: [{ header, question, multiSelect, options: [{ label, description }] }],
  plan?: "Markdown" }
```

`kind: "unknown"` = o agente espera algo sem dado estruturado: só "Ver no terminal", nunca um botão de aprovar. `canAllow: false` (texto grande demais para ler inteiro) = só negar ou ver no terminal.

## CLI → servidor

`POST /agent-hook` (fora de `/api`): Host local, sem `Origin`/`Sec-Fetch-Site`, `Authorization: Bearer` de 24 bytes **por terminal** (diferente do token do MCP, só o hash em memória, revogado no fim), corpo até 1 MB. O token só **abre** um pedido e espera; quem decide é a interface. Resposta 204 (sem decisão) se a visão não é chat, se o `session_id` não é o da sessão, com 8 pedidos abertos, ou em qualquer dúvida.

Regras da resposta: permissão **nunca** leva `updatedInput`; pergunta ecoa `questions` e monta `answers` por índice; plano ecoa o input. `allow_session` usa só as sugestões da própria CLI, com `destination: "session"`, e nunca `bypassPermissions`.

O cartão sai quando: a conexão fecha; chega `PostToolUse`/`PostToolUseFailure` da mesma ferramenta com o mesmo input; `Stop`, `StopFailure`, `UserPromptSubmit` ou `SessionEnd`; ou o processo acaba. Nada é restaurado no boot.

Segurança extra (revisões de 2026-12-01): o token é conferido antes de ler o corpo; o plugin dos hooks é regravado antes de cada terminal; o que vai ser **escrito** num arquivo (`mustSee`) tem de caber inteiro na tela, senão não dá para aprovar por aqui; se a CLI mudar de sessão (ex.: `/clear` no terminal) o chat para de digitar e de aceitar cartões; sem token de sessão (servidor aberto num navegador) as permissões ficam no terminal; mensagem não entregue sai da fila ao ir para o terminal ou quando o processo acaba.

## Tela

Coluna única, minimalista, com os tokens do tema (nada de cenas). Enter envia, Shift+Enter quebra linha, e **Enter nunca aprova** um pedido. O comando do pedido aparece inteiro e literal, com caracteres de controle e bidi visíveis. Sem HTML, sem imagem remota; links só http/https, abertos fora. Não aparecem credenciais, pid, branch, JSON, nomes internos de ferramenta nem ANSI. O terminal (xterm) continua montado por trás, porque responde às perguntas iniciais da CLI.

Ajustes de 2026-12-02 (pedido do usuário):
- **Um botão só** para a IA no campo: "Claude Opus 5.5 · alto", com o ícone da IA, sem contorno. O clique abre o menu de modelo e esforço (`ModelSwitch.jsx`; no começo do chat a escolha vale para a conversa que vai abrir, com "Padrão"; na conversa aberta, trocar reinicia o agente na mesma sessão, só com ele livre e sem "modelo padrão"). IA sem troca pelo chat: o botão só mostra.
- **Contador ao vivo**: enquanto o agente trabalha, a linha de estado mostra o tempo e os tokens que o terminal mostra (`12s · ↓ 1.2k tokens`). O cliente lê a linha de status da própria tela do xterm de trás (`client/src/chat-live.js`, no máximo 4 vezes por segundo, só no modo chat); só números saem dela. No fim do turno fica "Trabalhou 1m 3s · ↓ 4.3k tokens" (só enquanto o FORGE está aberto). O total por terminal continua no cabeçalho do modo terminal.
- **Mensagem colada**: a CLI grava um texto colado longo entre `<pasted_content id="…">`; o leitor do transcript tira o invólucro (a tela mostra o que a pessoa escreveu e a fila reconhece a mensagem). Texto sintético da CLI (modelo `<synthetic>`, ex.: "No response requested." depois de uma interrupção) não aparece como resposta; erro sintético continua aparecendo.
- **Parar**: logo depois de enviar, o botão redondo vira "Parar" no mesmo lugar; por 1,5 s ele não age (um clique duplo no enviar não interrompe o agente).
- **Anexos por caminho (2026-12-03)**: botão `+` no campo abre o seletor de arquivos (documentos e fotos), exibe a lista de anexos com botão de remover antes do envio e entrega ao agente pelo caminho local (mesmo formato do arrastar-e-soltar via `dropText`, usando `forgeDesktop.pathForFile` no app desktop). Arquivos soltos no chat também entram na lista de anexos.
- **Modo de voz (2026-12-03)**: botão de microfone no campo liga/desliga a captura local de áudio via Web Audio (`AnalyserNode`, sem gravação nem envio externo) e exibe no topo da conversa um indicador com barras que acompanham o volume enquanto o usuário fala e param no silêncio, respeitando `prefers-reduced-motion` / `data-motion="reduced"` e os tokens dos temas. No Electron (`desktop/main.cjs`), a permissão `media` (apenas áudio) é liberada só para a origem local do FORGE (e no macOS pede acesso ao microfone via `systemPreferences`). Sem dependência externa ou nuvem, não há conversão automática de fala em texto ainda.

## Modo, agente padrão e menu do workspace (2026-12-01)

- **Agente padrão**: escolhido no instalador (página do NSIS, `desktop/build/installer.nsh`, grava `%APPDATA%\FORGE\install-prefs.json`, lido uma vez por `server/install-prefs.js`), no setup (passo "Agente") ou em Configurações > Preferências gerais (`ui.provider` + `ui.providerChosen`). Terminal ou conversa sem IA escolhida abre com ele (`terminals.defaultProvider`: workspace > usuário > Claude, sempre uma instalada).
- **Modo padrão**: tela inicial dentro do FORGE (uma vez, depois do setup), em `ui.view` = `chat` | `terminal` | `ask` (perguntar em cada workspace). Workspace sem escolha própria segue o padrão; com `ask`, a escolha aparece no meio da tela daquele workspace. O modo do workspace (`POST /api/workspaces/:id/settings` `{ view?, permission?, provider?, acknowledgeBypass? }`) também troca as sessões abertas dele.
- **Menu do workspace** (botão direito, "⋯", "+" e Shift+F10): adicionar terminal (por IA ou com opções: função, modelo, esforço, permissões, quantidade, terminal ou chat), nova conversa, abrir time, modo, permissões da IA, IA padrão, sessões, copiar caminho, editar, encerrar terminais, excluir (com worktrees, avisa antes e não encerra nada).
- **Permissões da IA** (`server/permissions.js`): `default` | `ask` | `edits` | `auto` | `plan` | `bypass`, só os que cada IA oferece (`providers/*.js` `permissionModes`). Acesso total: confirmação marcada, só com token de sessão, na trilha de atividade; missão e planejador nunca herdam.

## A conversa abre agentes (`open_agents`)

A conversa principal do chat e o **terminal livre** (o "+" e o Adicionar terminal, numa IA com o Maestro) usam o papel **Livre** (`assistant`, o id antigo: sem função fixa, faz o que o usuário pedir, edita, coordena, não recebe tarefas, não é vaga de time nem etapa). Eles e o Maestro têm a ferramenta MCP `open_agents` (`server/open-agents.js`): até 6 agentes, cada um com IA (instalada e com coordenação), função (`builder` | `reviewer` | `scout`), modelo e esforço opcionais (2026-12-02: só das listas fechadas da IA, pelo id ou pelo nome da tela, sem diferença de maiúsculas; fora da lista, a resposta lista os válidos; `terminals.create` confere de novo), título e tarefa. A IA nunca escolhe workspace, conta, permissão nem confirmação de configuração: vêm do workspace e da conversa de quem pediu. O cartão mostra o modelo e o esforço pedidos.

**Harness no `open_agents` (2026-12-02, pedido do usuário):** quando uma IA monta um time ou abre terminais para tarefas, quem escolhe o modelo é a tabela **Quem faz cada tarefa**; no terminal que o usuário abre à mão, a escolha é dele.
- cada agente pedido leva `task_type` (obrigatório, lista fechada dos tipos da tabela); o servidor preenche IA, modelo, esforço e função pela linha efetiva (a do usuário vence a de fábrica) e a tarefa entregue leva o tipo, as skills e o agente da linha;
- `provider`, `model` e `effort` no pedido vencem a tabela (a instrução é só preencher o que o usuário pediu; o servidor não tem como saber se ele pediu, por isso o cartão mostra "fora da tabela" com a indicação dela);
- IA da linha não instalada, ou sem o modo de permissão da conversa (plan, ask, edits): usa a IA padrão, com um modelo médio dela e o esforço da linha, e o cartão avisa; modelo ou esforço pedidos sem a IA escolhem uma IA que os tenha;
- agente de outra IA, sem o modo de permissão da conversa, é marcado no cartão; com as linhas de fábrica, tarefas de ferramentas, testes e páginas vão para o Codex, ou seja, o projeto é lido por outro fornecedor (a tabela é do usuário e pode ser trocada);
- o `send_task` para um terminal já aberto avisa quando IA, modelo ou esforço **conhecidos** não batem com a linha (terminal aberto no padrão da CLI não gera aviso);
- **time aberto pelo usuário com vaga de Maestro:** abre só o Maestro (no time pronto, com o modelo da linha "O Maestro"; no seu time, o que você escolheu na vaga). Ele vê as vagas em `list_routes` (`team`) e as monta com `open_agents` e `team_slot`, conforme as tarefas: a **IA é a da vaga**, **modelo e esforço vêm da tabela**, e as skills e a instrução do time vão junto (se a IA da vaga não puder ser usada, o cartão avisa que vão sem elas). Com a chave Worktree ligada, os agentes entram no worktree do Maestro. Time sem Maestro abre todas as vagas, como antes;
- a "Reserva" do Maestro saiu da tela e do site (nunca houve troca automática); o campo gravado continua, sem efeito;
- ainda **fora** do harness: Missões.

IA sem estado do agente (`capabilities.state === false`: Copilot, Cursor), validado com o Copilot CLI real em 2026-12-02 (2 Claude + 1 Copilot pedidos por um terminal Livre):
- a 1ª tarefa vai quando o terminal se conectou ao MCP e ficou `STATELESS_QUIET_MS` sem imprimir. Antes ela esperava um estado que nunca chega;
- o Copilot liga o MCP **antes** da pergunta "confiar nesta pasta?". Se ela estiver no fim da tela, o FORGE aperta Enter na opção padrão ("1. Yes", só nesta sessão, nada gravado), no máximo 2 vezes, e só depois cola a tarefa. Faz o mesmo que já faz com o Claude Code (`trust.js`) e o Codex (argumento); `--trust-folder` só vale no modo `-p`;
- o pane não herda `WT_SESSION`/`WT_PROFILE_ID`/`TERM_PROGRAM*` (é o xterm do FORGE, não o Windows Terminal). Sem isso, o Copilot abria a pergunta de Shift+Enter;
- `--allow-tool=<servidor do FORGE>` pré-aprova só as ferramentas do FORGE (`report_done`…), como o `--allowedTools mcp__<servidor>` do Claude Code; arquivos e comandos continuam pedindo permissão;
- o relatório automático por silêncio não fecha a tarefa enquanto houver uma pergunta ao usuário no fim da tela (`askingUser`). A tarefa fica entregue, com a nota "parou esperando você responder".

As funções de time (Maestro, Construtor, Revisor, Batedor) são o ponto de partida: o texto de cada uma diz ao agente que, se o usuário escrever no próprio terminal pedindo outra coisa (inclusive outra função), ele segue o pedido. Só o Planejador é somente leitura de verdade (bloqueado na CLI).

- O pedido aparece como **cartão na conversa** (e no painel do Maestro); nada abre antes de "Abrir". Com o Maestro autônomo, abre na hora (até 12 agentes a cada 10 minutos; o autônomo nunca confirma configuração do projeto).
- Aprovado: `POST /api/maestro/openings/:id/approve` (`{ acknowledgeProjectConfig? }`), `.../reject`. Os terminais abrem em visão terminal, com worktree automático, e cada tarefa é entregue sozinha quando o agente fica pronto (as regras de `busyReason`); desistindo, volta a pedir aprovação. O relatório volta digitado na conversa e aparece como "Relatório de <agente>".
- O Assistente só vê e só manda tarefas aos terminais do próprio workspace; ninguém manda tarefa para a conversa.

## Limites conhecidos

- Respondido primeiro no terminal, o cartão só sai quando a ferramenta termina (a CLI não avisa antes); a resposta tardia é inofensiva.
- Um rascunho deixado no campo do terminal é juntado à mensagem; a conversa mostra o que de fato foi enviado.
- O texto aparece por bloco, não letra a letra.
- Ainda não há: transcrição automática de fala em texto no modo de voz (sem dependência externa/nuvem), chat das outras IAs, e a conversa da equipe com o Maestro como principal.
