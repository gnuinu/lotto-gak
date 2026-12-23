import { useI18n } from '../i18n/index.ts';
import { useLottoStore, type TabId } from '../store/useLottoStore.ts';
import { ControlsBar } from './ControlsBar.tsx';
import { DrawDrum } from './DrawDrum.tsx';
import { HomeLink } from './HomeLink.tsx';
import { LatestDraw } from './LatestDraw.tsx';

interface Props {
  onStart: (tab: TabId) => void;
}

/** 표지: 추첨기, 뽑기 버튼, 최근 당첨 번호. 나머지는 안쪽 화면에 맡긴다. */
export function LandingScreen({ onStart }: Props) {
  const t = useI18n((s) => s.t);

  const drawNow = () => {
    onStart('draw');
    useLottoStore.getState().startDraw();
  };

  return (
    <div className="app landing">
      <header className="landing__header">
        <HomeLink className="landing__home" />
        <ControlsBar />
      </header>

      <main className="landing__main">
        <div className="landing__drum">
          <DrawDrum size="compact" introMixMs={2400} interactive />
        </div>
        <div className="landing__words">
          <h1 className="landing__title">{t('app.title')}</h1>
          <p className="landing__subcopy">{t('landing.headline')}</p>
          <button type="button" className="btn--primary landing__cta" onClick={drawNow}>
            {t('landing.startCta')}
          </button>
          <nav className="landing__links" aria-label={t('tabs.ariaLabel')}>
            <button type="button" onClick={() => onStart('filter')}>
              {t('landing.feature1Title')}
            </button>
            <button type="button" onClick={() => onStart('history')}>
              {t('landing.feature3Title')}
            </button>
          </nav>
          <LatestDraw onOpen={() => onStart('win')} />
        </div>
      </main>

      <footer className="landing__footer">
        <p className="disclaimer">{t('bottom.disclaimer')}</p>
      </footer>
    </div>
  );
}
