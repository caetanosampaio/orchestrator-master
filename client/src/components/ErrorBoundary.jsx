import React from 'react';

/** Tela de erro: sem hooks e sem o store (ele pode ser a causa da falha); só o cartão e os tokens do design (sem a Birgona, que usa hooks). Os terminais vivem no servidor, então o erro de interface não encerra os agentes. */
export function ErrorFallback({ error, onReload }) {
  const detail = String(error?.message || error || 'erro desconhecido').slice(0, 300);
  return (
    <div role="alert" data-testid="error-boundary" className="card" style={{ maxWidth: 560, margin: '12vh auto', padding: 28, fontFamily: 'var(--sans)', color: 'var(--text)' }}>
      <h1 style={{ fontSize: 'var(--fs-xl, 20px)', fontWeight: 650, letterSpacing: 'var(--tracking-title)', color: 'var(--strong)', margin: '0 0 10px' }}>A interface encontrou um erro</h1>
      <p style={{ margin: '0 0 16px', lineHeight: 1.6, color: 'var(--dim)' }}>Os terminais e os agentes continuam rodando no servidor; só a tela travou. Recarregue para voltar.</p>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0 0 20px', padding: '10px 12px', borderRadius: 'var(--r-3, 10px)', background: 'rgb(var(--tint) / .05)', color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 12 }}>{detail}</pre>
      <button type="button" className="btn primary" onClick={onReload}>Recarregar a interface</button>
    </div>
  );
}

/** Uma exceção de renderização não deixa mais a tela em branco: mostra o erro e oferece recarregar. */
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error: error ?? new Error('erro desconhecido') }; }
  componentDidCatch(error, info) { console.error('[forge] erro de renderização:', error, info?.componentStack); }
  render() {
    if (this.state.error) return <ErrorFallback error={this.state.error} onReload={() => location.reload()} />;
    return this.props.children;
  }
}
