import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * 예상치 못한 렌더 오류로 화면 전체가 하얗게 멈추는 일을 막는다.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('렌더 오류:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="error-boundary" role="alert">
        <h1 className="error-boundary__title">화면을 불러오지 못했어요</h1>
        <p className="error-boundary__desc">
          일시적인 오류가 발생했습니다. 다시 시도하거나 페이지를 새로고침해
          주세요. 저장된 이력은 그대로 남아 있습니다.
        </p>
        <div className="error-boundary__actions">
          <button
            type="button"
            className="btn"
            onClick={this.handleReset}
          >
            다시 시도
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={this.handleReload}
          >
            새로고침
          </button>
        </div>
      </div>
    );
  }
}
