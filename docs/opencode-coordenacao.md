# OpenCode igual às outras IAs (Maestro, tarefas, report_done, estado)

Hoje `server/providers/opencode.js` é nível 1 (só terminal livre; `mcp: false`). Objetivo: o OpenCode poder ser membro de time, receber tarefa do Maestro, chamar `report_done` e mostrar o estado (executando/concluído) como Claude, Codex e Copilot. Modelo a seguir: `server/providers/copilot.js` (arquivos do pane em `paneFiles`, credencial só no ambiente, MCP por arquivo) e `server/providers/codex.js` (estado por OSC).

## Descobertas (CLI instalada: OpenCode 2.5.1, 2026-12-09; a 1.19.6 antiga recusava `--standalone`)
- **`--standalone`** existe de novo na 2.x ("servidor privado em vez do serviço de fundo"). Sem ele o TUI usa um serviço COMPARTILHADO em segundo plano ("Starting background server..."): o ambiente e a configuração do pane não valem e fechar o terminal não para o agente. Com a 1.x (sem a opção) ela é recusada: o adaptador tem de escolher pela versão (`opencode --version`, lido uma vez e guardado; major >= 2 liga `--standalone`).
- **Configuração por pane SEM tocar na do usuário**: variável `OPENCODE_CONFIG=<arquivo json>` funciona (testado: `opencode mcp list` listou o servidor do arquivo; um `opencode.json` solto na pasta NÃO foi lido assim). `OPENCODE_CONFIG_CONTENT` existe no binário mas não apareceu em `mcp list`; use o arquivo na pasta do pane (0700/0600, apagada no fim), como o Copilot.
- Formato do servidor MCP remoto: `{"mcp":{"<servidor>":{"type":"remote","url":"http://127.0.0.1:<porta>/mcp","headers":{"Authorization":"Bearer <token>"},"enabled":true}}}`. A CLI faz um teste de versão do protocolo ao conectar.
- **Estado**: o TUI 2.x emite no terminal `OSC 7501;state=idle:app=opencode` (visto ao vivo) e consulta `7501;?`. Mesmo protocolo do Codex/Copilot: copiar `copilotOscState` (app=opencode). Só `idle` foi visto; os outros nomes seguem a convenção (working, blocked, done, error).
- Flags úteis: `--auto` (aprova o que não está negado; só com acesso total do usuário), `--prompt/-p`, `--continue`, `--session`. Modelo por pane não é necessário.
- Teste headless seguro e gratuito: `opencode run -m opencode/big-pickle "<tarefa>"` numa pasta temporária (já funcionou).

## Entregar
1. Adaptador: `paneArgs` com `--standalone` pela versão, `--auto` só com `fullAccess`; `paneFiles({dir,prompt,mcp})` com o arquivo de configuração (servidor MCP do FORGE com o token do terminal, validado pelas mesmas regex do copilot.js; o papel em arquivo de instruções referenciado pela chave `instructions` do mesmo JSON; pré-aprovar SÓ as ferramentas do servidor do FORGE se a CLI permitir, por exemplo `permission` com regra do servidor — verificar na CLI real) e `OPENCODE_CONFIG` no ambiente; `oscState` (app=opencode); `capabilities` com `mcp: true`, `mcpVerified` conforme o teste, `readOnly` conforme o que a CLI garante (não prometa o que não verificou).
2. Ajustar `OPENCODE_PERMISSIONS_NOTE`, `notFoundMessage` e os testes que citam o OpenCode (`server/test/new-providers.test.mjs` etc.).
3. Verificar de ponta a ponta com um servidor MCP de teste local (nunca a 4317 nem o banco real): o OpenCode conecta, lista e chama a ferramenta. Se não der para chamar uma ferramenta sem gastar modelo pago, use o modelo gratuito `opencode/big-pickle`.
4. Testes novos (arquivos, ambiente, token só no arquivo/ambiente do pane e nunca na linha de comando, recusa de dados inválidos, leitor de OSC, escolha de `--standalone` pela versão).
Segurança: a credencial do Maestro vai só no arquivo 0600 da pasta do pane e é apagada no fim; nunca na linha de comando nem em log.
