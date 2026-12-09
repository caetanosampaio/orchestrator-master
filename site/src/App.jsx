import React from 'react';
import { MotionConfig } from 'motion/react';
import { Sprite } from './components/ui/Icon.jsx';
import MatrixBg from './components/MatrixBg.jsx';
import Nav from './sections/Nav.jsx';
import Hero from './sections/Hero.jsx';
import FuncionaCom from './sections/FuncionaCom.jsx';
import Problema from './sections/Problema.jsx';
import Produto from './sections/Produto.jsx';
import Bots from './sections/Bots.jsx';
import Recursos from './sections/Recursos.jsx';
import Local from './sections/Local.jsx';
import Pricing from './sections/Pricing.jsx';
import Faq from './sections/Faq.jsx';
import FinalCta from './sections/FinalCta.jsx';
import Footer from './sections/Footer.jsx';
import { PLANOS } from './data.js';

/** A página inicial do FORGE, de cima para baixo, em tema preto sobre a matriz de pontinhos. Bonecos só no hero e em Bots; no resto, o produto. Cada seção tem o id usado pelo menu. */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Sprite />
      <MatrixBg />
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <Nav />
      <main id="conteudo">
        <Hero />
        <FuncionaCom />
        <Problema />
        <Produto />
        <Bots />
        <Recursos />
        <Local />
        {PLANOS.length > 0 && <Pricing />}
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </MotionConfig>
  );
}
