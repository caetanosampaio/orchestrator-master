import React from 'react';
import { useStore } from '../../store.jsx';
import { agentChoices } from '../../workspace-menu.js';
import { usePrefs, useLayoutMode } from '../../hooks.js';
import { LAYOUT_MODES } from '../../env-view.js';
import { FONT_RANGE } from '../../prefs.js';
import { THEMES, DEFAULT_THEME } from '../../themes.js';
import { Btn, Icon } from '../ui.jsx';
import { Row, Switch, Card, Segmented, Block } from './SettingsUi.jsx';
import { useAuth, displayName } from '../../auth-view.js';
import { BirgonaEmpty } from '../Birgona.jsx';

// Seções do grupo "App e computador" (o histórico de sessões saiu daqui: abre pelo botão Sessões, na barra lateral do Cockpit): preferências locais da interface. Só opções que existem de verdade.

export function ProfileSection() {
  const [prefs, setPref] = usePrefs();
  const { user, signOut } = useAuth();
  const [leaving, setLeaving] = React.useState(false), [leaveError, setLeaveError] = React.useState('');
  const leave = async () => { setLeaving(true); setLeaveError(''); try { await signOut(); } catch (e) { setLeaveError(e?.message || 'Não foi possível sair agora. Tente de novo.'); setLeaving(false); } }; // saindo com sucesso, o portão troca a tela e este componente desmonta
  return (
    <Card>
      {user && (
        <Row title="Conta do FORGE" hint={leaveError || `Conectado como ${user.email || displayName(user)}. Sair leva de volta à tela de entrada; seus workspaces e as contas das IAs continuam neste computador.`}>
          <button type="button" className="btn" onClick={leave} disabled={leaving}>{leaving ? 'Saindo...' : 'Sair da conta'}</button>
        </Row>
      )}
      <Row title="Nome exibido" hint="Aparece no rodapé da barra lateral e no cartão de perfil.">
        <input value={prefs.name} onChange={(e) => setPref('name', e.target.value)} maxLength={40} placeholder="Seu nome" data-autofocus="" aria-label="Nome exibido" />
      </Row>
      <Row title="Conta" hint="O nome fica salvo apenas neste computador (127.0.0.1). Para conectar as contas das IAs (Claude Code, Codex CLI...), use Contas em IAs e contas." />
    </Card>
  );
}

export function GeneralSection() {
  const [prefs, setPref] = usePrefs(), { terminals } = useStore();
  return (
    <Card>
      <Row title="Agente padrão" hint="Terminais e conversas abrem com ele quando você não escolhe outro. Cada workspace pode ter o seu (botão direito nele).">
        <select className="set-select" aria-label="Agente padrão" value={prefs.provider} onChange={(e) => { setPref('provider', e.target.value); setPref('providerChosen', true); }}>{agentChoices(terminals?.providers).map((p) => <option key={p.id} value={p.id}>{p.label}{p.available ? '' : ' (não instalado)'}</option>)}</select>
      </Row>
      <Row title="Como os workspaces abrem" hint="Chat para conversar em linguagem comum; Terminal para a linha de comando. Um workspace com escolha própria não muda.">
        <select className="set-select" aria-label="Como os workspaces abrem" value={prefs.view ?? 'ask'} onChange={(e) => setPref('view', e.target.value)}><option value="chat">Chat</option><option value="terminal">Terminal</option><option value="ask">Perguntar em cada um</option></select>
      </Row>
      <Row title="Isolar novos terminais em worktree" hint="Cada terminal trabalha numa branch Git própria, sem pisar nos arquivos dos outros. Exige repositório Git.">
        <Switch checked={prefs.isolate} onChange={(v) => setPref('isolate', v)} label="Isolar novos terminais em worktree" />
      </Row>
      <Row title="Abrir o painel Live sozinho" hint="Quando uma missão ou a equipe do workspace começa a trabalhar, o painel Live abre sozinho (com o preview e os arquivos em construção). Não abre se você o fechou durante o mesmo trabalho.">
        <Switch checked={prefs.liveAutoOpen !== false} onChange={(v) => setPref('liveAutoOpen', v)} label="Abrir o painel Live quando a equipe começar a trabalhar" />
      </Row>
      <Row title="Delegar pelos terminais do FORGE" hint="Ligado: nos times e tarefas, a IA divide o trabalho abrindo terminais do FORGE (cada um com o modelo e o esforço da tabela Quem faz cada tarefa) e não usa subagentes dentro da própria conversa. Desligado: vale o que o seu CLAUDE.md e a IA decidirem. O terminal Livre nunca é limitado.">
        <Switch checked={prefs.forgeDelegation !== false} onChange={(v) => setPref('forgeDelegation', v)} label="Delegar pelos terminais do FORGE" />
      </Row>
      <Row title="Setup do primeiro uso" hint="Mostra de novo a forja animada com os passos de ferramentas, conta e primeiro workspace.">
        <button type="button" className="btn" onClick={() => setPref('setupDone', false)} disabled={!prefs.setupDone}>{prefs.setupDone ? 'Refazer o setup' : 'Setup aberto'}</button>
      </Row>
    </Card>
  );
}

