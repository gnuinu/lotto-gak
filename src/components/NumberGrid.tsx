import { MAX_BALL, MIN_BALL } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { ballColor } from '../lib/ballColor.ts';
import { ballStateOf, useLottoStore } from '../store/useLottoStore.ts';

const ALL_BALLS = Array.from(
  { length: MAX_BALL - MIN_BALL + 1 },
  (_, i) => MIN_BALL + i,
);

export function NumberGrid() {
  const options = useLottoStore((s) => s.options);
  const cycleBall = useLottoStore((s) => s.cycleBall);
  const clearBallSelection = useLottoStore((s) => s.clearBallSelection);
  const t = useI18n((s) => s.t);

  const hasSelection = options.include.length + options.exclude.length > 0;

  return (
    <div className="card">
      <div className="toolbar">
        <h2 className="section-title" style={{ margin: 0 }}>
          {t('filter.gridTitle')}
        </h2>
        <button
          type="button"
          className="history-item__btn"
          onClick={clearBallSelection}
          disabled={!hasSelection}
        >
          {t('filter.clearSelection')}
        </button>
      </div>

      <div className="grid">
        {ALL_BALLS.map((n) => {
          const state = ballStateOf(options, n);
          const isInclude = state === 'include';
          const stateText = isInclude
            ? t('filter.ballInclude')
            : state === 'exclude'
              ? t('filter.ballExclude')
              : t('filter.ballNone');
          return (
            <button
              key={n}
              type="button"
              className={`grid__cell${
                state === 'none' ? '' : ` grid__cell--${state}`
              }`}
              style={isInclude ? { background: ballColor(n) } : undefined}
              aria-pressed={state !== 'none'}
              aria-label={t('filter.ballAria', { n, state: stateText })}
              onClick={() => cycleBall(n)}
            >
              {n}
            </button>
          );
        })}
      </div>

      <div className="legend">
        <span className="legend__item">
          <span className="legend__dot legend__dot--include" />
          {t('filter.includeLabel', { count: options.include.length })}
        </span>
        <span className="legend__item">
          <span className="legend__dot legend__dot--exclude" />
          {t('filter.excludeLabel', { count: options.exclude.length })}
        </span>
      </div>
      <p className="hint">{t('filter.gridHint')}</p>
    </div>
  );
}
