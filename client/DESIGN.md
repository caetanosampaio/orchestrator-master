# FORGE: sistema de design

Guia curto para quem mexe na interface. A direção é moderna, limpa e calma (referências: Grok, Orca, Maestri): sans na interface, cantos generosos, superfícies em camadas com sombras leves, pílulas para o que está ativo e cor só com significado.

## Camadas de CSS (ordem em `src/main.jsx`)

| Arquivo | Papel |
| --- | --- |
| `tokens.css` | **Fonte única** dos tokens. O `:root` é o tema claro padrão (Marfim). |
| `themes.css` | Um bloco por tema (`html[data-theme="…"]`), que troca só cores e profundidade, mais as miniaturas `.thm-prev`. |
| `styles.css` … `forge.css` | Estrutura das telas (layout, tamanhos). Não ponha cor fixa aqui. |
| `pixel.css` | Fonte Inter (`@font-face`), ícones e glifos de estado. O nome é histórico. |
| `design.css` | **Última camada**: shell (sidebar, abas, barra de status), primitivos e movimento. |

Regras:
- Cor sempre por token (`var(--…)`), nunca `#hex` nem `rgba()` fixo. Para sobrepor algo translúcido, use `rgb(var(--tint) / .06)`: o `--tint` é escuro no claro e claro nos escuros.
- Mudou um valor de design? Mude o token, não empilhe override.
- Só aparência: não mude classes, ids, `data-*` nem textos de acessibilidade que o JS e os testes usam.

## Tokens principais

**Superfícies** (de trás para a frente): `--side` (chassi, sidebar, barra de status), `--surface` (folha de conteúdo), `--panel` (painel lateral), `--card` / `--raise` (cartões, menus), `--raise2` (hover/selecionado), `--raise3` (pressionado), `--field` (campos), `--term-bg` (terminal).

**Texto**: `--strong` (títulos, valores), `--text` (corpo), `--dim` (apoio), `--faint` (metadado). Todos passam AA (4,5:1) sobre as superfícies, e `themes.test.mjs` confere.

**Linhas**: `--line` (divisória suave), `--line-strong` (contorno), `--line-control` (contorno de campo).

**Ação**: `--bone` (fundo do botão primário) com `--ink` (texto dele). `--btn` / `--btn-hover` para o secundário. `--btn-danger*` para perigo.

**Destaque**: `--accent` (a brasa da bigorna, para foco e seleção, nunca estado) e `--focus` (anel de foco).

**Estado** (sempre com glifo e texto, nunca só a cor):

| Significado | Ícone/ponto | Texto |
| --- | --- | --- |
| trabalhando | `--st-work` | `--run-text` |
| aguardando você | `--st-wait` | `--warn-text` |
| concluído | `--st-ok` | `--ok-text` |
| falha | `--st-err` | `--danger-text` |
| ocioso | `--st-idle` | — |

Os fundos suaves de estado são `--ok-bg`, `--warn-bg` e `--err-bg`.

**Tipografia**:
- `--sans` (Inter) em toda a interface. `--mono` (Geist Mono) só para código, terminal, caminho e hora.
- Escala: `--fs-xs` 11,5 · `--fs-sm` 12,5 · `--fs-md` 13,5 · `--fs-lg` 15 · `--fs-xl` 20 · `--fs-2xl` 26.
- Títulos levam `letter-spacing: var(--tracking-title)`.
- **Sem caixa alta com espaçamento largo**: rótulo é sans, peso 600, tamanho normal.

**Forma**: `--r-1` 4 · `--r-2` 8 · `--r-3` 10 (controles) · `--r-4` 12 · `--r-card` 16 (cartões) · `--r-pop` 14 (menus) · `--r-composer` 28 (composer) · `--r-pill` 999.

**Profundidade**: `--shadow-1` (repouso), `--shadow-2` (hover/elevado), `--shadow-3` (menus, diálogos), `--shadow-pop` (= 3 + contorno). Nos temas escuros as sombras são mais densas e ganham um brilho interno de 1px.

**Espaço**: `--sp-1` a `--sp-7` (4, 8, 12, 16, 24, 32, 48).

**Movimento**:
- Durações: `--dur-1` 120 · `--dur-2` 180 · `--dur-3` 240 · `--dur-4` 360 ms.
- Curvas: `--ease-out` (padrão), `--ease-spring` (entrada com leve rebote), `--ease-in-out`.

## Primitivos (`design.css`)

| Classe | Uso |
| --- | --- |
| `.btn` | Botão secundário (pílula clara, sombra leve). Variantes: `.primary`, `.quiet` (ou `.ghost`), `.danger`, `.circular` (ícone redondo), `.sm`. Componente `Btn` em `components/ui.jsx`. |
| `.chip` | Etiqueta de metadado (pílula com contorno). |
| `.pill` | Estado ou seleção. Variantes: `.on` / `[aria-pressed=true]`, `.ok`, `.warn`, `.err`. |
| `.card` | Cartão (`--card`, canto 16, `--shadow-1`). Com `.interactive`, sobe 1px no hover. |
| `.field` | Campo de texto. Os `input`, `textarea` e `select` dentro do app já recebem o mesmo visual. |
| `.menu` / `.menu-item` / `.menu-sep` | Menu flutuante (entra com fade + escala). |
| `.dialog` | Diálogo. `components/Dialog.jsx` usa `.oc-modal > .oc-dialog`, que tem o mesmo visual. |
| `.kbd` | Atalho de teclado. |

Ícones: `<Icon name="…" />` (`components/ui.jsx`), linear de traço 1,6 em 24×24 na cor do texto. O glifo de estado é `StatusGlyph`.

Foco: anel de 2px em `--focus` (`:focus-visible`). Não remova o foco sem pôr outro visível no lugar.

## Temas

- **Padrão: Marfim (claro)**, que é o `:root`. Ids em `src/themes.js` e `server/ui-settings.js` (há teste de paridade).
- **Tema salvo**: quem já tem um tema em `db.settings.ui.theme` continua nele. Sem tema salvo, ou com valor inválido, vale o padrão.
- **Escuros**: Bigorna (carvão e osso), Obsidiana, Crepúsculo, Brasa, Musgo e ASCII (mono e cantos retos, de propósito).
- **Outro claro**: Pergaminho.
- **Tema novo**: crie um bloco em `themes.css` com **todos** os tokens de superfície, texto, ação e estado (`themes.test.mjs` confere o contraste) e, em `themes.js`, as cores do xterm com `background` igual a `--term-bg`.

## Movimento

- Anime só `transform`, `opacity` e cor, com duração entre 120 e 360 ms.
- Menus e popovers: `dz-pop`. Diálogos: `dz-dialog`. Toasts: `dz-toast`. Troca de página: `dz-page`.
- Hover: troca de cor, sombra 1 → 2 e, em cartões, subida de 1px. Pressionar: `scale(.98)`.
- Todo movimento novo precisa parar com `html[data-motion="reduced"]` (preferência "Animações reduzidas") **e** com `@media (prefers-reduced-motion: reduce)`. Veja a seção 9 de `design.css`.
