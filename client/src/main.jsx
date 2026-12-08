import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist-mono';
import App from './App.jsx';
import { StoreProvider } from './store.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { getUi } from './ui-state.js';
import { getLayouts } from './layout-state.js';
import { getPrefs, subscribePrefs } from './prefs.js';
import { applyTheme } from './themes.js';
import './tokens.css';
import './styles.css';
import './shell.css';
import './cockpit.css';
import './pages.css';
import './theme.css'; // por último: aparência (console de agentes); não muda estrutura nem comportamento
import './oc.css'; // interface centrada nos terminais (sidebar de ambientes, Cockpit, diálogos): carregado depois de tudo
import './retro.css'; // identidade retro-terminal (cantos retos, status em pixels, scanline discreta): a última camada
import './overclock.css'; // linguagem do Overclock por cima de tudo: preto total, sem brilho, pontos redondos, chips contornados, navegação em texto
import './missions-workflow.css'; // workflow animado da página Missões
import './teams.css'; // página de Configurações e Configurações > Equipes (linhas de equipe, bonequinhos dos providers)
import './settings.css'; // página de Configurações (barra lateral agrupada, seções, Suas IAs, Mascotes)
import './harness.css'; // Configurações > Quem faz cada tarefa e o mascote do FORGE
import './skills.css'; // Configurações > Skills
import './home.css'; // página Início (atividade de tokens, workspaces recentes)
import './cockpit-ui.css'; // Cockpit na estrutura das Configurações (barra lateral e topo dos terminais): a última camada
import './workspace-menu.css'; // menu do workspace, janelas de opções e a escolha Chat | Terminal no meio da tela
import './chat.css'; // modo chat: conversa e pedidos
import './themes.css'; // temas: um bloco de tokens por tema (html[data-theme])
import './login.css'; // tela de login: os seletores dela (.lg .lg-input) já vencem os `input` globais por especificidade, então a ordem não importa; forge.css e pixel.css seguem como as duas últimas camadas
import './ai-prepare.css'; // preparação das IAs depois do login (antes de forge.css, que segue como uma das duas últimas camadas)
import './forge.css'; // estrutura visual do shell (sidebar, abas, painel Live, barra de status)
import './pixel.css'; // fonte da interface (Inter), ícones e glifos de estado
import './design.css'; // redesign: shell e primitivos (botões, campos, menus, diálogos, toasts) e movimento; a ÚLTIMA camada (guia em client/DESIGN.md)

applyTheme(getPrefs().theme); subscribePrefs(() => applyTheme(getPrefs().theme)); // tema: o cache local vale antes do 1º quadro; o do servidor chega em seguida
getLayouts().start(); // layout da grade por workspace (db.settings.layouts)
const ready = getUi().start(); // preferências: cache local já aplicado; o servidor (db.settings.ui) é lido e vence o cache

// No app desktop a porta muda a cada abertura e o cache, que é por origem, chega vazio: sem esperar a resposta, quem usa outro tema veria um lampejo do padrão.
// A espera é curta e tem teto: com o servidor lento ou fora do ar a tela abre do mesmo jeito.
const BOOT_WAIT_MS = 600;
const mount = () => createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <App />
    </StoreProvider>
  </ErrorBoundary>,
);
Promise.race([Promise.resolve(ready).catch(() => {}), new Promise((r) => setTimeout(r, BOOT_WAIT_MS))]).then(mount);
