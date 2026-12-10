# Fase 1b, interface parte C: movimento e UX

Pedido do usuário: animações **fluidas e limpas, minimalistas mas que dê para perceber**, e UX/UI pensados em quem usa. Vale para a página Automações inteira (`client/src/pages/Automations.jsx`, `client/src/components/bots/*`, `client/src/bots.css`). **CSS puro** (sem biblioteca nova), só `transform` e `opacity`, durações de 120 a 260 ms, curvas suaves (tokens de easing no topo do `bots.css`), tudo desligado com `prefers-reduced-motion`.

## Movimento
1. **Painel e centro**: o painel do bot entra deslizando de leve e com fade; ao trocar de bot o conteúdo faz crossfade curto, sem pulo de layout.
2. **Lista**: item novo entra (fade + altura), item removido sai (fade + recolhe), fixar/desafixar move o item para a nova posição com transição suave (técnica FLIP, sem biblioteca); hover e seleção com transição de cor.
3. **Popovers, menus e diálogos**: o seletor de IA/modelo, o menu do bot e os diálogos aparecem com fade e escala de 0,98 a 1 saindo do ponto de origem, e fecham mais rápido do que abrem.
4. **Seções do painel** (Permissões, Pastas, Rotinas, Uso): recolhem e expandem com altura animada; o seta gira; o resumo do cabeçalho muda com fade.
5. **Controles**: o switch das rotinas desliza; o botão tem resposta ao clique (escala 0,97); a troca de cor do boneco transiciona a cor (não pula); o anel de seleção das cores e dos bonecos anda de uma opção para outra.
6. **Boneco**: parado, respira de leve e pisca de vez em quando (sem distrair); ao criar o bot dá um pulinho; o boneco do cabeçalho do painel reage à troca de cor.
7. **Estados**: o botão Salvar vira "Salvo ✓" por ~1,2 s; campo com erro faz um tremor curto uma vez; a lista carregando mostra esqueleto (skeleton) em vez de vazio; erro de rede com botão "Tentar de novo".

## UX
- A barra Salvar/Descartar só aparece quando há mudança e fica fixa no rodapé do painel; Ctrl+S salva, Esc descarta ou fecha o que estiver aberto.
- Trocar de bot com alteração não salva pergunta antes (Salvar, Descartar, Voltar), em uma linha.
- Ordem do painel: identidade (boneco, nome, título, descrição, instruções), Cérebro, Permissões, Pastas, Rotinas, Uso. Cada seção recolhível com resumo no cabeçalho ("Pergunta antes", "2 pastas", "3 rotinas, a próxima hoje 18:05", "12,4 mil tokens").
- Foco inicial coerente em cada tela e diálogo; ordem de Tab lógica; foco volta a quem abriu.
- Estados vazios com uma ação clara; textos curtos, em português, sem jargão; erros que dizem o que fazer.
- Conferir 1440x900 e 390x844, tema escuro e claro, e que nada anima fora do que está aqui.
