import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  title?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Erro capturado pelo ErrorBoundary:', error);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }
      return (
        <section role="alert" className="bay-card p-5 space-y-3 text-center">
          <h2 className="font-display font-bold text-base">
            {this.props.title ?? 'Ocorreu um erro inesperado nesta tela.'}
          </h2>
          <p className="text-sm opacity-80">
            Seus registros salvos permanecem intactos neste dispositivo.
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="bay-btn bay-btn-primary text-sm"
          >
            Tentar novamente
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}
