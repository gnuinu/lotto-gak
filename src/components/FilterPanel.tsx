import { useEffect, useState } from 'react';

import { MAX_POSSIBLE_SUM, MIN_POSSIBLE_SUM } from '../domain/index.ts';
import { useI18n, type MessageKey } from '../i18n/index.ts';
import { useLottoStore } from '../store/useLottoStore.ts';
import { NumberGrid } from './NumberGrid.tsx';
import { Switch } from './Switch.tsx';

const DEFAULT_SUM_RANGE: [number, number] = [100, 175];

const CONSECUTIVE_CHOICES: { value: number; labelKey: MessageKey }[] = [
  { value: 1, labelKey: 'filter.consecutiveNone' },
  { value: 2, labelKey: 'filter.consecutiveTwo' },
  { value: 3, labelKey: 'filter.consecutiveThree' },
  { value: 6, labelKey: 'filter.consecutiveAny' },
];

export function FilterPanel() {
  const options = useLottoStore((s) => s.options);
  const setOddEvenBalance = useLottoStore((s) => s.setOddEvenBalance);
  const setSumRange = useLottoStore((s) => s.setSumRange);
  const setMaxConsecutive = useLottoStore((s) => s.setMaxConsecutive);
  const resetFilters = useLottoStore((s) => s.resetFilters);
  const t = useI18n((s) => s.t);

  return (
    <>
      <NumberGrid />

      <div className="card">
        <div className="field">
          <div>
            <div className="field__label">{t('filter.oddEvenTitle')}</div>
            <p className="field__desc">{t('filter.oddEvenDesc')}</p>
          </div>
          <Switch
            checked={options.oddEvenBalance}
            onChange={setOddEvenBalance}
            label={t('filter.oddEvenTitle')}
          />
        </div>
      </div>

      <SumRangeCard
        range={options.sumRange}
        onChange={setSumRange}
      />

      <div className="card">
        <h2 className="section-title">{t('filter.consecutiveTitle')}</h2>
        <div className="chip-row">
          {CONSECUTIVE_CHOICES.map(({ value, labelKey }) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={options.maxConsecutive === value}
              onClick={() => setMaxConsecutive(value)}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
        <p className="hint">{t('filter.consecutiveHint')}</p>
      </div>

      <button type="button" className="btn btn--block btn--ghost" onClick={resetFilters}>
        {t('filter.resetAll')}
      </button>
    </>
  );
}

interface SumRangeProps {
  range: [number, number] | null;
  onChange: (range: [number, number] | null) => void;
}

function SumRangeCard({ range, onChange }: SumRangeProps) {
  const t = useI18n((s) => s.t);
  const enabled = range !== null;
  const [lo, setLo] = useState(String((range ?? DEFAULT_SUM_RANGE)[0]));
  const [hi, setHi] = useState(String((range ?? DEFAULT_SUM_RANGE)[1]));

  useEffect(() => {
    if (range) {
      setLo(String(range[0]));
      setHi(String(range[1]));
    }
  }, [range]);

  const commit = (nextLo: string, nextHi: string) => {
    const parsedLo = Number.parseInt(nextLo, 10);
    const parsedHi = Number.parseInt(nextHi, 10);
    if (Number.isNaN(parsedLo) || Number.isNaN(parsedHi)) return;
    const clampedLo = clamp(parsedLo);
    const clampedHi = clamp(parsedHi);
    onChange(
      clampedLo <= clampedHi ? [clampedLo, clampedHi] : [clampedHi, clampedLo],
    );
  };

  return (
    <div className="card">
      <div className="field">
        <div>
          <div className="field__label">{t('filter.sumTitle')}</div>
          <p className="field__desc">
            {t('filter.sumDesc', { min: MIN_POSSIBLE_SUM, max: MAX_POSSIBLE_SUM })}
          </p>
        </div>
        <Switch
          checked={enabled}
          onChange={(value) => onChange(value ? DEFAULT_SUM_RANGE : null)}
          label={t('filter.sumToggleAria')}
        />
      </div>

      {enabled && (
        <div className="range-row">
          <input
            className="num-input"
            type="number"
            inputMode="numeric"
            min={MIN_POSSIBLE_SUM}
            max={MAX_POSSIBLE_SUM}
            value={lo}
            aria-label={t('filter.sumMinAria')}
            onChange={(e) => setLo(e.target.value)}
            onBlur={() => commit(lo, hi)}
          />
          <span className="range-row__tilde">~</span>
          <input
            className="num-input"
            type="number"
            inputMode="numeric"
            min={MIN_POSSIBLE_SUM}
            max={MAX_POSSIBLE_SUM}
            value={hi}
            aria-label={t('filter.sumMaxAria')}
            onChange={(e) => setHi(e.target.value)}
            onBlur={() => commit(lo, hi)}
          />
        </div>
      )}
    </div>
  );
}

function clamp(n: number): number {
  return Math.min(MAX_POSSIBLE_SUM, Math.max(MIN_POSSIBLE_SUM, n));
}
