import React from 'react';
import StatusGlyph from '../StatusGlyph.jsx';
import ProviderLogo from '../ProviderLogo.jsx';
import { Icon } from '../ui.jsx';

/**
 * Miniaturas dos cartões Chat | Terminal: cada uma imita a tela de verdade (cabeçalho do painel, conversa com pedido de permissão, terminais lado a lado),
 * com os mesmos glifos, logos e tokens do tema. Decorativas (aria-hidden): o título e a descrição do cartão dizem o mesmo.
 * Só spans, porque moram dentro de um <button>. Uma animação só (o cursor do terminal), e ela para com "Animações reduzidas".
 */
const NAMES = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', cursor: 'Cursor', opencode: 'OpenCode', copilot: 'Copilot', kimi: 'Kimi', grok: 'Grok', kiro: 'Kiro', antigravity: 'Antigravity' };
const nameOf = (id, label) => NAMES[id] ?? label ?? 'Agente';

export function ChatArt({ ai = 'claude', aiLabel }) {
  return (
    <span className="vc-art vc-win chat" aria-hidden="true">
      <span className="vc-bar"><StatusGlyph state="waiting" size={12} /><ProviderLogo id={ai} size={12} /><b>{nameOf(ai, aiLabel)}</b><span className="vc-meta">aguardando você</span></span>
      <span className="vc-body">
        <span className="vc-me">Crie uma página de contato com formulário</span>
        <span className="vc-ai">Vou criar a <code>contato.html</code> e ligar o envio à sua API.</span>
        <span className="vc-tool"><StatusGlyph state="done" size={12} />Leu 3 arquivos, editou 1<Icon name="chevronRight" size={11} /></span>
        <span className="vc-req">
          <span className="vc-req-h"><StatusGlyph state="waiting" size={12} />O agente pede a sua permissão</span>
          <span className="vc-sub"><span>Criar contato.html</span><span className="add">+42</span></span>
          <span className="vc-acts"><span className="vc-b pri">Permitir uma vez</span><span className="vc-b">Não permitir</span></span>
        </span>
      </span>
      <span className="vc-cmp"><span>Escreva para o agente…</span><span className="vc-send"><Icon name="send" size={11} /></span></span>
    </span>
  );
}

export function TermArt({ ai = 'claude', aiLabel }) {
  const other = ai === 'codex' ? 'claude' : 'codex', a = (ai || 'claude').toLowerCase();
  return (
    <span className="vc-art vc-win term" aria-hidden="true">
      <span className="vc-panes">
        <span className="vc-pane">
          <span className="vc-bar"><StatusGlyph state="done" size={12} /><ProviderLogo id={a} size={12} /><b>{nameOf(a, aiLabel)}</b><span className="vc-chip">api</span><span className="vc-meta end">12k tok</span></span>
          <span className="vc-tty">
            <i className="vc-p">&gt; crie a rota de contato</i>
            <i><em className="ok">●</em> Read src/rotas.js</i>
            <i><em className="ok">●</em> Update api/contato.js</i>
            <i className="dim">  └ <span className="add">+18</span> <span className="del">−4</span></i>
            <i><em className="ok">●</em> Bash npm test</i>
            <i className="dim">  └ 12 passaram · 0 falhas</i>
            <i>Pronto: rota POST /contato</i>
            <i className="dim">com validação e testes.</i>
            <i>&gt; <u /></i>
          </span>
        </span>
        <span className="vc-pane">
          <span className="vc-bar"><StatusGlyph state="waiting" size={12} /><ProviderLogo id={other} size={12} /><b>{nameOf(other)}</b><span className="vc-chip">revisão</span><span className="vc-meta end">8k tok</span></span>
          <span className="vc-tty">
            <i className="vc-p">&gt; revise a rota nova</i>
            <i><em className="ok">●</em> lendo api/contato.js</i>
            <i className="dim">  └ 64 linhas</i>
            <i><em className="ok">●</em> 2 ajustes sugeridos:</i>
            <i className="dim">  limite de tamanho no</i>
            <i className="dim">  e-mail; teste de erro</i>
            <i><em className="wait">?</em> Aplicar os ajustes?</i>
            <i className="dim">  1. Sim  2. Não</i>
          </span>
        </span>
      </span>
      <span className="vc-sbar"><Icon name="terminal" size={11} />2 agentes em paralelo<span className="vc-dot" />1 aguardando você</span>
    </span>
  );
}
