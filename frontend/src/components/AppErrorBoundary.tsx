import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro ao abrir o Fiado Pro.', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main role="alert" style={{ minHeight: '100vh', boxSizing: 'border-box', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--fp-bg)', color: 'var(--fp-text)', fontFamily: 'var(--fp-font)' }}>
          <section style={{ width: '100%', maxWidth: 420, padding: 24, boxSizing: 'border-box', border: '1px solid var(--fp-border)', borderRadius: 'var(--fp-radius)', background: 'var(--fp-surface)', textAlign: 'center' }}>
            <h1 style={{ margin: '0 0 12px', fontSize: 22 }}>Algo deu errado ao abrir o Fiado Pro.</h1>
            <p style={{ margin: '0 0 20px', color: 'var(--fp-muted)', lineHeight: 1.5 }}>Seus dados estão salvos no servidor.</p>
            <button type="button" onClick={() => window.location.reload()} style={{ minHeight: 44, padding: '10px 18px', border: 0, borderRadius: 10, background: 'var(--fp-primary)', color: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>
              Recarregar
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
