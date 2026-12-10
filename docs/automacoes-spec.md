# Automações (bots)

Um lugar só na barra lateral: **Automações**. O usuário cria **bots** (agentes especialistas: consulta, pesquisa, consultoria, disparo de mensagens, rotinas automáticas ou semi) e conversa com eles como num chat. Cada bot tem boneco, nome, descrição do papel, cérebro (IA, modelo, esforço), rotinas agendadas e, quando precisa, um **navegador próprio** que o usuário vê só no *preview*.

Referência de uso: OpenBot (capturas `design-automacoes*.png`, `popup-design-automacao-modelos-effort.png`). Os bonecos são os do elenco do FORGE (`client/src/cast.mjs`).

## O que NÃO é
- **Não é terminal** e não tem workspace, worktree, papel de time nem Maestro. Nada da logística do Cockpit.
- **Não é Missão.** Em Missões já existe "automação" (missão agendada, `flow.kind === 'automation'`): continua como está. Bot é outra coisa (agente permanente com conversa). A interface diz "Automações" só para bots; as missões agendadas seguem em Missões.
- **Não aparece no computador do usuário.** O navegador do bot é headless: nenhuma janela, nenhum clique no PC dele. Só o preview mostra.

## Decisões (✱ = confirmada pelo usuário em 2026-12-10)
1. **Motor do bot** ✱ (fase 2): SÓ a CLI de IA que o usuário já tem (conta, modelo e esforço das listas do FORGE), em modo **não interativo** dentro da pasta do bot, sem PTY visível; a conversa continua com `--resume`. Fase 2 só Claude Code (como o chat completo hoje); as outras IAs entram depois. Nenhuma API paga nem chave própria: o bot nunca chama a API direto.
2. **Dados do bot**: `<dataDir>/bots/<id>/` (arquivos, memórias, perfil do navegador, transcrição). Registro em `db.bots`. Nada do bot toca pastas de projeto do usuário, salvo se ele liberar (permissão "Pastas").
3. **Preview** ✱ (fase 4): Chromium headless por bot (Edge/Chrome do sistema, o mesmo achado que já usamos nos testes), perfil **persistente** em `bots/<id>/browser` (o WhatsApp Web continua logado), controlado por ferramentas MCP `browser_*` oferecidas só ao bot. O quadro vai ao painel por *screencast* do DevTools (JPEG por SSE); clique e teclado do preview voltam como entrada do DevTools (para escanear o QR, resolver captcha, assumir). Sem Chromium instalado: aviso claro e o bot segue sem navegador; o aviso **pergunta se o usuário quer que o bot do chat instale o navegador por ele** (o bot propõe o comando e só instala depois do sim explícito dele, como qualquer ação com efeito).
4. **Rotinas**: intervalo ("a cada N h"), diária, semanal, mensal e cron de 5 campos. Módulo puro novo (`bot-schedule.js`) no estilo de `flow-schedule.js`: só roda com o servidor no ar, horário perdido é pulado e registrado, rotina em execução no horário é pulada, nada roda no boot, disparo nunca duplica.
5. **Bots conversam entre si**: ferramentas MCP `bot_list` e `bot_send` (entrega como mensagem ao outro bot). Limites contra laço: profundidade máxima, no máximo N mensagens por minuto por par e por rodada, e aviso visível ao usuário em toda conversa entre bots; envio automático só entre bots que o usuário marcou como "podem se falar".
6. **Segurança**: o bot só enxerga a própria pasta, o próprio navegador e as ferramentas MCP que o usuário liberou. Sem segredos em prompts; credenciais ficam no perfil do navegador. Ações com efeito externo (enviar mensagem, comprar, publicar) seguem a permissão do bot: "Perguntar antes" (padrão) ou "Acesso completo" (opt-in explícito, como no resto do FORGE).

## Modelo de dados
```
Bot = { id: 'bot_xxxxxxxx', name, title?, description,        // description = quem é e qual o papel (vira a instrução base)
  avatar: { cast: 'claude'|'codex'|…, color: '#rrggbb' },       // boneco do elenco + cor
  brain: { provider, model, effort, accountId?, fallbacks: [{ provider, model, effort }] },
  instructions?, permission: 'ask'|'full', canTalkTo: [botId],
  routines: [Routine], notify: 'default'|'none'|…, createdAt, archived?, pinned?, hidden? }

Routine = { id, title, prompt, enabled, schedule: { kind: 'interval'|'daily'|'weekly'|'monthly'|'cron', … }, state: scheduleState }
Run = { id, botId, routineId?, startedAt, endedAt?, status: 'running'|'ok'|'failed'|'skipped', summary?, error? }
Conversa = transcrição por bot (itens: user | text | tool | routine | notice), no mesmo formato do chat do FORGE, para reaproveitar a tela.
```

