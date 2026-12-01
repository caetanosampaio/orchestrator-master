import React from 'react';
import { Brand } from '../components/ui/Icon.jsx';
import PixelScene from '../pixel/PixelScene.jsx';
import { soilScene, wordmark } from '../pixel/scenes/night.js';
import { PLANOS } from '../data.js';

const COLS = [
  { h: 'Produto', links: [['#como-funciona', 'Como funciona'], ['#cockpit', 'Cockpit'], ['#tarefas', 'Tarefas'], ['#harness', 'Harness'], ['#agentes', 'Agentes e equipes'], ['#recursos', 'Recursos'], ['#ferreiro', 'O ferreiro'], ['#missoes', 'Missões'], ...(PLANOS.length ? [['#planos', 'Planos']] : []), ['#baixar', 'Baixar']] },
  { h: 'Saiba mais', links: [['#seguranca', 'Segurança'], ['#comparar', 'Comparação'], ['#perguntas', 'Perguntas frequentes']] },
  { h: 'Legal', links: [['termos.html', 'Termos de Uso'], ['privacidade.html', 'Privacidade'], ['reembolso.html', 'Reembolso']] },
];

/** O rodapé é a terra embaixo da colina, com FORGE em blocos e o amanhecer dentro das letras. */
export default function Footer() {
  return (
    <footer className="relative overflow-clip bg-ink-950 pb-10 pt-16">
      <PixelScene scene={soilScene} />
      <div className="wrap">
        <div className="relative mx-auto h-[110px] max-w-[900px] sm:h-[190px] md:h-[250px]"><PixelScene scene={wordmark} /></div>
        <div className="mt-12 grid gap-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-4">
            <Brand />
            <p className="max-w-[36ch] text-[15px] text-fg-2">A ADE para trabalhar com agentes de IA, na sua máquina. Para Windows e macOS.</p>
          </div>
          {COLS.map((c) => (
            <nav key={c.h} aria-label={c.h}>
              <p className="mb-3 font-pixel text-[27px] text-ember-300">{c.h}</p>
              <ul className="grid gap-2">{c.links.map(([href, label]) => <li key={href}><a href={href} className="text-[15px] text-fg-2 underline-offset-4 hover:text-fg hover:underline">{label}</a></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t-[3px] border-[#85503a] pt-6">
          <p className="text-[14px] text-fg-2">© 2026 FORGE. Todos os direitos reservados.</p>
          <p className="max-w-[110ch] text-[13px] leading-relaxed text-fg-3">Claude e Claude Code são marcas da Anthropic; OpenAI, ChatGPT e Codex, da OpenAI; as demais marcas de IA pertencem aos respectivos donos. Os logotipos indicam compatibilidade ou integração planejada; o FORGE não é afiliado nem endossado por essas empresas.</p>
        </div>
      </div>
    </footer>
  );
}
