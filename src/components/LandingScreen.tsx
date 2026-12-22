import { useI18n } from '../i18n/index.ts';
import { useMotion } from '../store/useMotion.ts';
import { useTheme } from '../store/useTheme.ts';
import { ControlsBar } from './ControlsBar.tsx';
import { DrawDrum } from './DrawDrum.tsx';
import { HomeLink } from './HomeLink.tsx';
import { BarChartIcon, HistoryIcon, SparkleIcon } from './Icons.tsx';

interface Props {
  onStart: () => void;
}

export function LandingScreen({ onStart }: Props) {
  const t = useI18n((s) => s.t);
  const resolvedTheme = useTheme((s) => s.resolved);
  const motionEnabled = useMotion((s) => s.enabled);
  const logoSrc = `${import.meta.env.BASE_URL}assets/logo-${resolvedTheme}.svg`;
  const heroBgUrl = `url("${import.meta.env.BASE_URL}assets/hero-bg-${resolvedTheme}.svg")`;

  return (
    <div className="app landing" style={{ backgroundImage: heroBgUrl }}>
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
          <span className="landing__badge">{t('landing.badge')}</span>
          <h1 className="landing__headline">{t('landing.headline')}</h1>
          <p className="landing__subcopy">{t('landing.subcopy')}</p>

          <DrawDrum size="compact" introMixMs={1800} interactive />
          {motionEnabled && <p className="drum-hint">{t('drum.dragHint')}</p>}

          <button type="button" className="btn--primary landing__cta" onClick={onStart}>
            {t('landing.startCta')}
          </button>
        </div>

        <section className="landing__features">
          <article className="feature-card">
            <span className="feature-card__icon">
              <SparkleIcon size={18} />
            </span>
            <div>
              <h2 className="feature-card__title">{t('landing.feature1Title')}</h2>
              <p className="feature-card__desc">{t('landing.feature1Desc')}</p>
            </div>
          </article>

          <article className="feature-card">
            <span className="feature-card__icon">
              <BarChartIcon size={18} />
            </span>
            <div>
              <h2 className="feature-card__title">{t('landing.feature2Title')}</h2>
              <p className="feature-card__desc">{t('landing.feature2Desc')}</p>
            </div>
          </article>

          <article className="feature-card">
            <span className="feature-card__icon">
              <HistoryIcon size={18} />
            </span>
            <div>
              <h2 className="feature-card__title">{t('landing.feature3Title')}</h2>
              <p className="feature-card__desc">{t('landing.feature3Desc')}</p>
            </div>
          </article>
        </section>
      </main>

      <footer className="landing__footer">
        <p className="disclaimer">{t('bottom.disclaimer')}</p>
      </footer>
    </div>
  );
}
