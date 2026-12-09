import React from 'react';
import { MotionConfig } from 'motion/react';
import { Sprite } from './components/ui/Icon.jsx';
import Nav from './sections/Nav.jsx';
import Hero from './sections/Hero.jsx';
import Turma from './sections/Turma.jsx';
import Panes from './sections/Panes.jsx';
import Maestro from './sections/Maestro.jsx';
import Bento from './sections/Bento.jsx';
import Pricing from './sections/Pricing.jsx';
import Faq from './sections/Faq.jsx';
import FinalCta from './sections/FinalCta.jsx';
import Footer from './sections/Footer.jsx';
import { PLANOS } from './data.js';

/** A página inicial do FORGE, de cima para baixo. Cada seção tem uma ideia só e o id usado pelo menu. */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Sprite />
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <Nav />
      <main id="conteudo">
        <Hero />
        <Turma />
        <Panes />
        <Maestro />
        <Bento />
        {PLANOS.length > 0 && <Pricing />}
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </MotionConfig>
  );
}
