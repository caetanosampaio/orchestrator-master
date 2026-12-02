import React, { useId } from 'react';
import { aiShortName } from '../provider-catalog.js';
import { agentChoices } from '../workspace-menu.js';
import { AiIcon } from './ProviderLogo.jsx';

/** Agente padrão: rádios com as IAs conhecidas e as instaladas. Uma IA não instalada pode ser escolhida; até ser instalada, o FORGE abre com outra e diz qual é a padrão. */
export default function AgentPick({ providers, value, onChange }) {
  const name = useId();
  return (
    <fieldset className="ap"><legend className="sr">Agente padrão</legend>
      {agentChoices(providers).map((p) => (
        <label key={p.id} className="ap-opt">
          <input type="radio" name={name} value={p.id} checked={value === p.id} onChange={() => onChange(p.id)} />
          <AiIcon id={p.id} size={18} /><span><b>{aiShortName(p.id, p.label)}</b><small>{p.available ? 'Instalado' : 'Não instalado neste computador'}{p.capabilities?.chat === true ? ' · chat e terminal' : ' · terminal'}</small></span>
        </label>
      ))}
    </fieldset>
  );
}
