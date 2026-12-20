import { Component, type ErrorInfo, type ReactNode } from 'react';

import { useI18n } from '../i18n/index.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Render error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const t = useI18n.getState().t;

    return (
      <div className="error-boundary" role="alert">
        <h1 className="error-boundary__title">{t('error.title')}</h1>
        <p className="error-boundary__desc">{t('error.desc')}</p>
        <div className="error-boundary__actions">
          <button
            type="button"
            className="btn"
            onClick={this.handleReset}
          >
            {t('error.retry')}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={this.handleReload}
          >
            {t('error.reload')}
          </button>
        </div>
      </div>
    );
  }
}
