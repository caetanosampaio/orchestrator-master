// Perguntas que as CLIs abrem na tela ao iniciar, lidas da saída do terminal. Módulo à parte porque o usam as missões (flows.js) e o Maestro (maestro.js), e um não importa o outro.
// "Confiar nesta pasta?": o Claude Code e o Copilot CLI a fazem em cada pasta nova (cada worktree é uma pasta nova). O texto precisa estar nas ÚLTIMAS linhas da tela: um aviso antigo
// que ficou no histórico não conta.
export const TRUST_TAIL = 900;
const TRUST_RE = /do you trust the files in this folder|trust (?:the files in )?this folder|is this a project you created or one you trust|yes, i trust/i;
const OTHER_DIALOG_RE = /bypass permissions|yes, i accept|mcp server|new mcp|\.mcp\.json/i; // "No, exit" NÃO entra: é a segunda opção da própria pergunta de confiança
const ANSI_RE = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][0-9A-B]|\x1b[@-Z\\-_=>]/g;
const tailOf = (raw) => String(raw ?? '').replace(ANSI_RE, ' ').replace(/\s+/g, ' ').slice(-TRUST_TAIL);

// Pergunta ao usuário (permissão, confirmação, menu de escolha) aberta no FIM da tela. Para a IA sem estado do agente (Copilot, Cursor) é o único sinal de que ela PAROU ESPERANDO o
// usuário, e não de que acabou: o silêncio é o mesmo nos dois casos (teste real de 2026-12-02: o Copilot pedindo para criar um arquivo virou "relatório automático" de tarefa concluída).
const ASK_TAIL = 700;
const ASK_RE = /awaiting approval|do you want to |enter to select|to navigate ·|\(y\/n\)|\[y\/n\]|allow (?:this|once|always)\b/i;
/** Há uma pergunta ao usuário na tela AGORA? (fim da saída, sem ANSI) */
export function askingUser(raw) { return ASK_RE.test(tailOf(raw).slice(-ASK_TAIL)); }

/** A pergunta de confiança de pasta está na tela AGORA? (olha só o fim da saída, sem ANSI e com espaços colapsados) */
export function trustPromptShown(raw) {
  const tail = tailOf(raw);
  return TRUST_RE.test(tail) && !OTHER_DIALOG_RE.test(tail); // se a tela cita outro diálogo (bypass, aceite, servidor MCP), a pergunta de confiança já passou: nunca se aperta Enter nele
}
