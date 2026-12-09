import React from 'react';
import { MotionConfig } from 'motion/react';
import { Sprite } from './components/ui/Icon.jsx';
import Nav from './sections/Nav.jsx';
import Hero from './sections/Hero.jsx';
import FuncionaCom from './sections/FuncionaCom.jsx';
import Problema from './sections/Problema.jsx';
import Como from './sections/Como.jsx';
import Panes from './sections/Panes.jsx';
import Maestro from './sections/Maestro.jsx';
import Recursos from './sections/Recursos.jsx';
import Local from './sections/Local.jsx';
import Pricing from './sections/Pricing.jsx';
import Faq from './sections/Faq.jsx';
import FinalCta from './sections/FinalCta.jsx';
import Footer from './sections/Footer.jsx';
import { PLANOS } from './data.js';

/** A página inicial do FORGE, de cima para baixo. Bonecos só no hero; no resto, o produto. Cada seção tem o id usado pelo menu. */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Sprite />
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <Nav />
      <main id="conteudo">
        <Hero />
        <FuncionaCom />
        <Problema />
        <Como />
        <Panes />
        <Maestro />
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
