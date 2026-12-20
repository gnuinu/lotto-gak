import { useEffect } from 'react';

import { findDraw, latestDraw } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { FrequencyCard } from './FrequencyCard.tsx';
import { ManualCheck } from './ManualCheck.tsx';
import { MyNumbersCheck } from './MyNumbersCheck.tsx';
import { WinningNumbers } from './WinningNumbers.tsx';

export function WinPanel() {
  const draws = useLottoStore((s) => s.draws);
  const status = useLottoStore((s) => s.drawsStatus);
  const selectedRound = useLottoStore((s) => s.selectedRound);
  const setSelectedRound = useLottoStore((s) => s.setSelectedRound);
  const loadDrawData = useLottoStore((s) => s.loadDrawData);
  const t = useI18n((s) => s.t);

  useEffect(() => {
    void loadDrawData();
  }, [loadDrawData]);

  if (status === 'idle' || status === 'loading') {
    return <p className="empty">{t('win.loading')}</p>;
  }

  if (status === 'unavailable') {
    return (
      <div className="card">
        <h2 className="section-title">{t('win.unavailableTitle')}</h2>
        <p className="hint" style={{ marginTop: 0 }}>
          {t('win.unavailableDesc1')}
        </p>
        <p className="hint">{t('win.unavailableDesc2')}</p>
      </div>
    );
  }

  const latest = latestDraw(draws);
  const current =
    (selectedRound !== null ? findDraw(draws, selectedRound) : null) ?? latest;

  if (!current || !latest) {
    return <p className="empty">{t('win.empty')}</p>;
  }

  const first = draws[0].round;
  const index = draws.findIndex((draw) => draw.round === current.round);
  const prev = index > 0 ? draws[index - 1] : null;
  const next = index >= 0 && index < draws.length - 1 ? draws[index + 1] : null;

  return (
    <>
      <div className="card">
        <div className="round-nav">
          <button
            type="button"
            className="round-nav__btn"
            disabled={!prev}
            aria-label={t('win.prevRound')}
            onClick={() => prev && setSelectedRound(prev.round)}
          >
            ◀
          </button>
          <div className="round-nav__center">
            <div className="round-nav__round">{t('win.roundLabel', { round: current.round })}</div>
            <div className="round-nav__date">{current.date}</div>
          </div>
          <button
            type="button"
            className="round-nav__btn"
            disabled={!next}
            aria-label={t('win.nextRound')}
            onClick={() => next && setSelectedRound(next.round)}
          >
            ▶
          </button>
        </div>

        <WinningNumbers draw={current} />

        <div className="round-nav__foot">
          <span className="hint" style={{ margin: 0 }}>
            {t('win.dataRange', { count: draws.length, first, last: latest.round })}
          </span>
          {current.round !== latest.round && (
            <button
              type="button"
              className="history-item__btn"
              onClick={() => setSelectedRound(latest.round)}
            >
              {t('win.goLatest')}
            </button>
          )}
        </div>
      </div>

      <ManualCheck draw={current} />
      <MyNumbersCheck draw={current} />
      <FrequencyCard draws={draws} />
    </>
  );
}
