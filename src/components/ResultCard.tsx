import { useState } from 'react';

import { sum, type DrawResult, type Game } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { formatDateTime } from '../lib/format.ts';
import { BallView } from './BallView.tsx';

interface Props {
  result: DrawResult;
  /** 추첨 장면이 진행 중이면 지금까지 끝난 게임 수. 나머지 줄은 빈칸으로 둔다 */
  revealed?: number;
}

export function ResultCard({ result, revealed }: Props) {
  const t = useI18n((s) => s.t);
  const shown = revealed ?? result.games.length;
  return (
    <div className="card result-card" role={revealed === undefined ? 'status' : undefined}>
      <div className="result-meta">
        <span>{formatDateTime(result.createdAt)}</span>
        <span>
          {t('result.reproCode')} <span className="result-meta__seed">{result.seed}</span>
        </span>
      </div>

      {result.games.map((game, index) =>
        index < shown ? (
          <GameRow key={game.label} game={game} startMs={revealed === undefined ? index * 90 : 0} />
        ) : (
          <div className="game-row game-row--waiting" key={`${game.label}-wait`} aria-hidden="true">
            <span className="game-row__label">{game.label}</span>
            <span className="game-row__balls">
              {game.numbers.map((n) => (
                <span key={n} className="ball-slot" />
              ))}
            </span>
            <span className="game-row__sum" />
          </div>
        ),
      )}
    </div>
  );
}

function GameRow({ game, startMs }: { game: Game; startMs: number }) {
  const t = useI18n((s) => s.t);
  // 처음 나타날 때의 지연만 쓴다. 나중에 값이 바뀌면 공이 다시 튀어나온다.
  const [delay] = useState(startMs);
  return (
    <div className="game-row">
      <span className="game-row__label">{game.label}</span>
      <span className="game-row__balls">
        {game.numbers.map((n, i) => (
          <span key={n} className="ball-pop" style={{ animationDelay: `${delay + i * 45}ms` }}>
            <BallView n={n} size="fluid" />
          </span>
        ))}
      </span>
      <span className="game-row__sum">{t('result.sum', { sum: sum(game.numbers) })}</span>
    </div>
  );
}
