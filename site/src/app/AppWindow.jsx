import React from 'react';
import './appui.css';
import { Icon } from '../components/ui/Icon.jsx';
import { Glyph, Logo } from './parts.jsx';

const NAV = [['inicio', 'Início', 'desktop'], ['missoes', 'Missões', 'flow'], ['terminais', 'Terminais', 'grid'], ['sessoes', 'Sessões', 'history']];

/**
 * A moldura do FORGE: barra de título, barra lateral (Início, Missões, Terminais, Sessões e os workspaces com as sessões), abas, barra superior,
 * área central, painel direito opcional e barra de status. `compact`: sem barra lateral e sem painel direito (telas estreitas).
 * Rótulos do app real (client/src/components/Sidebar.jsx, StatusBar.jsx). Tudo decorativo: o pai descreve a cena com role="img".
 */
export default function AppWindow({ compact = false, active = 'terminais', badge = 0, sessions = [], tabs = [], top, right, rightTitle, rightIcon = 'users', status, height, children }) {
  return (
    <div className={`fw ${compact ? 'compact' : ''}`} style={height ? { height } : undefined}>
      <div className="fw-title"><i /><i /><i /><span className="ml-2">FORGE</span></div>
      <div className="fw-body">
        {!compact && (
          <aside className="fw-side">
            <div className="fw-brand">Forge <em>DEV</em></div>
            <div className="fw-search"><span>Buscar</span><span>Ctrl K</span></div>
            {NAV.map(([id, label, icon]) => <div key={id} className={`fw-nav ${active === id ? 'on' : ''}`}><Icon name={icon} className="size-[14px]" />{label}{id === 'terminais' && badge > 0 && <b>{badge}</b>}</div>)}
            <div className="fw-h"><span>Workspaces 2</span><span>+</span></div>
            <div className="fw-ws"><span>scrapper</span><small>~/dev/scrapper</small></div>
            <div className="fw-ws on"><span>loja-api</span><small>~/dev/loja-api</small>
              {sessions.map(([ai, name, state, when]) => <div key={name} className="ses"><Glyph state={state} size={11} /><Logo id={ai} size={12} /><span className="truncate">{name}</span><span className="ml-auto text-[#85888f]">{when}</span></div>)}
            </div>
            <span className="grow" /><div className={`fw-nav ${active === 'config' ? 'on' : ''}`}><Icon name="cog" className="size-[14px]" />Configurações</div>
          </aside>
        )}
        <div className="fw-main">
          {tabs.length > 0 && <div className="fw-tabs">{tabs.map(([ai, label, on], i) => <span key={i} className={`fw-tab ${on ? 'on' : ''}`}>{ai && <Logo id={ai} size={12} />}{label}</span>)}</div>}
          {top && <div className="fw-top">{top}</div>}
          <div className="fw-view">{children}</div>
        </div>
        {!compact && right && <aside className="fw-right"><div className="fw-rh"><Icon name={rightIcon} className="size-[13px]" />{rightTitle}</div><div className="min-h-0 flex-1 overflow-hidden">{right}</div></aside>}
      </div>
      {status}
    </div>
  );
}
