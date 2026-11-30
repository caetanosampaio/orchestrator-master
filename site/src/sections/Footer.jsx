import React from 'react';
import { Brand } from '../components/ui/Icon.jsx';
import { PLANOS } from '../data.js';

const COLS = [
  { h: 'Produto', links: [['#como-funciona', 'Como funciona'], ['#recursos', 'Recursos'], ['#fluxos', 'Rotas e fluxos'], ...(PLANOS.length ? [['#planos', 'Planos']] : []), ['#baixar', 'Baixar']] },
  { h: 'Saiba mais', links: [['#seguranca', 'Segurança'], ['#comparar', 'Comparação'], ['#perguntas', 'Perguntas frequentes']] },
  { h: 'Legal', links: [['termos.html', 'Termos de Uso'], ['privacidade.html', 'Privacidade'], ['reembolso.html', 'Reembolso']] },
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/[.06] bg-ink-950 pt-16">
      <div className="wrap relative">
        <div className="grid gap-10 md:grid-cols-[2fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-4">
            <Brand />
            <p className="max-w-[36ch] text-[14px] text-fg-3">A ADE para trabalhar com agentes, na sua máquina. Para Windows e macOS.</p>
          </div>
          {COLS.map((c) => (
            <nav key={c.h} aria-label={c.h}>
              <p className="mb-3 font-mono text-[11.5px] uppercase tracking-[.14em] text-fg-4">{c.h}</p>
              <ul className="grid gap-2">
                {c.links.map(([href, label]) => <li key={href}><a href={href} className="text-[14px] text-fg-3 no-underline transition-colors hover:text-fg">{label}</a></li>)}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-white/[.06] pt-6">
          <p className="text-[13px] text-fg-4">© 2026 FORGE. Todos os direitos reservados.</p>
          <p className="max-w-[110ch] text-[12px] leading-relaxed text-fg-4">Claude e Claude Code são marcas da Anthropic; OpenAI, ChatGPT e Codex, da OpenAI; as demais marcas de IA pertencem aos respectivos donos. Os logotipos indicam compatibilidade ou integração planejada; o FORGE não é afiliado nem endossado por essas empresas.</p>
        </div>
      </div>
      {/* a palavra FORGE gigante, cortada pela borda de baixo, como assinatura do rodapé (abaixo do texto, sem cobri-lo) */}
      <p aria-hidden="true" className="pointer-events-none mt-8 -mb-[0.2em] select-none whitespace-nowrap text-center text-[clamp(96px,24vw,340px)] font-[800] leading-[.85] tracking-[-.06em] text-transparent"
        style={{ WebkitTextStroke: '1px rgb(255 255 255 / .07)', background: 'linear-gradient(180deg, rgb(255 255 255 / .06), transparent 75%)', WebkitBackgroundClip: 'text', backgroundClip: 'text' }}>
        FORGE
      </p>
    </footer>
  );
}
