import React from 'react';
import { Brand } from '../components/ui/Icon.jsx';
import { PLANOS } from '../data.js';

const LINKS = [['#produto', 'Produto'], ['#bots', 'Bots'], ['#recursos', 'Recursos'], ...(PLANOS.length ? [['#planos', 'Preços']] : []), ['#perguntas', 'FAQ'], ['termos.html', 'Termos de Uso'], ['privacidade.html', 'Privacidade'], ['reembolso.html', 'Reembolso']];

/** Rodapé: marca, links (com as páginas legais) e o aviso de marcas. */
export default function Footer() {
  return (
    <footer className="border-t border-line-2 py-10">
      <div className="wrap">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <Brand />
          <nav aria-label="Rodapé"><ul className="flex flex-wrap gap-x-6 gap-y-2">{LINKS.map(([href, label]) => <li key={href}><a href={href} className="text-[15px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">{label}</a></li>)}</ul></nav>
        </div>
        <p className="mt-8 text-[13px] text-ink-3">© 2026 FORGE. Todos os direitos reservados.</p>
        <p className="mt-2 max-w-[110ch] text-[12.5px] leading-relaxed text-ink-3">Claude e Claude Code são marcas da Anthropic; OpenAI, ChatGPT e Codex, da OpenAI; as demais marcas de IA pertencem aos respectivos donos. Os nomes indicam compatibilidade ou integração planejada; o FORGE não é afiliado nem endossado por essas empresas.</p>
      </div>
    </footer>
  );
}
