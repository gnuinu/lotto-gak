import { sum, type DrawResult } from '../domain/index.ts';
import { formatDateTime } from '../lib/format.ts';
import { BallView } from './BallView.tsx';

interface Props {
  result: DrawResult;
}

export function ResultCard({ result }: Props) {
  return (
    // 새 번호가 나왔다는 걸 스크린리더에도 알린다. 실패(role="alert")와 달리
    // 끼어들 일은 아니므로 polite.
    <div className="card" role="status" aria-live="polite">
      <div className="result-meta">
        <span>{formatDateTime(result.createdAt)}</span>
        <span>
          시드 <span className="result-meta__seed">{result.seed}</span>
        </span>
      </div>

      {result.games.map((game, gameIndex) => (
        <div className="game-row" key={game.label}>
          <span className="game-row__label">{game.label}</span>
          <span className="game-row__balls">
            {game.numbers.map((n, ballIndex) => (
              <span
                // seed 가 바뀌면 다시 등장 연출이 돌도록 key 에 seed 를 섞는다.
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
          <span className="game-row__sum">합 {sum(game.numbers)}</span>
        </div>
      ))}
    </div>
  );
}
