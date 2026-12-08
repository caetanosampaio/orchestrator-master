import React, { useEffect, useId, useRef, useState } from 'react';
import { agentChipText, effortName, modelName } from '../../chat-view.js';
import { aiShortName } from '../../provider-catalog.js';
import { nextIndex } from '../../workspace-menu.js';
import ProviderLogo from '../ProviderLogo.jsx';
import { Icon } from '../ui.jsx';

/** O item da lista que corresponde ao modelo em uso: o id exato ou o apelido da família ("opus" para claude-opus-5-5, que aparece como "Opus 5.5"). */
const sameModel = (m, model, options) => { if (!model) return false; if (m.id === model) return true; const n = modelName(model, options).toLowerCase(), l = String(m.label ?? '').toLowerCase(); return !!l && (n === l || n.startsWith(`${l} `)); };

/**
 * A IA da conversa, num botão só e discreto no campo de mensagem: "Claude Opus 5.5 · alto". Um clique abre a escolha de modelo e esforço.
 * `mode="pick"` (começo do chat): a escolha só vale para a conversa que vai abrir, e "Padrão" deixa a CLI decidir.
 * `mode="switch"` (conversa aberta): escolher outro reinicia o agente na MESMA conversa (o histórico fica); só com o agente livre (`canSwitch`, o servidor confere de novo).
 *   Sem "modelo padrão" aqui: na retomada a CLI herda o modelo da sessão. Valores sempre das listas do servidor; sem `options`, o botão só mostra.
 */
export default function ModelSwitch({ provider, providerLabel = '', model, effort, options = null, mode = 'switch', canSwitch = true, why = '', switching = false, onSwitch }) {
  const [open, setOpen] = useState(false), box = useRef(null), btn = useRef(null), menuId = useId();
  const ai = provider ? aiShortName(provider, providerLabel) : String(providerLabel || 'Agente').replace(/\s+CLI$/i, '');
  const text = switching ? 'Trocando…' : agentChipText(ai, model, effort, options) || ai;
  const can = !!options && (options.models?.length > 0 || options.efforts?.length > 0);
  const off = mode === 'switch' && (!canSwitch || switching);
  // "Claude Opus 5.5 · alto": o modelo forte e o esforço mais claro ao lado (o leitor de tela ouve o mesmo texto)
  const [main, ...rest] = String(text).split(' · '), label = rest.length ? <><span className="ch-agent-t">{main}</span><span className="ch-agent-e"><span className="sr"> · </span>{rest.join(' · ')}</span></> : <span className="ch-agent-t">{text}</span>;
  const logo = provider ? <span className="ch-agent-logo" aria-hidden="true"><ProviderLogo id={provider} size={13} /></span> : null;
  const tip = !can ? `${text}. Esta IA não troca de modelo pelo chat.` : switching ? 'Trocando… o agente volta em instantes, com a mesma conversa.' : mode === 'pick' ? 'Modelo e esforço desta conversa' : off ? why : 'Modelo e esforço. Trocar reinicia o agente por alguns segundos; a conversa continua de onde parou.';

  useEffect(() => {
    if (!open) return undefined;
    const items = () => [...(box.current?.querySelectorAll('[role^="menuitem"]') ?? [])];
    // o menu abre para cima: num painel baixo (grade com vários terminais) ele cabe no espaço que há acima do botão, rolando por dentro
    const menu = box.current?.querySelector('.ch-agent-m'), host = box.current?.closest('.ch, .ch-start');
    if (menu && btn.current) { const room = btn.current.getBoundingClientRect().top - (host?.getBoundingClientRect().top ?? 0) - 12; menu.style.maxHeight = `${Math.round(Math.max(140, Math.min(480, room)))}px`; }
    (items().find((b) => b.getAttribute('aria-checked') === 'true') ?? items()[0])?.focus();
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down, true);
    return () => document.removeEventListener('mousedown', down, true);
  }, [open]);
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = [...(box.current?.querySelectorAll('[role^="menuitem"]') ?? [])], n = nextIndex(items.indexOf(document.activeElement), items.length, e.key);
    e.preventDefault(); if (n >= 0) items[n]?.focus();
  };
  // o que já está marcado só fecha o menu (trocar para o mesmo reiniciaria o agente à toa)
  const pick = (k, v, checked) => { if (off) return; close(); if (checked || (mode === 'switch' && k === 'model' && !v)) return; onSwitch({ [k]: v || (mode === 'pick' ? '' : null) }); };

  if (!can) return <span className="ch-agent quiet" title={tip}>{logo}{label}</span>;
  const curEffort = effort && options.efforts?.some((x) => x.id === effort) ? effort : '';
  // função comum (não componente): um componente criado a cada render seria remontado a cada busca da conversa e o foco do teclado se perderia
  const item = (k, id, label, checked) => (
    <button key={`${k}:${id}`} type="button" role="menuitemradio" aria-checked={checked} aria-disabled={off || undefined} tabIndex={-1} className="ch-agent-i" onClick={() => pick(k, id, checked)}>
      <span>{label}</span>{checked && <Icon name="check" size={13} />}
    </button>
  );
  return (
    <span className="ch-agent-w" ref={box} onKeyDown={open ? onKey : undefined}>
      <button type="button" ref={btn} className="ch-agent" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} title={tip} onClick={() => setOpen(!open)}>
        {logo}{label}<Icon name="chevronDown" size={12} />
      </button>
      {open && (
        <div className="ch-agent-m" role="menu" id={menuId} aria-label={`Modelo e esforço de ${ai}`}>
          {options.models?.length > 0 && <>
            <p className="ch-agent-h" role="presentation">Modelo</p>
            {mode === 'pick' && item('model', '', 'Padrão', !model)}
            {options.models.map((m) => item('model', m.id, modelName(m.id, options), sameModel(m, model, options)))}
          </>}
          {options.efforts?.length > 0 && <>
            <p className="ch-agent-h" role="presentation">Esforço</p>
            {item('effort', '', 'Padrão', !curEffort)}
            {options.efforts.map((x) => item('effort', x.id, effortName(x.id, options), curEffort === x.id))}
          </>}
          {mode === 'switch' && <p className="ch-agent-n" role="presentation">{off ? why : 'Trocar reinicia o agente por alguns segundos; a conversa continua.'}</p>}
        </div>
      )}
    </span>
  );
}