## API (interface; tudo sob `/api/bots`, com as guardas que já existem: Host, Origin, token de sessão)
- `GET /api/bots`, `POST /api/bots`, `GET|PATCH|DELETE /api/bots/:id`, `POST /api/bots/:id/duplicate`
- `GET /api/bots/:id/chat?since=`, `POST /api/bots/:id/chat/messages`, `POST /api/bots/:id/chat/stop`
- `GET|POST /api/bots/:id/routines`, `PATCH|DELETE /api/bots/:id/routines/:rid`, `POST …/run` (rodar agora)
- `GET /api/bots/:id/preview` (estado) e `…/preview/stream` (SSE com quadros), `POST …/preview/input`
- SSE geral `/api/bots/stream`: campainha `bot`, `run`, `chat`.

## Interface
- Barra lateral: item **Automações** (ao lado de Cockpit e Missões). Dentro: lista de bots à esquerda (busca, boneco, nome, última mensagem, data), centro o chat, direita o painel do bot (Nome, Título, Descrição, Cérebro, Cor, Instruções, Memórias, Habilidades, Arquivos, Rotinas, Permissões, Notificar) e o **Preview** como aba ao lado do painel.
- Criar bot: boneco + cor (grade de cores), nome, "em que este agente deve ajudar", modelo e esforço (o mesmo seletor do FORGE), e **sugestões** prontas (assistente de e-mail, pesquisador, consultor, disparador de mensagens, organizador, tutor…).
- Menu do bot: fixar, marcar como não lido, silenciar, abrir em nova janela, mover, editar, duplicar, ocultar, excluir (com confirmação).
- Visual: o do app (token de cor, tema, Inter), boneco do elenco no lugar do avatar.

## Fases (cada uma entrega algo usável e testado)
1. **Fundação**: `bots-store`, rotas CRUD, página Automações (lista, criar, editar, boneco e cor, sugestões, menu), sem execução. Testes de contrato e de interface pura.
2. **Chat do bot** ✱: motor headless (Claude), histórico, parar, modelo e esforço, instruções a partir da descrição. Streaming no chat.
3. **Rotinas**: `bot-schedule.js`, execução pelo mesmo motor, cartões no chat ("Rotina atualizada / concluída / falhou"), ligar e desligar, rodar agora, notificação.
4. **Preview e navegador** ✱: Chromium headless, ferramentas `browser_*`, screencast e entrada, perfil persistente.
5. **Conversa entre bots**: `bot_list`/`bot_send`, limites e aviso.
6. **Memórias, habilidades, arquivos, modelos de reserva, outras IAs, publicar/duplicar agente.**

## Critérios de aceite da fase 1
- Criar, editar, duplicar, ocultar e excluir bot; persiste entre reinícios; falha de gravação desfaz o estado parcial (`saveOrThrow` + rollback).
- A página Automações abre pela barra lateral sem tocar em terminais, workspaces nem Missões.
- Bonecos e cores vêm do elenco; o formulário valida nome e descrição.
- `npm test` verde; nenhum teste usa o banco real; build do cliente em pasta temporária sem erro.

## Contrato da fase 1 (fixo: servidor e interface seguem isto)
Erros sempre `{ error: 'texto em português', code?: 'slug' }`. Máximo 100 bots. `cast` é o id de um boneco de `client/src/cast.mjs` (`CAST`, 10 hoje); `color` é `#rrggbb`.

