import React, { useEffect, useId, useRef, useState } from 'react';
import { permById } from '../../workspace-menu.js';
import { Icon } from '../ui.jsx';

const ACK = 'Entendi: o agente vai rodar comandos e alterar ou apagar arquivos neste computador sem pedir permissão.';

/**
 * Permissões num botão só, ao lado da IA: mostra o modo atual ("Acesso total", "Perguntar sempre"…) e, ao clicar, os modos que a IA oferece.
 * O acesso total pede a confirmação marcada aqui mesmo (o servidor confere de novo). Com o Maestro autônomo ligado (`locked`) o agente tem acesso total
 * de qualquer jeito: os modos ficam travados e o menu diz onde desligar. `blocked` = por que não dá para trocar agora (agente ocupado…).
 * `onPick(id, { acknowledgeBypass? })` devolve '' quando deu certo, ou a mensagem de erro (que aparece no próprio menu).
 */
export default function PermissionMenu({ value, modes, locked = false, blocked = '', bypassAvailable = true, scope = '', where = '', busy = false, onPick }) { // where: onde a escolha passa a valer (dito também na confirmação do acesso total)
  const [open, setOpen] = useState(false), [confirm, setConfirm] = useState(false), [ack, setAck] = useState(false), [err, setErr] = useState(''), [pending, setPending] = useState(false);
  const wrap = useRef(null), btn = useRef(null), pop = useId();
  const cur = permById(value), full = value === 'bypass', working = busy || pending, off = locked || !!blocked || working;
  const reset = () => { setConfirm(false); setAck(false); setErr(''); };
  const close = (focus = true) => { setOpen(false); reset(); if (focus) btn.current?.focus(); };
  const closeRef = useRef(close); closeRef.current = close;
  const pendingRef = useRef(false); pendingRef.current = pending; // durante a troca o menu não fecha: o resultado (ou o erro) aparece nele
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!pendingRef.current && !wrap.current?.contains(e.target)) closeRef.current(false); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (!pendingRef.current) closeRef.current(); } };
    document.addEventListener('mousedown', down, true); document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down, true); document.removeEventListener('keydown', key, true); };
  }, [open]);
  // ao abrir (e ao passar para a confirmação), o foco vai para dentro do menu: o modo atual, ou a caixa de confirmação
  useEffect(() => { if (open) wrap.current?.querySelector(confirm ? '.ch-perm-ack input' : '.ch-perm-opt[aria-current="true"], .ch-perm-opt:not(:disabled), .ch-perm-note a')?.focus(); }, [open, confirm]);
  const run = async (id, extra = {}) => {
    setPending(true); setErr('');
    let e = '';
    try { e = (await onPick(id, extra)) || ''; } catch (x) { e = x?.message || 'Não foi possível trocar a permissão.'; }
    setPending(false);
    if (e) setErr(e); else close();
  };
  const pick = (id) => { if (off || id === value) return; if (id === 'bypass') { reset(); setConfirm(true); } else run(id); };
  return (
    <div className="ch-perm" ref={wrap}>
      <button ref={btn} type="button" className={`ch-chip${full ? ' full' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? pop : undefined}
        onClick={() => { if (pending) return; if (open) close(); else setOpen(true); }} title={full ? 'O agente age sem pedir a sua permissão. Clique para mudar.' : `Permissões: ${cur.text} Clique para mudar.`}>
        <span className="sr">Permissões: </span>{full && <Icon name="alert" size={13} />}<span>{working ? 'Trocando…' : cur.label}</span><Icon name="chevronDown" size={12} />
      </button>
      {open && (
        <div className="ch-perm-pop" id={pop} role="dialog" aria-label="Permissões do agente">
          {confirm ? (
            <div className="ch-perm-ok">
              <b>Ligar o acesso total?</b>
              <p>O agente não pergunta antes de editar, apagar ou executar. Use em projetos seus, de preferência com Git: um texto malicioso dentro do projeto pode induzir a IA a fazer algo que você não pediu.</p>
              {where && <p>Vale para <b>{where}</b>.</p>}
              <label className="ch-perm-ack"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /><span>{ACK}</span></label>
              {err && <p className="ch-fail" role="alert">{err}</p>}
              <div className="ch-perm-acts">
                <button type="button" className="btn quiet" onClick={reset}>Voltar</button>
                <button type="button" className="btn danger" disabled={!ack || working} onClick={() => run('bypass', { acknowledgeBypass: true })}>{working ? 'Ligando…' : 'Ligar acesso total'}</button>
              </div>
            </div>
          ) : (
            <>
              <p className="ch-perm-h">Permissões do agente</p>
              {modes.map((m) => {
                const no = m.id === 'bypass' && bypassAvailable === false && value !== 'bypass', on = m.id === value;
                return (
                  <button key={m.id} type="button" className={`ch-perm-opt${m.danger ? ' danger' : ''}`} aria-current={on ? 'true' : undefined} disabled={(off && !on) || no} onClick={() => pick(m.id)}>
                    <span><b>{m.label}</b><small>{no ? 'Só pode ser ligado pelo aplicativo do FORGE.' : m.text}</small></span>
                    {on && <Icon name="check" size={13} />}
                  </button>
                );
              })}
              {locked ? <p className="ch-perm-note">O Maestro autônomo está ligado: enquanto estiver, os agentes que abrirem ou reiniciarem trabalham com acesso total. <a className="ch-link" href="#/settings/orquestracao" onClick={() => close(false)}>Desligar em Orquestração</a></p>
                : blocked ? <p className="ch-perm-note">{blocked}</p>
                  : scope ? <p className="ch-perm-note">{scope}</p> : null}
              {err && <p className="ch-fail ch-perm-err" role="alert">{err}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
