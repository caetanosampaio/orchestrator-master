import React, { useId, useState } from 'react';
import { mergeAttachments, removeAttachment } from '../../chat-attachments.js';
import { getDraft, getDraftAttachments, setDraft, setDraftAttachments, useVoiceMode } from '../../use-chat.js';
import { BirgonaWelcome } from '../Birgona.jsx';
import { Icon } from '../ui.jsx';
import Composer from './Composer.jsx';
import ModelSwitch from './ModelSwitch.jsx';
import PermissionMenu from './PermissionMenu.jsx';
import VoiceBanner from './VoiceBanner.jsx';

/** Pontos de partida: preenchem o campo (nunca enviam sozinhos), para a pessoa ajustar e mandar. */
/** Modelo e esforço escolhidos por workspace, enquanto o FORGE está aberto ('' = padrão da CLI). */
const picks = new Map();

const IDEAS = [
  { icon: 'book', text: 'Explique como este projeto está organizado' },
  { icon: 'search', text: 'Encontre e corrija um bug: ' },
  { icon: 'checkCircle', text: 'Escreva testes para o que mudou por último' },
  { icon: 'pencil', text: 'Crie uma página nova: ' },
];

/**
 * Começo de um workspace em modo chat, sem sessões, como nos chats de IA: a saudação, o campo e as sugestões juntos no meio da tela.
 * `onStart(texto)` devolve true quando a conversa abriu; senão o texto fica no campo.
 */
export default function ChatStart({ wsId, name, busy, room, aiId = null, aiLabel, perm = 'default', modes = [], bypassAvailable = true, autonomous = false, noChat = '', alt = null, options = null, onStart, onManageTeams, children }) { // perm/modes: permissão padrão do workspace (o ponto de partida) e os modos da IA padrão
  const key = `start:${wsId}`, id = useId();
  const [text, setText] = useState(() => getDraft(key));
  const [attachments, setAttachments] = useState(() => getDraftAttachments(key));
  const [voiceErr, setVoiceErr] = useState('');
  const write = (t) => { setDraft(key, t); setText(t); };
  const writeAttachments = (list) => { setDraftAttachments(key, list); setAttachments(list); };
  const voice = useVoiceMode({ disabled: room <= 0, onError: (msg) => setVoiceErr(msg) });
  const [useAlt, setUseAlt] = useState(false), ai = noChat && useAlt && alt ? alt : null;
  const [pick, setPickState] = useState(() => picks.get(wsId) ?? { model: '', effort: '' });
  const setPick = (p) => { const next = { ...pick, ...p }; picks.set(wsId, next); setPickState(next); };
  const opts = ai ? null : options; // as listas são da IA padrão; com a alternativa, vale o padrão dela
  // Permissão: vale SÓ para a conversa que vai abrir (decisão do usuário em 02/12: cada conversa tem a sua). null = a do workspace. Depois de abrir, volta a null:
  // o acesso total escolhido aqui nunca passa sozinho para a próxima conversa. A confirmação do acesso total acontece no menu; o servidor confere de novo ao criar.
  const [permPick, setPermPick] = useState(null);
  const permNow = autonomous ? 'bypass' : modes.some((m) => m.id === permPick) ? permPick : perm, full = permNow === 'bypass';
  const chosen = { model: opts?.models?.some((m) => m.id === pick.model) ? pick.model : '', effort: opts?.efforts?.some((e) => e.id === pick.effort) ? pick.effort : '' };
  const send = async (t) => { if (await onStart(t, ai?.id, { ...chosen, ...(!ai && !autonomous && permPick && permPick !== perm ? { permission: permPick } : {}) })) { write(''); writeAttachments([]); setPermPick(null); } };
  const idea = (t) => { const cur = getDraft(key).trim(); t = cur ? `${cur} ${t}` : t; write(t); requestAnimationFrame(() => { const el = document.getElementById(id); if (el) { el.focus(); el.setSelectionRange(t.length, t.length); } }); };
  const who = ai ?? (aiLabel ? { id: aiId, label: aiLabel } : null); // o aviso de acesso total vale para qualquer IA: o autônomo liga em toda sessão nova
  return (
    <div className="ch-start">
      <VoiceBanner voice={voice.voice} onStop={voice.stop} />
      <div className="ch-hero">
        {/* a Birgona segue o cursor com os olhos; a saudação é pela hora do dia e a pergunta continua sendo o título do campo. Como nos chats de IA, tudo no meio: saudação, campo e, abaixo dele, as sugestões */}
        <BirgonaWelcome size={84} className="ch-welcome" subtitle={<>O que você quer fazer em <b>{name}</b>?</>} />
      </div>
      <div className="ch-dock">
        {noChat && !ai && <p className="ch-nochat" role="status">{noChat}, a sua IA padrão, ainda não tem chat no FORGE: a sessão abre como terminal. {alt && <button type="button" className="ch-link" onClick={() => setUseAlt(true)}>Conversar com {alt.label}</button>}</p>}
        {voiceErr && <p className="ch-fail" role="alert">{voiceErr}</p>}
        <Composer id={id} value={text} onChange={write} onSend={send} busy={busy} disabled={room <= 0} label={`O que você quer fazer em ${name}?`} sendLabel={busy ? 'Abrindo' : 'Começar'} autoFocus
          placeholder={room <= 0 ? 'Limite de sessões atingido. Encerre uma para começar outra.' : 'Peça qualquer coisa: criar, corrigir, explicar…'}
          attachments={attachments}
          onAttach={(items) => writeAttachments(mergeAttachments(getDraftAttachments(key), items))}
          onRemoveAttachment={(p) => writeAttachments(removeAttachment(getDraftAttachments(key), p))}
          voice={voice.voice}
          onToggleVoice={() => { setVoiceErr(''); voice.toggle(); }}
          tools={who && <>
            {/* um botão só para a IA: o modelo e o esforço da conversa que vai abrir (valores só das listas do servidor; vazio = padrão da CLI) */}
            <ModelSwitch mode="pick" provider={who.id} providerLabel={who.label} model={chosen.model} effort={chosen.effort} options={opts} onSwitch={setPick} />
            {!ai && modes.length > 0 && <><span className="ch-sep" aria-hidden="true" /><PermissionMenu value={permNow} modes={modes} locked={autonomous} bypassAvailable={bypassAvailable} onPick={async (p) => { setPermPick(p); return ''; }} where="a conversa que você vai abrir" scope="Vale só para a conversa que você vai abrir. As outras conversas e os terminais seguem com a permissão deles." /></>}
          </>} />
        <div className="ch-meta">
          <span className="ch-kbd">Enter envia · Shift+Enter quebra a linha</span>
          <button type="button" className="ch-link" onClick={onManageTeams}>Usar um time</button>
        </div>
      </div>
      <div className="ch-below-start">
        <div className="ch-ideas">
          {IDEAS.map((x) => <button key={x.text} type="button" className="ch-idea" disabled={room <= 0} onClick={() => idea(x.text)}><span className="ch-idea-ico" aria-hidden="true"><Icon name={x.icon} size={15} /></span><span>{x.text.replace(/: $/, '')}</span></button>)}
        </div>
        <p className="ch-hero-p">Escreva como falaria com uma pessoa. O agente trabalha no projeto e mostra aqui cada passo{full ? '.' : ', pedindo a sua permissão quando precisar.'}</p>
        {children}
      </div>
    </div>
  );
}
