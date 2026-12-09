import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { usePrefs } from '../hooks.js';
import { prereqIssues } from '../prereqs.js';
import AccountsPanel from '../components/AccountsPanel.jsx';
import StatusGlyph from '../components/StatusGlyph.jsx';
import { aiShortName } from '../provider-catalog.js';
import { AiIcon } from '../components/ProviderLogo.jsx';
import { Icon } from '../components/ui.jsx';
import { Birgona } from '../components/Birgona.jsx';
import Boneco from '../components/Boneco.jsx';
import { CAST } from '../cast.mjs';

const STEPS = [
  { id: 'welcome', label: 'Boas-vindas' },
  { id: 'agent', label: 'Suas IAs' }, // o que está instalado + o agente padrão, numa tela só (com a turma)
  { id: 'account', label: 'Conta' },
  { id: 'workspace', label: 'Projeto' },
  { id: 'done', label: 'Pronto' },
];

// Onde cada boneco fica em volta da Birgona (x, y em % do palco; o ponto é o pé): seis atrás, mais altos, e quatro na frente.
const SPOTS = [[10, 40, 'back'], [26, 36, 'back'], [42, 33, 'back'], [58, 33, 'back'], [74, 36, 'back'], [90, 40, 'back'], [13, 90, 'front'], [31, 94, 'front'], [69, 94, 'front'], [87, 90, 'front']];

/** Estado de cada boneco no setup: IA não instalada dorme; a escolhida comemora; todos trabalham na verificação e comemoram no fim. */
export function castStateFor(ai, { available, stepId, agent, working }) {
  if (available === false) return 'exited';
  if (stepId === 'done') return 'done';
  if (working) return 'working';
  if (stepId === 'agent' && ai === agent) return 'done';
  return 'idle';
}

/** A turma das IAs em volta da Birgona (o palco do setup). O texto ao lado diz quantas estão prontas; a cena é decorativa. */
export function SetupCast({ providers, stepId, agent, working, mood }) {
  const avail = new Map((providers ?? []).map((x) => [x.id, x.available === true]));
  const ready = providers ? CAST.filter((c) => avail.get(c.ai)).length : null;
  return (
    <>
      <div className="fx-setup-cast" aria-hidden="true">
        <span className="fx-setup-floor" />
        {CAST.map((c, k) => {
          const [x, y, row] = SPOTS[k];
          const st = castStateFor(c.ai, { available: providers ? avail.get(c.ai) === true : undefined, stepId, agent, working });
          return <span key={c.ai} className={`fx-setup-spot ${row}`} style={{ left: `${x}%`, top: `${y}%` }}><Boneco id={c.ai} state={st} size={96} delay={k * 0.11} /></span>;
        })}
        <span className="fx-setup-anvil"><Birgona size={200} mood={mood} /></span>
      </div>
      <p className="fx-setup-tag">{ready === null ? 'Seus agentes de IA, trabalhando juntos na mesma forja.' : `${ready} de ${CAST.length} IAs prontas neste computador. As que dormem ainda não estão instaladas.`}</p>
    </>
  );
}

/**
 * Passo "Suas IAs": as 10 IAs como cartões com o ícone de cada uma (a não instalada fica esmaecida); os bonecos ficam no palco da esquerda.
 * Um clique escolhe o agente padrão (rádios: setas do teclado também funcionam); no palco, a escolhida comemora.
 * Classes próprias (fx-setup-ai*): o seletor antigo usava ".ap", o mesmo nome da tela de preparação das IAs (position: fixed em tela cheia),
 * e a lista cobria o botão Continuar.
 */
function AiGrid({ providers, value, onChange }) {
  const name = useId(), byId = new Map((providers ?? []).map((x) => [x.id, x]));
  return (
    <fieldset className="fx-setup-ais"><legend className="sr">Agente padrão</legend>
      {CAST.map((c) => {
        const pr = byId.get(c.ai), on = value === c.ai, avail = pr ? pr.available === true : null;
        return (
          <label key={c.ai} className={`fx-setup-ai${on ? ' on' : ''}${avail === false ? ' off' : ''}`}>
            <input type="radio" name={name} value={c.ai} checked={on} onChange={() => onChange(c.ai)} />
            <span className="fx-setup-ai-ico"><AiIcon id={c.ai} size={22} /></span>
            <span className="fx-setup-ai-t"><b>{aiShortName(c.ai, pr?.label)}</b><small>{avail === null ? 'verificando…' : avail ? 'instalada' : 'não instalada'}</small></span>
            {on && <span className="fx-setup-ai-pick">padrão</span>}
          </label>
        );
      })}
    </fieldset>
  );
}

/**
 * Setup do primeiro uso (o "instalador" com personalidade): a forja animada à esquerda e, à direita, os passos (boas-vindas, ferramentas,
 * conta, primeiro workspace e pronto). Usa só o que o app já tem de verdade: /api/state (pré-requisitos), Configurações > Contas (login) e as rotas de workspace.
 * Concluir ou pular grava `setupDone` nas preferências do SERVIDOR (o Electron troca de porta a cada abertura; o localStorage não serviria).
 */
