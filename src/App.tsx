import { useEffect, useState } from 'react';

import { BottomBar } from './components/BottomBar.tsx';
import { ControlsBar } from './components/ControlsBar.tsx';
import { DrawPanel } from './components/DrawPanel.tsx';
import { FilterPanel } from './components/FilterPanel.tsx';
import { HistoryPanel } from './components/HistoryPanel.tsx';
import { CloseIcon } from './components/Icons.tsx';
import { LandingScreen } from './components/LandingScreen.tsx';
import { Tabs, tabButtonId, tabPanelId } from './components/Tabs.tsx';
import { WinPanel } from './components/WinPanel.tsx';
import { useI18n } from './i18n/index.ts';
import { parseSeedShareHash } from './lib/export.ts';
import { useLottoStore, type TabId } from './store/useLottoStore.ts';
import { initThemeListener } from './store/useTheme.ts';

function hasSeedDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  return parseSeedShareHash(window.location.hash) !== null;
}

export function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => !hasSeedDeepLink());
  const tab = useLottoStore((s) => s.tab);
  const notice = useLottoStore((s) => s.notice);
  const dismissNotice = useLottoStore((s) => s.dismissNotice);
  const t = useI18n((s) => s.t);

  useEffect(() => initThemeListener(), []);

  if (showLanding) {
    return (
      <LandingScreen
        onStart={(tab) => {
          useLottoStore.getState().setTab(tab);
          setShowLanding(false);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const logoSrc = `${import.meta.env.BASE_URL}favicon.svg`;

  return (
    <div className="app">
      <header className="app__header">
        <button
          type="button"
          className="app__brand app__brand--button"
          onClick={() => setShowLanding(true)}
          aria-label={t('app.backToHome')}
          title={t('app.backToHome')}
        >
          <img
            src={logoSrc}
            alt={t('app.logoAlt')}
            className="app__logo"
            width={30}
            height={30}
          />
          <div className="app__titles">
            <h1 className="app__title">{t('app.title')}</h1>
            <p className="app__subtitle">{t('app.subtitle')}</p>
          </div>
        </button>
        <ControlsBar compact />
      </header>

      <Tabs />

      <main className="app__main">
        {notice && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="notice__close"
              aria-label={t('app.dismissNotice')}
              onClick={dismissNotice}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        )}

        <Panel id="draw" active={tab}>
          <DrawPanel />
        </Panel>
        <Panel id="filter" active={tab}>
          <FilterPanel />
        </Panel>
        <Panel id="history" active={tab}>
          <HistoryPanel />
        </Panel>
        <Panel id="win" active={tab}>
          <WinPanel />
        </Panel>
      </main>

      <BottomBar />
    </div>
  );
}

function Panel({
  id,
  active,
  children,
}: {
  id: TabId;
  active: TabId;
  children: React.ReactNode;
}) {
  if (active !== id) return null;
  return (
    <div
      id={tabPanelId(id)}
      role="tabpanel"
      aria-labelledby={tabButtonId(id)}
    >
      {children}
    </div>
  );
}
