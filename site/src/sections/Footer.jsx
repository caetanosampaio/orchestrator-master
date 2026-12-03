import React from 'react';
import { Brand } from '../components/ui/Icon.jsx';
import { PLANOS } from '../data.js';

const COLS = [
  { h: 'Produto', links: [['#como-funciona', 'Como funciona'], ['#cockpit', 'Cockpit'], ['#tarefas', 'Tarefas'], ['#harness', 'Harness'], ['#agentes', 'Agentes e equipes'], ['#recursos', 'Recursos'], ['#ferreiro', 'O ferreiro'], ['#missoes', 'Missões'], ...(PLANOS.length ? [['#planos', 'Planos']] : []), ['#baixar', 'Baixar']] },
  { h: 'Saiba mais', links: [['#seguranca', 'Segurança'], ['#comparar', 'Comparação'], ['#perguntas', 'Perguntas frequentes']] },
  { h: 'Legal', links: [['termos.html', 'Termos de Uso'], ['privacidade.html', 'Privacidade'], ['reembolso.html', 'Reembolso']] },
];

/** Rodapé: marca, mapa da página, avisos e a palavra FORGE como assinatura. */
export default function Footer() {
  return (
    <footer className="relative overflow-clip border-t border-white/[.07] bg-ink-950 pt-16">
      <div className="wrap">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-4">
            <Brand />
            <p className="max-w-[36ch] text-[14px] text-fg-3">A ADE para trabalhar com agentes de IA, na sua máquina. Para Windows e macOS.</p>
          </div>
          {COLS.map((c) => (
            <nav key={c.h} aria-label={c.h}>
              <p className="mb-3 text-[13px] font-[600] text-fg">{c.h}</p>
              <ul className="grid gap-2">{c.links.map(([href, label]) => <li key={href}><a href={href} className="text-[14px] text-fg-3 no-underline underline-offset-4 hover:text-fg hover:underline">{label}</a></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/[.07] pt-6">
          <p className="text-[13px] text-fg-3">© 2026 FORGE. Todos os direitos reservados.</p>
          <p className="max-w-[110ch] text-[12px] leading-relaxed text-fg-4">Claude e Claude Code são marcas da Anthropic; OpenAI, ChatGPT e Codex, da OpenAI; as demais marcas de IA pertencem aos respectivos donos. Os logotipos indicam compatibilidade ou integração planejada; o FORGE não é afiliado nem endossado por essas empresas.</p>
        </div>
      </div>
      <p aria-hidden="true" className="pointer-events-none mt-8 -mb-[.18em] select-none whitespace-nowrap bg-gradient-to-b from-white/[.09] to-transparent bg-clip-text text-center text-[clamp(90px,23vw,320px)] font-[800] leading-[.85] tracking-[-.06em] text-transparent">FORGE</p>
    </footer>
  );
}
