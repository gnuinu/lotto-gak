import type { Ball, OfficialDraw } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { BallView } from './BallView.tsx';

interface Props {
  draw: OfficialDraw;
  size?: 'md' | 'sm';
}

export function WinningNumbers({ draw, size = 'md' }: Props) {
  const t = useI18n((s) => s.t);
  return (
    <div className="winning">
      <div className="winning__main">
        {draw.numbers.map((n: Ball) => (
          <BallView key={n} n={n} size={size} />
        ))}
      </div>
      <span className="winning__plus" aria-hidden="true">
        +
      </span>
      <div className="winning__bonus">
        <BallView n={draw.bonus} size={size} />
        <span className="winning__bonus-label">{t('win.bonus')}</span>
      </div>
    </div>
  );
}
