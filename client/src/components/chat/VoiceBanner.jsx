import React from 'react';
import { voiceBarScales } from '../../chat-voice.js';
import { Birgona } from '../Birgona.jsx';

const ROWS = 5; // pontos por coluna do "monte"

/**
 * Indicador do modo de voz no TOPO do chat: um "monte" de pontos (uma coluna por barra de chat-voice.js) que sobe com o volume do microfone
 * enquanto o usuario fala e assenta quando silencia. Só lê o que o monitor de voz já entrega (bars, speaking); nada muda na captura.
 * Movimento reduzido: as barras já chegam paradas (voiceBarScales com reducedMotion) e o CSS tira as transições.
 */
export default function VoiceBanner({ voice, onStop }) {
  if (!voice?.active) return null;
  const bars = Array.isArray(voice.bars) && voice.bars.length ? voice.bars : voiceBarScales({ speaking: false });
  const speaking = !!voice.speaking;
  return (
    <div className="ch-voice-top" role="region" aria-label="Modo de voz">
      <div className="ch-voice" data-speaking={speaking ? 'true' : 'false'}>
        <Birgona size={22} mood="listening" lookAt="center" className="ch-voice-fig" />
        <span className="ch-voice-txt" role="status" aria-live="polite">{speaking ? 'Falando…' : 'Modo de voz ativo · ouvindo'}</span>
        <span className="ch-voice-bars" aria-hidden="true">
          {bars.map((scale, i) => {
            const s = Math.max(0, Math.min(1, Number(scale) || 0)), lit = Math.max(1, Math.round(s * ROWS));
            return (
              <span key={i} className="ch-voice-col" style={{ '--s': s.toFixed(3) }}>
                {Array.from({ length: ROWS }, (_, r) => <i key={r} className={ROWS - r <= lit ? 'on' : undefined} />)}
              </span>
            );
          })}
        </span>
        <span className="ch-voice-hint">Captura local (sem transcrição automática)</span>
        <button type="button" className="ch-voice-off" onClick={onStop} aria-label="Desligar modo de voz">Desligar</button>
      </div>
    </div>
  );
}
