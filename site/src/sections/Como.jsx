import React from 'react';
import AiLogo from '../components/ui/AiLogo.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Reveal } from '../components/ui/motion.jsx';

/** Mini-cenas de UI (CSS puro, em loop). A janela escura é a do app; os textos são exemplos ilustrativos. */
const Scene = ({ children, label }) => <div className="win h-[190px] p-4 font-mono text-[12.5px]" role="img" aria-label={label}><div aria-hidden="true">{children}</div></div>;

function Peca() {
  return (
    <Scene label="Exemplo ilustrativo: um pedido escrito como se fala com uma pessoa, e o Maestro lendo o projeto.">
      <p className="text-[#80848d]">&gt; O que você quer fazer?</p>
      <p className="mt-3 flex text-[#f0eee8]"><span className="mr-2 text-[#9fb6ff]">›</span><span className="type">Coloque um cupom de desconto no carrinho</span><span className="ml-0.5 inline-block h-[15px] w-[7px] bg-[#f0eee8]" style={{ animation: 'blink 1.05s steps(1,end) infinite' }} /></p>
      <p className="seq mt-5 flex items-center gap-2 text-[#c4c7ce]" style={{ '--d': '2.4s' }}><span className="dot dot-work" />Maestro lendo o projeto…</p>
      <p className="seq mt-1.5 text-[#80848d]" style={{ '--d': '3.4s' }}>Plano em 3 partes</p>
    </Scene>
  );
}
function Aprove() {
  const rows = [['claude', 'Construir o cupom'], ['codex', 'Escrever os testes'], ['gemini', 'Revisar']];
  return (
    <Scene label="Exemplo ilustrativo: três tarefas, cada uma para uma IA, e o botão de aprovar.">
      {rows.map(([ai, t], i) => <p key={ai} className="seq mb-2 flex items-center gap-2.5 rounded-lg border border-win-line bg-win-2 px-2.5 py-1.5 text-[#e8e6e1]" style={{ '--d': `${0.2 + i * 0.5}s` }}><AiLogo id={ai} size={18} className="text-white" />{t}</p>)}
      <p className="seq mt-3 flex justify-end" style={{ '--d': '1.8s' }}><span className="pulse-btn rounded-md bg-[#f0eee8] px-3 py-1.5 font-sans text-[12.5px] font-semibold text-ink">Permitir envio</span></p>
    </Scene>
  );
}
function Receba() {
  return (
    <Scene label="Exemplo ilustrativo: uma branch separada, com testes passando e revisão concluída.">
      <p className="flex items-center gap-2 text-[#e8e6e1]"><Icon name="branch" className="size-4" />forge/cupom-a1</p>
      {['9 testes passando', 'Revisão: 0 bloqueadores', 'Pasta limpa, sem conflito'].map((t, i) => <p key={t} className="seq mt-2.5 text-[#79d6a0]" style={{ '--d': `${0.5 + i * 0.7}s` }}>✓ {t}</p>)}
      <p className="seq mt-4 flex justify-end" style={{ '--d': '2.9s' }}><span className="rounded-md border border-win-line px-3 py-1.5 font-sans text-[12.5px] font-semibold text-[#e8e6e1]">Integrar na main</span></p>
    </Scene>
  );
}

const STEPS = [
  ['Peça', 'Escreva o que precisa, como falaria com uma pessoa. O Maestro lê o projeto e divide o trabalho.', Peca],
  ['Aprove', 'Você vê quem vai fazer o quê e dá o sinal. Cada agente trabalha na sua própria cópia do código.', Aprove],
  ['Receba', 'A entrega chega numa branch separada, testada e revisada. Você decide se ela entra no projeto.', Receba],
];

export default function Como() {
  return (
    <section id="como-funciona" aria-labelledby="como-t" className="section pt-8 md:pt-16">
      <div className="wrap">
        <Reveal><h2 id="como-t" className="giant max-w-[12ch]">Do pedido à entrega.</h2></Reveal>
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map(([title, text, Visual], i) => (
            <Reveal as="li" key={title} delay={i * 0.08} className="flex flex-col">
              <Visual />
              <p className="mt-6 font-mono text-[13px] text-ink-3">0{i + 1}</p>
              <h3 className="mt-1 text-[34px]">{title}</h3>
              <p className="mt-2 max-w-[40ch] text-[17px] text-ink-2">{text}</p>
            </Reveal>
          ))}
        </ol>
        <p className="mt-6 text-[13px] text-ink-3">Exemplo ilustrativo: o pedido, as tarefas e os resultados mostrados são de exemplo.</p>
      </div>
    </section>
  );
}
