# Site v2: menos bonecos, mais produto e direção — briefing

Continua o `docs/site-redesign-brief.md` (leia-o: regras de veracidade, acessibilidade, reduced-motion, build em pasta temporária, sem commit/push/instalação). Só mexa em `site/`. A v1 já está no `main` (commit 47653be); sincronize a sua worktree com o `main` antes de começar.

## O que o usuário disse (feedback sobre a v1)
- "TUDO tem bonecos, isso não é bom." Gostou **só** da animação inicial dos bonecos **caindo de cima**: mantenha-a no hero, e **somente lá**.
- "Preciso dos **ícones reais das IAs** nas simulações de panes."
- "Falta mostrar **funcionalidades** do FORGE. Está clean, mas falta **informação e direção**."

## Regras novas
1. **Bonecos (`src/cast/`) só no hero** (queda, quique, olhos que seguem o cursor, clique troca o humor). Em todo o resto: nenhum boneco. Remova-os de Nav/Footer (a marca vira só o texto FORGE em peso forte, sem figura), Turma, Panes, Maestro, Bento e FinalCta.
2. **Ícones reais das IAs** (Claude, Codex/OpenAI, Gemini, Cursor, Copilot, Grok, Kimi, Kiro, OpenCode, Antigravity…): o app já tem as formas oficiais em `client/src/components/ProviderLogo.jsx` (e cores em `client/src/provider-catalog.js`, já ligado por `@forge`). Crie `site/src/components/ui/AiLogo.jsx` que reaproveite essas formas (copie os dados de path; não importe componentes do app que dependam de store/CSS dele). Quem não tem forma oficial usa o selo com a inicial, como no app. Use os logos em: cabeçalho de cada pane, faixa "Funciona com", diagrama do Maestro, tabela do harness, cartões de recursos.
3. **Nada de personagens decorativos.** A graça agora vem do produto: janelas do app, linhas de terminal digitando, estados (trabalhando/aguardando/concluído) com os logos reais, fluxos desenhados com linhas e pulsos. Animações elegantes, leves, com `prefers-reduced-motion` e o botão de pausar respeitados.
4. Mantenha: página clara (fundo creme), títulos gigantes, janelas escuras do app como contraste.

## Estrutura da página (nesta ordem; cada seção com id e item no menu)
Menu: Como funciona · Recursos · Preços · FAQ · [Baixar].
1. **Hero**: título gigante + subtítulo + botões de download; a turma de bonecos cai (única aparição). Abaixo, faixa **"Funciona com"** com os logos reais de todas as IAs do catálogo (`AIS` em `data.js`), cada um com o nome.
2. **O problema e a saída** (curto): "Vários agentes, sem caos". Comparação Sem/Com em duas colunas (texto enxuto, sem inventar números): sem = abas soltas, contexto copiado à mão, um agente pisa no outro; com = terminais lado a lado, cópias isoladas, Maestro dividindo, você aprovando.
3. **Como funciona** (3 passos numerados, cada um com uma mini-cena de UI): Peça → Aprove → Receba (textos de `git show 47653be^:site/src/sections/HowItWorks.jsx`, pode afinar).
4. **Vários terminais ao mesmo tempo**: a janela escura com 6 panes e **logo + nome real de cada IA no cabeçalho**, estados e linhas de terminal animadas; legenda "Demonstração ilustrativa".
5. **O Maestro**: diagrama limpo: pedido → Maestro (logo do Claude) → 4–5 agentes (logos reais) → revisão (outra IA) → branch pronta para integrar; linhas com pulsos viajando, cada nó indo de "trabalhando" a "concluído". Sem personagens.
6. **Recursos** (o coração que faltava): grade de 8 a 10 cartões, cada um com título curto, 1–2 linhas e um mini-visual de UI (CSS/SVG animado), marcando "Grátis" ou "Pro" onde `data.js` disser. Tudo precisa ser verdadeiro e estar em `data.js`, no FAQ ou no código das seções antigas (`git show 47653be^:site/src/sections/{Features,Cockpit,ChatMode,Security,Compare,Underground}.jsx` para copiar texto): terminais em paralelo (4 grátis, até 50 no Pro) · Maestro que divide e manda tarefas com a sua aprovação · "Quem faz cada tarefa" (16 tipos de tarefa por IA, modelo e esforço; o mini-visual é a tabela com logos reais) · cópias isoladas do código (worktrees) · revisão por outra IA antes de integrar · missões em etapas (Pro: até 12 etapas, 4 em paralelo, com verificação e agenda) · modo chat ou terminal na mesma sessão · contas e limites (janela de 5 h e semana, consumo por agente, várias contas) · skills e agentes personalizados (Pro: 17 skills, até 20 agentes) · times montados vaga por vaga · volta de onde parou.
7. **Roda na sua máquina** (faixa curta): local em 127.0.0.1, sem chave de API (usa as assinaturas que você já paga), seu código não passa por servidor do FORGE. Só o que o FAQ já afirma.
8. **Preços**, **FAQ**, **CTA final** (texto gigante + botões, sem bonecos) e rodapé com os links legais (não altere `termos.html`, `privacidade.html`, `reembolso.html`).

## Veracidade e verificação
- Nenhum número/depoimento novo. Quando algo for ilustrativo, escreva "Exemplo ilustrativo".
- Verifique o que mostra contra `data.js`, o FAQ e o código das seções antigas; no que duvidar, corte.
- Build só em pasta temporária; veja a página em 390, 768 e 1440 px (Edge headless/CDP serve); sem rolagem horizontal, sem erro de console. Apague servidores e perfis temporários que criar.
- No `report_done`: seções finais, arquivos criados/alterados/removidos, de onde veio cada logo, o que cortou por não poder afirmar, e como conferiu.
