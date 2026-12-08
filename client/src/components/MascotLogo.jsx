import React from 'react';
import { Birgona } from './Birgona.jsx';

/**
 * Marca do FORGE na interface: a Birgona (a bigorna-mascote da logo, ver Birgona.jsx), sem ladrilho de fundo. `working` = há alguma tarefa rodando em algum workspace.
 * Ocioso: respira devagar, pisca e acompanha o cursor com os olhos. Trabalhando: faíscas saltando e o corpo batendo no ritmo da forja.
 * Respeita "Animações reduzidas" (data-motion/prefs.motion) e prefers-reduced-motion: pose estática do humor.
 */
export function MascotLogo({ size = 32, working = false }) {
  return <Birgona size={size} mood={working ? 'working' : 'idle'} className="mascot-logo" />;
}
