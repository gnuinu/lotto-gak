import { type Ball } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { ballColor } from '../lib/ballColor.ts';
import { useTheme } from '../store/useTheme.ts';
import { ControlsBar } from './ControlsBar.tsx';
import { BarChartIcon, HistoryIcon, SparkleIcon } from './Icons.tsx';

interface Props {
  onStart: () => void;
}

/** 규격 5색을 고루 보여주는 표지용 로또 공 구성 */
const HERO_BALLS: { n: Ball; slot: number }[] = [
  { n: 7, slot: 1 },   // 노랑 (1~10)
  { n: 14, slot: 2 },  // 파랑 (11~20)
  { n: 23, slot: 3 },  // 빨강 (21~30)
  { n: 34, slot: 4 },  // 회색 (31~40)
  { n: 42, slot: 5 },  // 초록 (41~45)
  { n: 11, slot: 6 },  // 파랑 보조
  { n: 28, slot: 7 },  // 빨강 보조
];

export function LandingScreen({ onStart }: Props) {
  const t = useI18n((s) => s.t);
  const resolvedTheme = useTheme((s) => s.resolved);
  const logoSrc = `${import.meta.env.BASE_URL}assets/logo-${resolvedTheme}.svg`;
  const heroBgUrl = `url("${import.meta.env.BASE_URL}assets/hero-bg-${resolvedTheme}.svg")`;

  return (
    <div className="app landing" style={{ backgroundImage: heroBgUrl }}>
      <header className="landing__header">
        <div className="app__brand">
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

          <div className="drum-stage" aria-hidden="true">
            <svg
              className="drum-stage__ring"
              viewBox="0 0 240 240"
              fill="none"
            >
              <circle
                cx="120"
                cy="120"
                r="104"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="6 8"
              />
              <circle
                cx="120"
                cy="120"
                r="76"
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.45"
              />
            </svg>
            {HERO_BALLS.map(({ n, slot }) => (
              <span
                key={n}
                className={`drum-ball drum-ball--${slot}`}
                style={{ backgroundColor: ballColor(n) }}
              >
                <span className="ball__num">{n}</span>
              </span>
            ))}
          </div>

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
