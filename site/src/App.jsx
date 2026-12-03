import React from 'react';
import { MotionConfig } from 'motion/react';
import { Sprite } from './components/ui/Icon.jsx';
import DotField from './components/ui/DotField.jsx';
import Nav from './sections/Nav.jsx';
import Hero from './sections/Hero.jsx';
import Underground from './sections/Underground.jsx';
import HowItWorks from './sections/HowItWorks.jsx';
import Cockpit from './sections/Cockpit.jsx';
import ChatMode from './sections/ChatMode.jsx';
import Features from './sections/Features.jsx';
import Compare from './sections/Compare.jsx';
import Security from './sections/Security.jsx';
import Pricing from './sections/Pricing.jsx';
import Faq from './sections/Faq.jsx';
import FinalCta from './sections/FinalCta.jsx';
import Footer from './sections/Footer.jsx';
import { PLANOS } from './data.js';

/** A landing do FORGE, de cima para baixo: a apresentação do produto. Cada seção é autônoma (dados próprios ou de data.js) e tem o id usado pelo menu. */
export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Sprite />
      <DotField />
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <Nav />
      <main id="conteudo">
        <Hero />
        <Underground />
        <HowItWorks />
        <Cockpit />
        <ChatMode />
        <Features />
        <Compare />
        <Security />
        {PLANOS.length > 0 && <Pricing />}
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </MotionConfig>
  );
}
