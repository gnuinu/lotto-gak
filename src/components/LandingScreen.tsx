import { useI18n, type MessageKey } from '../i18n/index.ts';
import type { TabId } from '../store/useLottoStore.ts';
import { useMotion } from '../store/useMotion.ts';
import { ControlsBar } from './ControlsBar.tsx';
import { DrawDrum } from './DrawDrum.tsx';
import { HomeLink } from './HomeLink.tsx';
import { BarChartIcon, HistoryIcon, SparkleIcon } from './Icons.tsx';
import { LatestDraw } from './LatestDraw.tsx';

interface Props {
  onStart: (tab: TabId) => void;
}

const LINKS: { tab: TabId; Icon: typeof SparkleIcon; title: MessageKey; desc: MessageKey }[] = [
  { tab: 'filter', Icon: SparkleIcon, title: 'landing.feature1Title', desc: 'landing.feature1Desc' },
  { tab: 'win', Icon: BarChartIcon, title: 'landing.feature2Title', desc: 'landing.feature2Desc' },
  { tab: 'history', Icon: HistoryIcon, title: 'landing.feature3Title', desc: 'landing.feature3Desc' },
];

export function LandingScreen({ onStart }: Props) {
  const t = useI18n((s) => s.t);
  const motionEnabled = useMotion((s) => s.enabled);
  const logoSrc = `${import.meta.env.BASE_URL}favicon.svg`;

  return (
    <div className="app landing">
      <header className="landing__header">
        <div className="app__brand">
          <HomeLink className="landing__home" />
          <img
            src={logoSrc}
            alt={t('app.logoAlt')}
            className="app__logo"
            width={30}
            height={30}
          />
          <span className="landing__brand-name">{t('app.title')}</span>
        </div>
        <ControlsBar compact />
      </header>

      <main className="landing__main">
        <div className="landing__hero">
          <div className="landing__words">
            <h1 className="landing__headline">{t('landing.headline')}</h1>
            <p className="landing__subcopy">{t('landing.subcopy')}</p>
            <button type="button" className="btn--primary landing__cta" onClick={() => onStart('draw')}>
              {t('landing.startCta')}
            </button>
          </div>
          <div className="landing__drum">
            <DrawDrum size="compact" introMixMs={2600} interactive />
            {motionEnabled && <p className="drum-hint">{t('drum.dragHint')}</p>}
          </div>
        </div>

        <LatestDraw onOpen={() => onStart('win')} />

        <nav className="landing__links" aria-label={t('tabs.ariaLabel')}>
          {LINKS.map(({ tab, Icon, title, desc }) => (
            <button key={tab} type="button" className="landing-link" onClick={() => onStart(tab)}>
              <Icon size={24} />
              <span>
                <b>{t(title)}</b>
                <span>{t(desc)}</span>
              </span>
            </button>
          ))}
        </nav>
      </main>

      <footer className="landing__footer">
        <p className="disclaimer">{t('bottom.disclaimer')}</p>
      </footer>
    </div>
  );
}
