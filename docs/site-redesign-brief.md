# Refazer a página inicial do site (site/) — briefing

Dono dos arquivos: um único construtor. Só mexa em `site/` (e, para ler, em `client/src/cast.mjs` e `client/src/components/Boneco.jsx`). Não toque em `client/`, `server/`, `data/`, `desktop/`.

## Objetivo
Página inicial NOVA do FORGE (pt-BR), chamativa, limpa e com personalidade, onde os **bonequinhos das IAs** são os protagonistas e se mexem o tempo todo. Referências de clima (NÃO copiar nem misturar): themaestri.app/pt-br (produto no centro, mural, comparação "sem/com"), orca.dev (limpo, produto real em janelas), t3.codes/pt-br (título gigante, frases de efeito, tom irreverente). Nosso visual é próprio.

## Decisões de design (já tomadas)
- **Sem ferreiro, sem bigorna, sem pixel art, sem florestas.** Remova `site/src/components/smith/` e tudo que o usa.
- Página **clara**: fundo creme/papel quase branco, **texto gigante** em preto-tinta (Geist, já em `public/assets/fonts`), muito espaço em branco. A cor vem SÓ dos bonecos (saturada) e de janelas escuras do app (demos) que contrastam com o fundo claro. Sem glow/neon, sem degradê chamativo, sem sombras pesadas. Cantos médios (12–16 px), bordas finas.
- Títulos enormes (clamp até ~8–9rem no hero), frases curtas e com humor leve. Tudo em português do Brasil.
- Uma página curta: cada seção tem UMA ideia. Nada de repetir fluxos/papéis/demos.

## Os bonecos (fonte única)
`client/src/cast.mjs` (formas, cores, olhos, `shades`, `moodOf`) e `client/src/components/Boneco.jsx` (SVG com humores: idle respira/pisca, work pulinhos, wait, done "^^", err "x", off dorme). O site é independente do app: **copie** esses dois para `site/src/cast/` (mantenha os mesmos dados; o CSS dos humores `bnc-*` está em `client/src/login.css`: traga o trecho necessário). São 10 IAs: claude, codex, gemini, cursor, copilot, antigravity, grok, kimi, kiro, opencode.

## Seções e animações (use `motion`, já instalado; CSS para os loops)
1. **Nav** fina: logo FORGE, links (Produto, Preços, FAQ), botão Baixar.
2. **Hero**: título gigante (ex.: "Seus agentes de IA, finalmente trabalhando juntos."). Os 10 bonecos **caem do alto e quicam** até o chão da dobra, depois ficam em idle; os **olhos seguem o cursor**; clicar num boneco faz ele pular e trocar de humor; em celular, toque. Subtítulo curto + botões de download (reaproveite `DownloadButtons.jsx`).
3. **A turma**: uma linha/mural onde cada boneco mostra o nome da IA ao passar o mouse/tocar, com a frase "Todas as suas assinaturas, numa janela só" (use só o que `data.js` já afirma).
4. **Panes em paralelo**: janela escura do app (reaproveite `sections/hero/AppDemo.jsx`/`demos/panes.js` se ficarem limpos) com o boneco de cada IA no cabeçalho do pane indo de `work` para `done` conforme o script.
5. **O Maestro**: título gigante ("Um Maestro divide. O resto faz."). Animação ao rolar: o boneco do Claude no centro lança balões de tarefa para 4–5 outros; cada um vai a `work`, volta com um ✓ (`done`) e o Maestro "junta" o resultado.
6. **Bento enxuto** (3–4 cartões, cada um com um mini boneco animado): cópias isoladas do código (worktrees), "quem faz cada tarefa" (a tabela do harness), aprovação e revisão antes de integrar, consumo/limite das contas.
7. **Preços** (reaproveite `Pricing.jsx`/`Billing.jsx`; valores em `data.js`/`matrix.js`: não invente nenhum), **FAQ**, **CTA final** com a turma comemorando (humor `done`, pulinhos em onda) e rodapé com os links legais (`termos.html`, `privacidade.html`, `reembolso.html`: NÃO altere essas páginas).

## Regras
- Veracidade: nada de depoimentos, estrelas do GitHub, contagem de usuários ou números inventados. Só afirmações já presentes em `data.js`/seções atuais.
- Acessibilidade: bonecos decorativos (`aria-hidden`); texto real e legível; foco visível; contraste AA no texto. Respeite `prefers-reduced-motion` (sem queda/quique/loops; deixe estático).
- Responsivo de 360 px a 1920 px, **sem rolagem horizontal**. Animações leves (transform/opacity), sem bibliotecas novas.
- Sem lista de espera; os botões de download seguem como estão hoje.
- Não instale dependências. Não faça commit nem push. Não publique nada.

## Como verificar
- `cd site && npx vite build --outDir <pasta temporária> --emptyOutDir` (NUNCA em `site/dist`); apague a pasta depois.
- Rode `npm run dev` do site numa porta livre (ex.: `npx vite --port 5199`) só para olhar; encerre-o ao terminar. Confira 390, 768 e 1440 px.
- Relate no `report_done`: arquivos criados/alterados/removidos, o que foi reaproveitado, o que ficou de fora e como conferiu.
