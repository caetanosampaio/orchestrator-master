# Site do FORGE

Landing page e páginas legais do FORGE, a ADE para trabalhar com agentes de IA todo dia usando as assinaturas que a pessoa já paga. Só em português.

**Stack:** React 18 + Vite 7 + Tailwind CSS 4 + [motion](https://motion.dev) (animações). Pacote próprio (`site/package.json`), independente do app (`client/`) e do servidor. O visual é **claro e de títulos gigantes**: fundo creme, Geist, e a cor vem só dos bonequinhos das IAs (`src/cast/`, cópia de `client/src/cast.mjs`), que caem, piscam, olham o cursor e trabalham nas demonstrações; as janelas escuras do app contrastam com a página.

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

- `index.html` + `src/main.jsx` + `src/App.jsx`: a landing. As seções ficam em `src/sections/`, na ordem de `App.jsx`: Hero (título e a grade de terminais com o Maestro delegando, em `sections/hero/`), Underground (IAs e três motivos), Como funciona, Cockpit, Tarefas, Recursos, Harness, Agentes e equipes, O ferreiro, Missões, Comparação, Segurança, Planos (some com `PLANOS` vazio), Perguntas, Chamada final e Rodapé. Cada seção tem o `id` usado pelo menu.
- `src/index.css`: tema do Tailwind (tokens `ink-*`, `fg*`, `paper*`, `ember-*`, cores de estado do app) e as classes `.panel`, `.parch` (cartão de destaque), `.pix` (quadro de 1px), `.kicker`, `.glow`, `.skip`. `font-pixel` é o nome histórico da fonte de título (Geist).
- Pausa global das animações: o botão no menu põe `data-anim="paused"` no `<html>` (guardado em `localStorage`, chave `forge-site-anim`; começa pausado com movimento reduzido). O CSS pausa sozinho; todo loop em JS deve ler `useAnimPaused()` (`components/ui/motion.jsx`) e parar também fora da tela.
- `src/sections/demos/`: o que alimenta as demonstrações interativas: `panes.js` (o que cada terminal do Cockpit escreve), `teams.js` (papéis e times prontos, copiados do servidor), `ui.jsx` (moldura da janela, pílulas, medidores), `Missions.jsx` (briefing e agenda) e `hall.jsx` (painéis das salas). Tudo simulado no navegador: nada é enviado.
- `src/components/ui/`: botões, ícones (traço em `src/sprite.svg` e em `PixelIcon.jsx`, nome histórico), faixa em loop, botões de download e `motion.jsx` (`Chapter` = seção com fio de separação, `Reveal`, `SectionHeading`).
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
