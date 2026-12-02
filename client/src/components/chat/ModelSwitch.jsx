import React from 'react';
import { effortName, modelName } from '../../chat-view.js';
import { Icon } from '../ui.jsx';

/**
 * Modelo e esforço da conversa, no campo de mensagem. Com `options` (IA que troca no meio da conversa), viram seletores: escolher outro reinicia o agente
 * na MESMA conversa (o histórico fica). Só com o agente livre; sem `options`, só mostra. Valores sempre das listas do servidor.
 */
export default function ModelSwitch({ model, effort, options = null, canSwitch = false, why = '', switching = false, onSwitch }) {
  const cur = modelName(model, options) || 'Modelo padrão';
  const eff = effortName(effort, options);
  if (!options || (!options.models?.length && !options.efforts?.length)) {
    return <span className="ch-who quiet" title="Modelo e esforço desta conversa.">{cur}<small>· {eff ? `esforço ${eff.toLowerCase()}` : 'esforço padrão'}</small></span>;
  }
  const off = !canSwitch || switching;
  const tip = switching ? 'Trocando… o agente volta em instantes, com a mesma conversa.' : off ? why : 'Trocar reinicia o agente por alguns segundos; a conversa continua de onde parou.';
  const pick = (k, v) => { if (off || (k === 'model' && !v)) return; onSwitch({ [k]: v === '' ? null : v }); }; // modelo: só um da lista (o item vazio é o atual)
  return (
    <>
      {options.models?.length > 0 && (
        <label className="ch-pick" title={tip}>
          <span className="sr">Modelo da conversa</span>
          {/* o 1º item é o modelo atual (lido da conversa); escolher outro dispara a troca, e o seletor volta a mostrar o atual. Sem "padrão": na retomada a CLI herda o modelo da sessão */}
          <select value="" disabled={off} onChange={(e) => pick('model', e.target.value)}>
            <option value="">{switching ? 'Trocando…' : cur}</option>
            {options.models.map((m) => <option key={m.id} value={m.id}>Trocar para {modelName(m.id, options)}</option>)}
          </select>
          <Icon name="chevronDown" size={11} />
        </label>
      )}
      {options.efforts?.length > 0 && (
        <label className="ch-pick" title={tip}>
          <span className="sr">Esforço da conversa</span>
          <select value={effort && options.efforts.some((x) => x.id === effort) ? effort : ''} disabled={off} onChange={(e) => pick('effort', e.target.value)}>
            <option value="">Esforço padrão</option>
            {options.efforts.map((x) => <option key={x.id} value={x.id}>Esforço {effortName(x.id, options).toLowerCase()}</option>)}
          </select>
          <Icon name="chevronDown" size={11} />
        </label>
      )}
    </>
  );
}
