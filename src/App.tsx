import { useEffect } from 'react';

import { BottomBar } from './components/BottomBar.tsx';
import { DrawPanel } from './components/DrawPanel.tsx';
import { FilterPanel } from './components/FilterPanel.tsx';
import { HistoryPanel } from './components/HistoryPanel.tsx';
import { CloseIcon, MoonIcon, SunIcon } from './components/Icons.tsx';
import { Tabs, tabButtonId, tabPanelId } from './components/Tabs.tsx';
import { WinPanel } from './components/WinPanel.tsx';
import { useLottoStore, type TabId } from './store/useLottoStore.ts';
import { initThemeListener, useTheme } from './store/useTheme.ts';

export function App() {
  const tab = useLottoStore((s) => s.tab);
  const notice = useLottoStore((s) => s.notice);
  const dismissNotice = useLottoStore((s) => s.dismissNotice);
  const resolvedTheme = useTheme((s) => s.resolved);
  const toggleTheme = useTheme((s) => s.toggle);

  useEffect(() => initThemeListener(), []);

  const logoSrc = `${import.meta.env.BASE_URL}assets/logo-${resolvedTheme}.svg`;
  const heroBgUrl = `url("${import.meta.env.BASE_URL}assets/hero-bg-${resolvedTheme}.svg")`;

  return (
    <div className="app" style={{ backgroundImage: heroBgUrl }}>
      <header className="app__header">
        <div className="app__brand">
          <img
            src={logoSrc}
            alt="당첨각 로고"
            className="app__logo"
            width={32}
            height={32}
          />
          <div className="app__titles">
            <h1 className="app__title">당첨각</h1>
            <p className="app__subtitle">로또 6/45 번호 생성기</p>
          </div>
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
          title={resolvedTheme === 'dark' ? '라이트 모드' : '다크 모드'}
        >
          {resolvedTheme === 'dark' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
        </button>
      </header>

      <Tabs />

      <main className="app__main">
        {notice && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="notice__close"
              aria-label="안내 닫기"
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

/**
 * 탭 하나에 대응하는 패널. 선택되지 않은 패널은 렌더하지 않는다.
 */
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
