import { useEffect, useRef } from 'react';

import { useI18n } from '../i18n/index.ts';
import { useLottoStore } from '../store/useLottoStore.ts';

export function BottomBar() {
  const startDraw = useLottoStore((s) => s.startDraw);
  const isDrawing = useLottoStore((s) => s.isDrawing);
  const gameCount = useLottoStore((s) => s.options.gameCount);
  const t = useI18n((s) => s.t);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = barRef.current;
    if (!element) return;

    const apply = () => {
      document.documentElement.style.setProperty(
        '--bottom-bar-h',
        `${element.offsetHeight}px`,
      );
    };

    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(apply);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="bottom-bar" ref={barRef}>
      <div className="bottom-bar__inner">
        <button type="button" className="btn--primary" onClick={startDraw}>
          {isDrawing ? t('drum.skipButton') : t('bottom.drawButton', { count: gameCount })}
        </button>
        <p className="disclaimer">{t('bottom.disclaimer')}</p>
      </div>
    </div>
  );
}
