import type { Ball } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { ballColor } from '../lib/ballColor.ts';

interface Props {
  n: Ball;
  size?: 'md' | 'sm' | 'fluid';
}

export function BallView({ n, size = 'md' }: Props) {
  const t = useI18n((s) => s.t);
  return (
    <span
      className={`ball ball--${size}`}
      style={{
        backgroundColor: ballColor(n),
      }}
      aria-label={t('ball.aria', { n })}
    >
      <span className="ball__num">{n}</span>
    </span>
  );
}
