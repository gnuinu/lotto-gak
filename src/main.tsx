import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';

import { App } from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './styles/global.css';
import './styles/phase4.css';
import './styles/phase5.css';
import './styles/phase8.css';
import './styles/phase9.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// 오프라인 동작용 서비스 워커. 새 버전이 배포되면 다음 방문에 자동 적용된다.
registerSW({ immediate: true });
