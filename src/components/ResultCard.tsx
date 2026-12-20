import { sum, type DrawResult } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { formatDateTime } from '../lib/format.ts';
import { BallView } from './BallView.tsx';

interface Props {
  result: DrawResult;
}

export function ResultCard({ result }: Props) {
  const t = useI18n((s) => s.t);
  return (
    <div className="card" role="status" aria-live="polite">
      <div className="result-meta">
        <span>{formatDateTime(result.createdAt)}</span>
        <span>
          {t('result.reproCode')} <span className="result-meta__seed">{result.seed}</span>
        </span>
      </div>

      {result.games.map((game, gameIndex) => (
        <div className="game-row" key={game.label}>
          <span className="game-row__label">{game.label}</span>
          <span className="game-row__balls">
            {game.numbers.map((n, ballIndex) => (
              <span
                key={`${result.seed}-${game.label}-${n}`}
                className="ball-pop"
                style={{
                  animationDelay: `${gameIndex * 120 + ballIndex * 50}ms`,
                }}
              >
                <BallView n={n} size="fluid" />
              </span>
            ))}
          </span>
          <span className="game-row__sum">{t('result.sum', { sum: sum(game.numbers) })}</span>
        </div>
      ))}
    </div>
  );
}