```
Bot = { id: 'bot_' + 8 hex, name, title, description, instructions,
  avatar: { cast, color }, brain: { provider, model: string|null, effort: string|null, accountId: string|null, fallbacks: [] },
  permission: 'ask', canTalkTo: [], routines: [],            // routines e canTalkTo existem desde já, vazios (fases 3 e 5)
  pinned: false, hidden: false, muted: false, unread: false,
  lastMessage: null | { text, at }, createdAt, updatedAt }     // lastMessage é sempre null na fase 1
```
- `GET /api/bots` → `{ bots: Bot[] }` (sem os `hidden`; `?hidden=1` inclui). Ordem: fixados primeiro, depois `updatedAt` decrescente.
- `POST /api/bots` `{ name (1–60), description? (≤2000), instructions? (≤8000), title? (≤120), avatar?: { cast?, color? }, brain?: { provider?, model?, effort? } }` → 201 `{ bot }`. Sem `avatar`: boneco e cor sorteados; sem `brain.provider`: o `provider` padrão das preferências, senão `claude`. 400 `invalid` com a mensagem do primeiro campo ruim; 409 `limit` no 101º.
- `GET /api/bots/:id` → `{ bot }` (404 `not_found`).
- `PATCH /api/bots/:id` com qualquer subconjunto de `name, title, description, instructions, avatar, brain, pinned, hidden, muted, unread` → `{ bot }`. Campos desconhecidos são recusados (400). `permission`, `routines`, `canTalkTo`, `id` e datas NÃO mudam por aqui na fase 1.
- `DELETE /api/bots/:id` → `{ deleted: true }`; remove também a pasta `<dataDir>/bots/<id>/` (só dentro de `<dataDir>/bots`, nunca fora).
- `POST /api/bots/:id/duplicate` → 201 `{ bot }` (nome "X (cópia)", mesmo avatar e cérebro, sem fixar, `lastMessage` nulo).
- Persistência em `db.bots` (array) com `saveOrThrow` + rollback; criar a pasta do bot é parte da criação (falha desfaz). Sem SSE na fase 1: a interface busca de novo depois de cada mudança.

## Adiado da fase 1 (decidido na revisão)
- Menu do bot: "Abrir em nova janela" e "Mover para" ficam para quando houver pastas de bots e janelas separadas (não fazem sentido sem chat).
- Seletores de boneco e cor ainda sem setas do teclado entre as opções (cada uma é um botão alcançável por Tab).
- Se a lista falhar ao recarregar depois de criar, o aviso aparece, mas ainda sem botão "Tentar de novo".

## Fase 1b: painel completo do bot (contrato novo, 2026-12-10)
Pedido do usuário depois de ver a fase 1: o painel de edição precisa de **Permissões, Pastas, Rotinas e Uso**, o seletor IA/modelo/esforço fica do jeito do popup de referência, sem barras de rolagem visíveis (rola só com o mouse), ícones maiores e animações fluidas e discretas.

Campos novos do `Bot` (todos entram em `PATCH /api/bots/:id`, exceto `routines`, que tem rotas próprias, e `usage`, só leitura):
```
permission: 'ask' | 'full'                 // 'full' só com { permission: 'full', acknowledgeFull: true } no PATCH (opt-in explícito); voltar para 'ask' não pede nada
folders: [{ workspaceId }]                 // workspaces já cadastrados em que o bot pode trabalhar (máx. 5; vazio = só a pasta do próprio bot); id inexistente => 400
```
Rotinas (`routines`; executar vem com o chat do bot; por ora são guardadas, validadas e têm o próximo horário calculado):
```
Routine = { id: 'rt_' + 8 hex, title (1–80), prompt (1–4000), enabled: true,
  schedule: { kind: 'interval', everyHours: 1–168 }
          | { kind: 'daily', time: 'HH:MM' }
          | { kind: 'weekly', days: [0–6, domingo = 0], time }
          | { kind: 'monthly', dayOfMonth: 1–28 | 'last', time }
          | { kind: 'cron', expr: '5 campos (minuto hora dia-do-mês mês dia-da-semana)' },
  nextRunAt: ISO | null (calculado pelo servidor a partir de agora; null se desligada), createdAt, updatedAt }
```
- `GET /api/bots/:id/routines` → `{ routines }`; `POST` (título, prompt, schedule, enabled?) → 201 `{ routine }`; `PATCH …/:rid` (qualquer subconjunto) → `{ routine }`; `DELETE …/:rid` → `{ deleted: true }`. Máx. 20 por bot. Erros `{ error, code }` (400 `invalid`, 404, 409 `limit`).
- Horários no fuso do computador; função pura `nextRun(schedule, fromMs)` em `server/bot-schedule.js` (cron de 5 campos com listas, faixas e passos, sem segundos), com testes, inclusive virada de mês, dia 29–31 e horário de verão.

Uso (`GET /api/bots/:id/usage` → `{ usage }`; zerado enquanto o chat não existe, mas o formato já é este):
```
usage = { inputTokens, outputTokens, runs, updatedAt,           // entrada + saída, como o terminal mostra; cache fora
  byModel: [{ provider, model, effort, inputTokens, outputTokens, runs }] }
```
`GET /api/bots` e `GET /api/bots/:id` passam a trazer `permission`, `folders`, `routines` e um `usage` resumido (`inputTokens`, `outputTokens`, `runs`).
Duplicar copia `permission: 'ask'` (nunca herda o acesso completo), `folders` e rotinas desligadas.
