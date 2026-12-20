import { useState } from 'react';

import {
  numberFrequency,
  recentDraws,
  sortByFrequency,
  type OfficialDraw,
} from '../domain/index.ts';
import { useI18n, type MessageKey } from '../i18n/index.ts';
import { BallView } from './BallView.tsx';

const RANGES: { labelKey: MessageKey; count: number | null }[] = [
  { labelKey: 'freq.recent50', count: 50 },
  { labelKey: 'freq.recent100', count: 100 },
  { labelKey: 'freq.all', count: null },
];

const COLLAPSED = 10;

export function FrequencyCard({ draws }: { draws: OfficialDraw[] }) {
  const t = useI18n((s) => s.t);
  const [rangeIndex, setRangeIndex] = useState(1);
  const [expanded, setExpanded] = useState(false);

  const range = RANGES[rangeIndex];
  const target = range.count === null ? draws : recentDraws(draws, range.count);
  const sorted = sortByFrequency(numberFrequency(target));

  const rounds = target.map((d) => d.round);
  const from = Math.min(...rounds);
  const to = Math.max(...rounds);
  const max = sorted[0]?.count ?? 0;

  const shown = expanded ? sorted : sorted.slice(0, COLLAPSED);

  return (
    <div className="card">
      <h2 className="section-title">{t('freq.title')}</h2>

      <div className="chip-row">
        {RANGES.map((item, index) => (
          <button
            key={item.labelKey}
            type="button"
            className="chip"
            aria-pressed={rangeIndex === index}
            onClick={() => setRangeIndex(index)}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </div>

      <p className="hint">
        {t('freq.summary', { count: target.length, from, to })}
      </p>

      <div className="freq-list">
        {shown.map(({ ball, count }) => (
          <div className="freq-row" key={ball}>
            <BallView n={ball} size="sm" />
            <div className="freq-track">
              <div
                className="freq-fill"
                style={{ width: max > 0 ? `${(count / max) * 100}%` : 0 }}
              />
            </div>
            <span className="freq-count">{count}</span>
          </div>
        ))}
      </div>

      {sorted.length > COLLAPSED && (
        <button
          type="button"
          className="btn btn--block btn--ghost"
          style={{ marginTop: 12 }}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t('freq.collapse') : t('freq.expandAll')}
        </button>
      )}

      <p className="hint">{t('freq.footnote')}</p>
    </div>
  );
}
