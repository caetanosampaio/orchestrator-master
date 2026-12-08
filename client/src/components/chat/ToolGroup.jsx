import React, { memo, useState } from 'react';
import { labelSep, toolsState, toolsSummary } from '../../chat-view.js';
import StatusGlyph from '../StatusGlyph.jsx';
import { Icon } from '../ui.jsx';
import Literal from './Literal.jsx';

const STATUS = { running: ['working', 'em andamento'], ok: ['done', 'concluída'], error: ['failed', 'com erro'], denied: ['exited', 'não permitida'] };
const SIGN = { '+': ['add', 'entrou: '], '-': ['del', 'saiu: '] };
/** O ícone do passo, pelo verbo que a conversa já traz ("Leu", "Editou", "Rodou um comando"…). Só aparência: o texto continua dizendo o que foi. */
const ICON = [[/^(Leu|Lendo)\b/, 'book'], [/^(Editou|Editando|Escreveu|Escrevendo)\b/, 'pencil'], [/^(Rodou|Rodando)\b/, 'terminal'], [/^(Procurou|Procurando|Olhou|Olhando)\b/, 'search'],
  [/^(Abriu|Abrindo|Pesquisou|Pesquisando)\b/, 'globe'], [/^(Criou|Criando)\b/, 'folderPlus'], [/^(Apagou|Apagando)\b/, 'trash'], [/tarefa|agente/i, 'agents']];
const iconOf = (label) => ICON.find(([re]) => re.test(String(label ?? '').trim()))?.[1] ?? 'sliders';

/** A mudança num arquivo: linhas que entraram e saíram, com sinal e fundo (a cor nunca é a única pista). */
function Diff({ diff }) {
  return (
    <figure className="ch-diff">
      <figcaption><Literal text={diff.path} className="mono" /><span className="ch-diff-n">{diff.kind === 'create' ? 'arquivo novo · ' : ''}<span className="add">+{diff.added}</span> <span className="del">−{diff.removed}</span></span></figcaption>
      <div className="ch-diff-b" tabIndex={0} role="group" aria-label={`Mudanças em ${diff.path}`}>
        {(diff.lines ?? []).map((l, i) => { const k = SIGN[l.t]; return <div key={i} className={`ch-dl${k ? ` ${k[0]}` : ''}`}><i aria-hidden="true">{l.t === '-' ? '−' : l.t === '+' ? '+' : ' '}</i>{k && <span className="sr">{k[1]}</span>}<Literal text={l.s} /></div>; })}
      </div>
      {diff.truncated && <p className="ch-note">A mudança é grande e foi cortada aqui.</p>}
    </figure>
  );
}
/** Um passo da linha do tempo: tile com o ícone (e o estado num selo), título, o alvo embaixo e, quando há, +N −N. */
function Tool({ t }) {
  const [glyph, label] = STATUS[t.status] ?? STATUS.ok;
  return (
    <li className={`ch-tool s-${t.status in STATUS ? t.status : 'ok'}`}>
      <span className="ch-tool-ico" aria-hidden="true"><Icon name={iconOf(t.label)} size={14} /><span className="ch-tool-st"><StatusGlyph state={glyph} size={10} /></span></span>
      <div className="ch-tool-b">
        <div className="ch-tool-h"><span className="ch-tool-n">{t.label}</span><span className="sr">, {label}</span>
          {t.diff && <span className="ch-diff-n ch-tool-d"><span className="add">+{t.diff.added}</span> <span className="del">−{t.diff.removed}</span></span>}
        </div>
        {t.target && <Literal text={t.target} className="ch-tool-t" />}
        {t.diff && <Diff diff={t.diff} />}
        {t.detail && <Literal as="pre" text={t.detail} className="ch-detail" tabIndex={0} aria-label="Detalhes" />}
      </div>
    </li>
  );
}
/** Ferramentas seguidas, numa linha só e recolhidas ("Leu 3 arquivos, editou 1"), com os ícones sobrepostos. Abrir mostra a linha do tempo; o conteúdo só é montado quando abre. */
export default memo(function ToolGroup({ tools }) {
  const [open, setOpen] = useState(false);
  const one = tools.length === 1 && (tools[0].status === 'ok' || tools[0].status === 'running') ? tools[0] : null, id = `ch-g-${tools[0].id}`;
  const icons = [...new Set(tools.map((t) => iconOf(t.label)))], shown = icons.slice(0, 4), more = icons.length - shown.length;
  return (
    <div className={`ch-tools${open ? ' open' : ''}`}>
      <button type="button" className="ch-tools-h" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((v) => !v)}>
        <span className="ch-tools-av" aria-hidden="true">{shown.map((n) => <i key={n}><Icon name={n} size={12} /></i>)}{more > 0 && <i className="more">+{more}</i>}</span>
        <StatusGlyph state={toolsState(tools)} size={12} />
        <span className="ch-tools-t">{one ? <>{one.label}{one.target && <>{labelSep(one.label)}<Literal text={one.target} /></>}</> : toolsSummary(tools)}</span>
        <Icon name="chevronDown" size={12} />
      </button>
      {open && <ul id={id} className="ch-tools-l">{tools.map((t) => <Tool key={t.id} t={t} />)}</ul>}
    </div>
  );
}, (a, b) => a.tools.length === b.tools.length && a.tools.every((t, i) => t === b.tools[i]));