export default function Setup({ onFinish }) {
  const { state, workspaces, terminals, refresh, notify } = useStore();
  const [prefs, setPref] = usePrefs();
  const [i, setI] = useState(0), [dir, setDir] = useState(1);
  const [name, setName] = useState(prefs.name || '');
  const [checking, setChecking] = useState(false);
  const [path, setPath] = useState(''), [wsName, setWsName] = useState(''), [check, setCheck] = useState(null), [busy, setBusy] = useState(false);
  const [agent, setAgent] = useState(() => (prefs.providerChosen ? prefs.provider : null)); // do instalador, se ele perguntou; senão nada vem marcado
  const saveAgent = () => { if (agent) { setPref('provider', agent); setPref('providerChosen', true); } go(2); };
  const step = STEPS[i];
  const p = state?.prereqs ?? {};
  const issues = useMemo(() => prereqIssues(state, terminals?.providers), [state, terminals]);
  const loginOk = !(p.login?.known === true && p.login.loggedIn === false); // alguma conta conectada de alguma IA (o servidor decide)
  const go = (n) => { setDir(n > i ? 1 : -1); setI(Math.max(0, Math.min(STEPS.length - 1, n))); };
  const finish = () => { setPref('setupDone', true); onFinish?.(); };
  const recheck = async () => { setChecking(true); try { await api.get('/api/state?fresh=1').catch(() => {}); await refresh(); } finally { setChecking(false); } };
  const validate = async () => { try { setCheck(await api.post('/api/workspaces/validate', { path })); } catch (e) { setCheck({ ok: false, error: e.message }); } };
  const addWs = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const ws = await api.post('/api/workspaces', { path, name: wsName });
      await api.post(`/api/workspaces/${ws.id}/activate`);
      notify(`Workspace "${ws.name}" pronto.`); await refresh(); go(4);
    } catch (err) { setCheck({ ok: false, error: err.message }); } finally { setBusy(false); }
  };
  // Enter avança nos passos sem formulário; Esc não fecha (o setup só sai por "Pular" ou "Abrir o Forge")
  const card = useRef(null);
  useEffect(() => { card.current?.querySelector('[data-autofocus]')?.focus(); }, [i]);

  return (
    <div className="fx-setup" role="dialog" aria-modal="true" aria-labelledby="fx-setup-t">
      <div className="fx-setup-art">
        <div className="fx-setup-brand"><span className="fx-setup-logo" aria-hidden="true"><Birgona size={30} mood={checking || busy ? 'working' : step.id === 'done' ? 'happy' : 'idle'} /></span><b>Forge</b></div>
        <div className="fx-setup-stage"><SetupCast providers={terminals?.providers} stepId={step.id} agent={agent} working={checking || busy} mood={checking || busy ? 'working' : step.id === 'done' ? 'happy' : 'idle'} /></div>
      </div>
      <div className="fx-setup-side">
        <ol className="fx-setup-steps" aria-label="Etapas do setup">
          {STEPS.map((s, n) => (
            <li key={s.id} className={n === i ? 'on' : n < i ? 'past' : ''} aria-current={n === i ? 'step' : undefined}>
              <i aria-hidden="true">{n < i ? <StatusGlyph state="done" size={12} /> : n + 1}</i><span>{s.label}</span>
            </li>
          ))}
        </ol>
        <section key={step.id} ref={card} className={`fx-setup-card ${dir > 0 ? 'fwd' : 'back'}`}>
          {step.id === 'welcome' && <>
            <Birgona size={64} mood="happy" className="fx-setup-mascot" />
            <h1 id="fx-setup-t">Bem-vindo ao Forge</h1>
            <p className="fx-setup-lead">Aqui cada IA trabalha no próprio terminal e você acompanha a turma inteira ao vivo. São quatro passos rápidos: suas IAs, a conta, o primeiro projeto e pronto.</p>
            <label className="fx-setup-field">Como quer ser chamado?
              <input data-autofocus="" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Seu nome (opcional)" onKeyDown={(e) => { if (e.key === 'Enter') { setPref('name', name); go(1); } }} />
            </label>
            <div className="fx-setup-actions"><button type="button" className="btn primary" onClick={() => { setPref('name', name); go(1); }}>Começar<Icon name="arrowRight" size={14} /></button></div>
          </>}
          {step.id === 'agent' && <>
            <h1 id="fx-setup-t">Suas IAs</h1>
            <p className="fx-setup-lead">{prefs.providerChosen ? 'Você escolheu na instalação; pode mudar agora. ' : ''}Escolha o agente padrão: terminais e conversas abrem com ele quando você não escolher outro. As esmaecidas ainda não estão instaladas neste computador.</p>
            <AiGrid providers={terminals?.providers} value={agent} onChange={setAgent} />
            {agent && (terminals?.providers ?? []).find((x) => x.id === agent)?.available === false && <p className="fx-setup-note">{aiShortName(agent)} ainda não está instalada: até você instalar, o Forge abre com outra IA e avisa qual é a padrão.</p>}
            {issues.filter((x) => x.id !== 'login').map((x) => <p key={x.id} className="fx-setup-note">{x.steps[0]}</p>)}
            <p className="fx-setup-note"><StatusGlyph state={p.git?.available === false ? 'idle' : 'done'} size={12} /> Git: {p.git?.available === false ? 'não encontrado (worktrees e relatórios ficam desligados)' : (p.git?.version || 'instalado')}</p>
            <div className="fx-setup-actions">
              <button type="button" className="btn quiet" onClick={() => go(0)}>Voltar</button>
              <span className="grow" />
              <button type="button" className="btn" onClick={recheck} disabled={checking}>{checking ? 'Verificando…' : 'Verificar de novo'}</button>
              <button type="button" className="btn primary" data-autofocus="" onClick={saveAgent}>{agent ? 'Continuar' : 'Decidir depois'}<Icon name="arrowRight" size={14} /></button>
            </div>
          </>}
          {step.id === 'account' && <>
            <h1 id="fx-setup-t">Conecte a sua conta</h1>
            <p className="fx-setup-lead">{loginOk ? 'Encontramos uma conta conectada. Você pode adicionar outras agora ou depois, em Configurações > Contas.' : 'O Forge precisa de uma conta conectada de alguma IA. A do Claude Code entra pelo navegador e volta para cá sozinha; a do Codex, com codex login num terminal.'}</p>
            <div className="fx-setup-embed"><AccountsPanel /></div>
            <div className="fx-setup-actions">
              <button type="button" className="btn quiet" onClick={() => go(1)}>Voltar</button>
              <span className="grow" />
              <button type="button" className="btn primary" data-autofocus="" onClick={() => go(3)}>Continuar<Icon name="arrowRight" size={14} /></button>
            </div>
          </>}
          {step.id === 'workspace' && <>
            <h1 id="fx-setup-t">Escolha o primeiro projeto</h1>
            <p className="fx-setup-lead">Um workspace é a pasta de um projeto: os terminais dos agentes abrem nela. Cadastrar não executa nada.</p>
            {workspaces.length > 0 && <p className="fx-setup-note"><StatusGlyph state="done" size={12} /> Você já tem {workspaces.length} {workspaces.length === 1 ? 'workspace' : 'workspaces'}; pode adicionar outro ou seguir.</p>}
            <form className="fx-setup-form" onSubmit={addWs}>
              <label className="fx-setup-field">Caminho da pasta
                <input className="mono" data-autofocus="" value={path} onChange={(e) => { setPath(e.target.value); setCheck(null); }} placeholder={navigator.platform?.startsWith('Win') ? 'C:\\projetos\\meu-repo' : '~/projetos/meu-repo'} />
              </label>
              <label className="fx-setup-field">Nome (opcional)
                <input value={wsName} maxLength={80} onChange={(e) => setWsName(e.target.value)} placeholder="como aparece na barra lateral" />
              </label>
              {check && (check.ok ? <p className="fx-setup-note ok" role="status"><StatusGlyph state="done" size={12} /> Pasta válida · {check.hasGit ? 'repositório Git' : 'sem Git'}</p> : <p className="fx-setup-note err" role="alert">{check.error}</p>)}
              <div className="fx-setup-actions">
                <button type="button" className="btn quiet" onClick={() => go(2)}>Voltar</button>
                <span className="grow" />
                <button type="button" className="btn" onClick={validate} disabled={!path.trim()}>Validar</button>
                {path.trim() ? <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Adicionando…' : 'Adicionar e continuar'}</button>
                  : <button type="button" className="btn primary" onClick={() => go(4)}>{workspaces.length ? 'Continuar' : 'Fazer depois'}<Icon name="arrowRight" size={14} /></button>}
              </div>
            </form>
          </>}
          {step.id === 'done' && <>
            <Birgona size={64} mood="happy" className="fx-setup-mascot" />
            <h1 id="fx-setup-t">A forja está acesa{prefs.name ? `, ${prefs.name}` : ''}.</h1>
            <p className="fx-setup-lead">Abra uma equipe pronta no Cockpit ou um terminal avulso. No painel Live, à direita, você vê o localhost do projeto e o que cada agente está fazendo.</p>
            <ul className="fx-setup-tips">
              <li><kbd>⌘K</kbd> busca workspaces e terminais</li>
              <li><Icon name="panel" size={13} /> o painel Live abre pela barra de status</li>
              <li><Icon name="gear" size={13} /> refaça este setup em Configurações &gt; Preferências gerais</li>
            </ul>
            <div className="fx-setup-actions"><span className="grow" /><button type="button" className="btn primary" data-autofocus="" onClick={finish}>Abrir o Forge<Icon name="arrowRight" size={14} /></button></div>
          </>}
        </section>
        {step.id !== 'done' && <button type="button" className="fx-setup-skip" onClick={finish}>Pular o setup</button>}
      </div>
    </div>
  );
}
