# Painel do agente, v2 (correções e redesenho das seções)

Referências: prints `Captura de tela 2026-12-09 223727.png` e `223745.png` (os dois defeitos) e `224136.png` (inspiração: linhas agrupadas com ícone, nome, valor e seta). O usuário vai colocar mais inspirações na raiz do repositório; olhe os PNG mais novos.

## Defeitos
1. **Sem botão "…" (Ações) na tela de editar o agente.** Hoje ele abre um menu que vaza para a direita e deixa uma faixa em branco. As ações (fixar, ocultar, duplicar, excluir...) ficam só na lista e no menu de contexto. Se Excluir/Duplicar precisarem existir na edição, que sejam linhas discretas no fim do painel, nunca um popover.
2. **Seletor de IA/modelo/esforço (BrainSelect)** abre um popover mais largo que o painel: o painel inteiro se desloca e sobra uma lateral em branco. O popover tem de caber SEMPRE na viewport e no painel: posição fixa calculada, largura máxima = espaço disponível (com margem), abre para cima se faltar espaço embaixo, no celular vira folha inferior. Nenhum elemento pode criar rolagem horizontal; `overflow-x: hidden` no painel e conferir `scrollWidth == clientWidth`.

## Redesenho (inspiração do print 3)
Depois do cabeçalho (boneco, nome, título, descrição), as seções viram **linhas de lista agrupadas** em cartões com divisores, cada uma com ícone de 18 px, nome, valor atual à direita (cinza) e seta; clicar abre a **subtela** com botão Voltar (animação de deslizar já existente), em vez de seções que expandem no lugar:
- **Cérebro**: linha "Modelo" com IA, modelo e esforço (abre o seletor corrigido).
- **Sabe**: Instruções (linha com resumo e subtela com o campo grande).
- **Faz**: Rotinas ("2 configuradas", próxima execução), Uso (tokens e execuções).
- **Regras**: Permissões ("Pergunta antes" ou "Acesso completo"), Pastas ("Só a do agente" ou "2 pastas").
Cada subtela: título, descrição de uma linha, o controle (as seções existentes viram o conteúdo da subtela: PermissionsSection, FoldersSection, RoutinesSection, UsageSection), estado vazio com ação clara. Melhore o conteúdo: Permissões como dois cartões grandes selecionáveis com ícone e explicação do que o agente pode fazer em cada um; Pastas com o caminho curto, ícone de pasta, adicionar com busca entre os workspaces; Rotinas com cartões, liga/desliga e "próxima execução"; Uso com números grandes e barra por IA/modelo. Tema escuro e claro, sem barras de rolagem visíveis, movimento só transform/opacity e desligado com prefers-reduced-motion.

## Aceite
Sem faixa em branco em nenhuma tela do painel nem com o seletor aberto (1440x900 e 390x844, escuro e claro, conferido no Edge headless); `scrollWidth == clientWidth`; teclado e foco; testes de lógica pura em `server/test/bots-view.test.mjs`.
