# Site do FORGE

Landing page e páginas legais do FORGE, a ADE para trabalhar com agentes de IA todo dia usando as assinaturas que a pessoa já paga. Só em português.

**Stack:** React 18 + Vite 7 + Tailwind CSS 4 + [motion](https://motion.dev) (animações). Pacote próprio (`site/package.json`), independente do app (`client/`) e do servidor. O visual é **pixel art desenhada por código** (sem imagens e sem dependências extras): a página é um passeio por um mundo de fantasia **à noite**, em que só o fogo, as janelas, as lanternas e a lua estão acesos.

## Comandos

```bash
cd site
npm install        # só na primeira vez
npm run dev        # servidor de desenvolvimento (porta 5180, ou a próxima livre)
npm run build      # gera site/dist (estático: suba esta pasta na hospedagem)
npm run preview    # serve o site/dist para conferir o build
```

O `site/dist` não vai para o Git.

## Estrutura

- `index.html` + `src/main.jsx` + `src/App.jsx`: a landing. As seções ficam em `src/sections/`, na ordem de `App.jsx`: Hero (vale da forja), Underground (IAs e a janela do app), Como funciona (campina), Cockpit (ilhas voadoras), Tarefas (bosque), Recursos (salão da guilda), Harness (sala das máquinas), Agentes e equipes (pátio de treino), O ferreiro (forja), Missões (caverna de cristais), Comparação (estrelas), Segurança (castelo), Planos (feira noturna; some com `PLANOS` vazio), Perguntas (montanhas), Chamada final (lua cheia) e Rodapé. Cada seção tem o `id` usado pelo menu.
- `src/pixel/`: o motor e as cenas, **só do site** (o app é minimalista e não usa cenas). `core.js` (buffer de pixels, pontilhado Bayer, ruído), `paint.js` (paletas e peças: céu com raios, nuvens, montanhas, árvores, pedra, cristais), `player.js` (monta a cena, sempre em escala inteira; pausa fora da tela e vira um quadro parado com movimento reduzido), `PixelScene.jsx` (o componente React) e `scenes/`. Uma cena é `cena(W, H)`, que pinta as camadas paradas e devolve `draw(g, t, props)`. Tudo é determinístico: a mesma semente dá o mesmo desenho.
- `src/index.css`: tema do Tailwind (índigo, luar e ouro, cantos retos, cores de estado do app), fontes (Jersey 10 nos títulos, Geist no texto) e as molduras: `.pix`, `.panel` (escuro), `.parch` (placa noturna). À noite, `nightfall()` (`src/pixel/paint.js`) escurece o que foi pintado e deixa acesas só as cores de fogo e janela.
- `src/sections/demos/`: o que alimenta as demonstrações interativas: `panes.js` (o que cada terminal do Cockpit escreve), `teams.js` (papéis e times prontos, copiados do servidor), `ui.jsx` (moldura da janela, pílulas, medidores), `Missions.jsx` (briefing e agenda) e `hall.jsx` (painéis das salas). Tudo simulado no navegador: nada é enviado.
- `src/components/ui/`: botões, ícones (traço em `src/sprite.svg`, pixel art em `PixelIcon.jsx`), faixa em loop, botões de download e `motion.jsx` (`Chapter` = capítulo com cena ao fundo, `Reveal`, `SectionHeading`).
- `src/components/smith/Smith.jsx`: o ferreiro **do próprio app**. O desenho, a paleta, os níveis e a animação vêm de `client/src/pixel-smith.js`, `smith-gear.js` (roupas e joias), `smith-frames.js`, `smith-player.js` e `smith.js` (alias `@forge` no `vite.config.js`). Mudou o ferreiro no app, o site acompanha.
- `src/data.js`: downloads, menu, IAs (lidas de `client/src/provider-catalog.js`), planos, perguntas e comparação.
- `termos.html`, `privacidade.html`, `reembolso.html` + `src/legal.css`: páginas legais em HTML estático (o build as inclui).
- `public/assets/`: favicon, logos e fontes, servidos como estão.

Animações pausam fora da tela e, com movimento reduzido no sistema, mostram direto o estado final.

## O que preencher

- **Downloads:** `DOWNLOADS` em `src/data.js`. Sem link, o botão leva à seção "Comece agora" e avisa que o instalador ainda não foi publicado.
- **Planos:** `PLANOS` em `src/data.js` (Grátis, Pro e Equipes, mensal e anual). Ponha em `link` a página de assinatura de cada plano; sem ele, o botão leva ao download. Com a lista vazia, a seção e o link do menu somem. Ao mudar preços, ajuste também a pergunta "Quanto custa?" (`FAQ`) e a matriz "Compare os planos" em `src/sections/Pricing.jsx` (ou na pasta `src/sections/pricing/`).
- **Nova IA integrada:** marque `integrated: true` em `client/src/provider-catalog.js` (o site lê de lá) e ajuste a pergunta "Quais IAs funcionam?".

## Páginas legais

**São rascunho** e precisam de revisão jurídica antes de publicar. Tudo o que só o titular sabe está marcado em destaque (`<mark class="todo">[...]</mark>`). Para listar o que falta: `grep -o 'class="todo">[^<]*' site/*.html`. O site só pode ir ao ar sem nenhuma ocorrência.

Os textos descrevem o produto como ele deve ser quando a cobrança existir: o app só envia ao serviço de licenças a chave de licença e a versão, e **nunca** código, pedidos, conversas, caminhos nem credenciais. Se a implementação enviar mais do que isso, ajuste a política antes de publicar. A política também afirma que o site não usa cookies nem análise de visitas: ao incluir algum deles, atualize-a.

## De onde vêm os dados

| No site | Fonte no código |
|---|---|
| IAs disponíveis e "em breve" | `CATALOG` em `client/src/provider-catalog.js` (importado) |
| Ferreiro (níveis, roupas, desenho e animação) | `client/src/smith.js`, `pixel-smith.js`, `smith-gear.js`, `smith-frames.js`, `smith-player.js` (importados) |
| Modelos e esforços | `server/providers/claude.js`, `server/providers/codex.js` (copiados à mão) |
| Tabela "Quem faz cada tarefa" | `TASK_TYPES` e `PILOT_DEFAULT` em `server/harness.js` (copiados à mão) |
| Missões (12 etapas, 4 em paralelo, verificação, agenda, integração automática ligada por padrão) | `server/flows.js`, `flow-verify.js`, `flow-schedule.js` |
| Papéis, skills e times prontos (`demos/teams.js`) | `server/terminals.js`, `server/loadouts.js`, `server/team-presets.js` (copiados à mão) |
| Estados das tarefas do Maestro | `client/src/maestro-view.js` (`TASK_LABEL`) |
| Modo autônomo desligado na instalação nova | `server/maestro-default.js` |
| Níveis de integração das IAs (FAQ) | `docs/AGENTES.md` |
| Ferramentas MCP do Maestro | `server/maestro.js` |

A janela do app, as missões de exemplo e os números de uso são demonstração simulada, e a página diz isso.

## Logos

Claude, Anthropic e OpenAI vêm do [Simple Icons](https://simpleicons.org) (CC0); Gemini, Cursor, Copilot, Grok, Kimi, Kiro, Antigravity e OpenCode vêm do [LobeHub Icons](https://github.com/lobehub/lobe-icons). Aparecem para indicar compatibilidade ou integração planejada, e o rodapé traz o aviso de marcas.
