# Site v3: simulações densas do app real — briefing

Continua `docs/site-redesign-brief.md` e `docs/site-redesign-brief-v2.md` (regras de veracidade, acessibilidade, reduced-motion, build só em pasta temporária, sem commit/push/instalação, só `site/`). Sincronize a worktree com o `main` antes.

## Feedback do usuário sobre a v2
"Ainda está cru. Precisa de **mais densidade e aprofundamento**: essas telas, panes e workflows estão simples demais. Faça panes e workflows **reais, como simulações no app real**." Ele deixou duas capturas na raiz do repositório (leia as imagens com a ferramenta de leitura):
- `Captura de tela 2026-12-09 171342.png` — INSPIRAÇÃO de outro produto: janela inteira de app (barra lateral com sessões, status, branch e tempo; conversa com o pedido, "Worked for 20s", linha "4 subagents · 4 working" com ícones empilhados das IAs, "Waiting on 4 subagents … Stop"; compositor com modelo/esforço; painel lateral com worktree, branch, Commit, Changes +0 −0 e **"Lineage · 4 running"** com tarefas e cronômetros). Copie o NÍVEL de densidade e realismo, nunca o desenho nem o texto.
- `mostrar-tokens-melhorar-ux-ui.png` — o FORGE REAL (escuro): barra lateral (Início, Missões, Terminais, Sessões, Workspaces com sessões e estado), abas, barra superior (Worktree, tokens, "Maestro autônomo"), conversa com itens recolhíveis "Rodou 5 comandos ›", compositor com chip da IA + modelo + esforço e a faixa "acesso total", painel direito (Preview / Equipe com "Assistente · executando · agora"), barra de status no rodapé (limites "4% 4h 30m · 57% 4d 15h", "1 executando", "1/50", "conectado", "Live"). **As simulações do site devem parecer ESTA janela**: leia também `client/src/forge.css` e os componentes de `client/src/components/` (TerminalGrid, panes, status, MaestroPopover, Flow*, harness) para pegar rótulos, tokens de cor, tipografia e estados REAIS em português.

## O que construir
Um componente `AppWindow` (moldura do FORGE: barra de título "FORGE", barra lateral, abas, barra superior, painel direito opcional, barra de status com limites por IA) e **cenas com roteiro** (linha do tempo determinística, em loop, pausável, estado final estático em reduced-motion; começam ao entrar na tela e param fora dela). Densidade alta: tipografia pequena (11–13 px) nas janelas, mono nos terminais, muitos detalhes plausíveis, tudo com os **logos reais das IAs** (`AiLogo.jsx`). Nada de boneco fora do hero.

Cenas (um "tour do produto" com abas ou rolagem guiada: texto à esquerda explicando 2–3 pontos, a janela à direita trocando de cena; cada cena com legenda "Demonstração ilustrativa"):
1. **Terminais em paralelo**: grade 2×3 de panes. Cada pane: logo da IA, papel (Maestro/Construtor/Revisor/Batedor), modelo·esforço, chip da branch/worktree, tokens, estado com ponto colorido e tempo correndo; corpo com saída de terminal REALISTA (Read/Edit/Bash, diff + e − coloridos, saída de testes, spinner "Pensando…", um banner "Permitir?" que aparece e é aprovado). Painel "Equipe" à direita com tarefas, cronômetros subindo e `report_done` chegando; status bar com barras de limite.
2. **Maestro no chat**: o pedido do usuário → resposta do Maestro ("Vou dividir em 4 partes…") → itens recolhíveis "Rodou 3 comandos" → cartão de aprovação de envio das tarefas (tipo de tarefa new-feature / write-tests / review-code, IA, modelo, esforço) → linha "Aguardando 4 agentes · 4 trabalhando" com ícones empilhados e botão Parar → relatórios chegando e o Maestro resumindo. Painel direito "Equipe" com cronômetros.
3. **Missões (workflow em etapas)**: lista/grafo de etapas com dependências, faixas em paralelo, comando de verificação por etapa, status (concluída, rodando, aguardando, verificando), progresso, agenda, botão "Aceitar / Recusar / Continuar" (a decisão é humana), diff resumido e checagem de conflitos; avance etapa por etapa.
4. **Quem faz cada tarefa (harness)**: tabela por grupo de tarefas (as 16 reais, de `server/harness.js`) com logo da IA, modelo, barras de esforço, skills em chips; uma linha é editada ao vivo (troca de IA/modelo) e mostra "mudou".
5. **Contas e limites**: barra de status e painel com várias contas, janela de 5 h e semana, consumo por agente, "Retomar de onde parou".
Reaproveite o que servir de `sections/` atual, mas as telas simples (Panes/Maestro/mini-visuais) devem ser SUBSTITUÍDAS por estas cenas. A grade de Recursos pode ficar como índice curto que aponta para as cenas.

## Regras de verdade
Rótulos, estados e fluxos têm de existir no app (confira no código do `client/` e do `server/`); números e nomes de projeto são claramente fictícios e marcados como ilustrativos; nada de métricas de mercado, depoimentos ou funcionalidades que o app não tenha.

## Responsivo e desempenho
Sem rolagem horizontal de 360 a 1920 px. Em telas estreitas use variantes compactas (menos panes, sem barra lateral) em vez de encolher tudo. Animações com transform/opacity e `requestAnimationFrame` único por cena; pausam fora da tela, com o botão de pausar e em `prefers-reduced-motion`.

## Entrega
`report_done` com seções/cenas finais, arquivos criados/alterados/removidos, de onde veio cada rótulo (arquivo do app), o que cortou por não ser verdade e como conferiu (390, 768 e 1440 px, sem erro de console, build em pasta temporária).
