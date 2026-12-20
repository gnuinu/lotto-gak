import {
  MAX_BALL,
  MIN_BALL,
  PICK_COUNT,
  matchDraw,
  type OfficialDraw,
} from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { ballColor } from '../lib/ballColor.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { BallView } from './BallView.tsx';

const ALL_BALLS = Array.from(
  { length: MAX_BALL - MIN_BALL + 1 },
  (_, i) => MIN_BALL + i,
);

export function ManualCheck({ draw }: { draw: OfficialDraw }) {
  const numbers = useLottoStore((s) => s.manualNumbers);
  const toggle = useLottoStore((s) => s.toggleManualNumber);
  const clear = useLottoStore((s) => s.clearManualNumbers);
  const t = useI18n((s) => s.t);

  const complete = numbers.length === PICK_COUNT;
  const outcome = complete ? matchDraw(numbers, draw) : null;

  return (
    <div className="card">
      <div className="toolbar">
        <h2 className="section-title" style={{ margin: 0 }}>
          {t('manual.title')}
        </h2>
        <button
          type="button"
          className="history-item__btn"
          onClick={clear}
          disabled={numbers.length === 0}
        >
          {t('manual.clear')}
        </button>
      </div>

      <p className="hint" style={{ marginTop: 0 }}>
        {t('manual.hint', { pick: PICK_COUNT, round: draw.round })}
      </p>

      <div className="grid">
        {ALL_BALLS.map((n) => {
          const picked = numbers.includes(n);
          const full = !picked && complete;
          return (
            <button
              key={n}
              type="button"
              className={`grid__cell${picked ? ' grid__cell--include' : ''}`}
              style={picked ? { background: ballColor(n) } : undefined}
              aria-pressed={picked}
              aria-label={picked ? t('manual.selectedAria', { n }) : t('manual.unselectedAria', { n })}
              disabled={full}
              onClick={() => toggle(n)}
            >
              {n}
            </button>
          );
        })}
      </div>

      {!complete ? (
        <p className="hint">
          {t('manual.progress', {
            count: numbers.length,
            pick: PICK_COUNT,
            remain: PICK_COUNT - numbers.length,
          })}
        </p>
      ) : (
        outcome && (
          <div className="check-row" role="status" aria-live="polite">
            <div className="check-row__head">
              {outcome.rank !== null ? (
                <span className={`rank-badge rank-badge--${outcome.rank}`}>
                  {t('manual.rankBadge', { rank: outcome.rank })}
                </span>
              ) : (
                <span className="check-row__count">{t('manual.noRank')}</span>
              )}
              <span className="check-row__count">
                {t('manual.matchCount', { count: outcome.matchCount })}
                {outcome.bonusMatched && t('manual.plusBonus')}
              </span>
            </div>
            <div className="check-row__balls">
              {numbers.map((n) => {
                const hit = outcome.matched.includes(n) || n === draw.bonus;
                return (
                  <span
                    key={n}
                    className={hit ? 'ball-wrap' : 'ball-wrap ball-wrap--miss'}
                  >
                    <BallView n={n} size="fluid" />
                  </span>
                );
              })}
            </div>
          </div>
        )
      )}
    </div>
  );
}
