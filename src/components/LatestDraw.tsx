import { useEffect } from 'react';

import { latestDraw } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { WinningNumbers } from './WinningNumbers.tsx';

/** 표지의 최근 당첨 번호. 데이터가 없으면 아무것도 그리지 않는다. */
export function LatestDraw({ onOpen }: { onOpen: () => void }) {
  const draws = useLottoStore((s) => s.draws);
  const status = useLottoStore((s) => s.drawsStatus);
  const loadDrawData = useLottoStore((s) => s.loadDrawData);
  const locale = useI18n((s) => s.locale);
  const t = useI18n((s) => s.t);

  useEffect(() => {
    void loadDrawData();
  }, [loadDrawData]);

  const latest = latestDraw(draws);
  // 불러오는 동안 자리를 잡아 두어 아래 내용이 밀리지 않게 한다
  if (!latest) return status === 'unavailable' ? null : <div className="latest latest--loading" />;

  const day = new Date(`${latest.date}T00:00:00`);
  const date = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'long' }).format(day);
  return (
    <section className="latest">
      <div className="latest__head">
        <h2>{t('landing.latest', { round: latest.round })}</h2>
        <span>{date}</span>
      </div>
      <WinningNumbers draw={latest} />
      <button type="button" className="latest__more" onClick={onOpen}>
        {t('landing.latestMore')}
      </button>
    </section>
  );
}
