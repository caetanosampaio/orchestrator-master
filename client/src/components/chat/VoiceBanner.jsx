import React from 'react';
import { voiceBarScales } from '../../chat-voice.js';
import { Icon } from '../ui.jsx';

/**
 * Indicador do modo de voz no TOPO do chat: mostra barras que acompanham o volume do microfone
 * enquanto o usuario fala e param quando silencia. Respeita prefers-reduced-motion.
 */
export default function VoiceBanner({ voice, onStop }) {
  if (!voice?.active) return null;
  const bars = Array.isArray(voice.bars) && voice.bars.length ? voice.bars : voiceBarScales({ speaking: false });
  const speaking = !!voice.speaking;
  return (
    <div className="ch-voice-top" role="region" aria-label="Modo de voz">
      <div className="ch-voice" data-speaking={speaking ? 'true' : 'false'}>
        <span className="ch-voice-ico" aria-hidden="true"><Icon name="mic" size={14} /></span>
        <span className="ch-voice-txt" role="status" aria-live="polite">{speaking ? 'Falando…' : 'Modo de voz ativo · ouvindo'}</span>
        <span className="ch-voice-bars" aria-hidden="true">
          {bars.map((scale, i) => <i key={i} style={{ transform: `scaleY(${scale})` }} />)}
        </span>
        <span className="ch-voice-hint">Captura local (sem transcrição automática)</span>
        <button type="button" className="ch-voice-off" onClick={onStop} aria-label="Desligar modo de voz">Desligar</button>
      </div>
    </div>
  );
}
