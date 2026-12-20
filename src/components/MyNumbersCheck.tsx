import {
  matchDraw,
  type MatchOutcome,
  type OfficialDraw,
  type Rank,
} from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { formatDateTime } from '../lib/format.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { BallView } from './BallView.tsx';

const MAX_ROWS = 50;

interface CheckedGame {
  entryId: string;
  createdAt: number;
  label: string;
  numbers: number[];
  outcome: MatchOutcome;
}

export function MyNumbersCheck({ draw }: { draw: OfficialDraw }) {
  const history = useLottoStore((s) => s.history);
  const t = useI18n((s) => s.t);

  const checked: CheckedGame[] = [];
  let totalGames = 0;

  for (const entry of history) {
    for (const game of entry.result.games) {
      totalGames += 1;
      const outcome = matchDraw(game.numbers, draw);
      if (outcome.rank !== null) {
        checked.push({
          entryId: entry.id,
          createdAt: entry.result.createdAt,
          label: game.label,
          numbers: game.numbers,
          outcome,
        });
      }
    }
  }

  checked.sort(
    (a, b) =>
      (a.outcome.rank ?? 9) - (b.outcome.rank ?? 9) || b.createdAt - a.createdAt,
  );

  const tally = new Map<Rank, number>();
  for (const item of checked) {
    if (item.outcome.rank !== null) {
      tally.set(item.outcome.rank, (tally.get(item.outcome.rank) ?? 0) + 1);
    }
  }

  if (history.length === 0) {
    return (
      <div className="card">
        <h2 className="section-title">{t('myCheck.title')}</h2>
        <p className="hint">{t('myCheck.empty')}</p>
      </div>
    );
  }

  const shown = checked.slice(0, MAX_ROWS);
  const hidden = checked.length - shown.length;

  return (
    <div className="card">
      <h2 className="section-title">{t('myCheck.title')}</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        {t('myCheck.summary', {
          historyCount: history.length,
          gamesCount: totalGames,
          round: draw.round,
        })}
      </p>

      {checked.length === 0 ? (
        <p className="hint">{t('myCheck.noMatches')}</p>
      ) : (
        <>
          <div className="rank-tally">
            {([1, 2, 3, 4, 5] as Rank[]).map((rank) =>
              tally.has(rank) ? (
                <span key={rank} className={`rank-badge rank-badge--${rank}`}>
                  {t('manual.rankBadge', { rank })} {tally.get(rank)}
                </span>
              ) : null,
            )}
          </div>

          <div className="check-list">
            {shown.map((item) => (
              <div
                className="check-row"
                key={`${item.entryId}-${item.label}`}
              >
                <div className="check-row__head">
                  <span
                    className={`rank-badge rank-badge--${item.outcome.rank}`}
                  >
                    {t('manual.rankBadge', { rank: item.outcome.rank ?? 0 })}
                  </span>
                  <span className="check-row__count">
                    {t('manual.matchCount', { count: item.outcome.matchCount })}
                    {item.outcome.bonusMatched && t('manual.plusBonus')}
                  </span>
                  <span className="check-row__date">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <div className="check-row__balls">
                  {item.numbers.map((n) => {
                    const isMatch = item.outcome.matched.includes(n);
                    const isBonus = n === draw.bonus;
                    return (
                      <span
                        key={n}
                        className={
                          isMatch || isBonus
                            ? 'ball-wrap'
                            : 'ball-wrap ball-wrap--miss'
                        }
                      >
                        <BallView n={n} size="fluid" />
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {hidden > 0 && (
            <p className="hint">{t('myCheck.hiddenMore', { count: hidden })}</p>
          )}
          <p className="hint">{t('myCheck.footnote')}</p>
        </>
      )}
    </div>
  );
}