export function LayoutSection() {
  const { state } = useStore();
  const openWs = state?.activeWorkspace ?? null, wsName = openWs ? (openWs.displayName || openWs.name) : '';
  const [mode, setMode] = useLayoutMode(openWs?.id);
  if (!openWs) return <div role="status"><BirgonaEmpty className="set-blank" mood="sleepy" size={56} title="Nenhum workspace aberto" description="Abra um workspace para escolher como os terminais dele são organizados na tela." /></div>;
  return (
    <>
      <p className="dim small">Vale para o workspace aberto ({wsName}); cada workspace guarda a sua escolha neste navegador. Com um só terminal, todos os modos ocupam a tela inteira.</p>
      <Card>
        <Row title="Organização dos terminais" hint="Grade se adapta ao número de terminais; Colunas põe todos lado a lado; Linhas empilha; Foco dá um terminal grande e os outros numa tira.">
          <div className="oc-seg" role="radiogroup" aria-label="Organização dos terminais">
            {LAYOUT_MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)} title={{ auto: 'Grade automática', cols: 'Todos lado a lado', rows: 'Todos empilhados', focus: 'Um terminal grande e os outros numa tira' }[m.id]}>{m.label}</button>)}
          </div>
        </Row>
      </Card>
    </>
  );
}

/** Os temas, cada um com uma miniatura nas cores dele (themes.css vale também em .thm-prev). Rádios de verdade: as setas trocam o tema, que vale na hora e fica salvo. */
function ThemePicker({ value, onChange }) {
  return (
    <fieldset className="thm-grid" aria-label="Tema do FORGE">
      {THEMES.map((t) => (
        <label key={t.id} className="thm">
          <input type="radio" name="forge-theme" value={t.id} checked={value === t.id} onChange={() => onChange(t.id)} />
          <span className="thm-prev" data-theme={t.id} aria-hidden="true">
            <span className="thm-prev-s"><i className="on" /><i /><i /><i /></span>
            <span className="thm-prev-m"><b /><span /><span /><span className="thm-prev-f"><u /><i /><i /></span></span>
          </span>
          <span className="thm-t"><b>{t.name}</b>{t.id === DEFAULT_THEME && <span className="thm-def">Padrão</span>}<Icon name="check" size={14} /></span>
          <span className="thm-h">{t.hint}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function AppearanceSection() {
  const [prefs, setPref] = usePrefs();
  return (
    <>
    <Block title="Tema" hint="Vale na hora e fica salvo. O Marfim, claro, é o padrão." id="set-theme"><ThemePicker value={prefs.theme} onChange={(id) => setPref('theme', id)} /></Block>
    <Block title="Movimento e terminais" id="set-motion">
    <Card>
      <Row title="Animações" hint="Automático segue a preferência do sistema por menos movimento, exceto os ícones de estado dos workspaces, que sempre animam; Reduzidas desliga todas as animações da interface, inclusive esses ícones.">
        <Segmented label="Animações" value={prefs.motion} onChange={(v) => setPref('motion', v)} options={[['auto', 'Automático'], ['reduced', 'Reduzidas']]} />
      </Row>
      <Row title="Fonte dos terminais" hint={`${prefs.fontSize}px (de ${FONT_RANGE.min} a ${FONT_RANGE.max}). Vale na hora para todos os terminais.`}>
        <span className="set-val mono" aria-hidden="true">{prefs.fontSize}px</span>
        <input type="range" min={FONT_RANGE.min} max={FONT_RANGE.max} step="1" value={prefs.fontSize} onChange={(e) => setPref('fontSize', Number(e.target.value))} aria-label="Tamanho da fonte dos terminais" className="oc-range" />
      </Row>
    </Card>
    </Block>
    </>
  );
}

export function FilesSection({ onOpenWorkspaces }) {
  const { state } = useStore();
  const openWs = state?.activeWorkspace ?? null, wsName = openWs ? (openWs.displayName || openWs.name) : '';
  return (
    <>
      <p className="dim small">Os arquivos do FORGE são as pastas de projeto (workspaces). Os terminais dos agentes abrem na pasta do workspace aberto{openWs ? ` (${wsName})` : ''}.</p>
      <Card>
        <Row title="Workspaces" hint="Abrir, trocar ou adicionar uma pasta de projeto.">
          <Btn onClick={() => onOpenWorkspaces?.()} disabled={!onOpenWorkspaces}><Icon name="folderOpen" size={14} /> Abrir ou adicionar workspace</Btn>
        </Row>
      </Card>
    </>
  );
}
