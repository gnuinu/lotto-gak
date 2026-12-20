import { useState } from 'react';

import { useI18n } from '../i18n/index.ts';
import { useLottoStore } from '../store/useLottoStore.ts';

const MAX_SEED = 0xffffffff;

function parseSeedInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_SEED) {
    return null;
  }
  return value;
}

export function SeedBar() {
  const drawWithSeed = useLottoStore((s) => s.drawWithSeed);
  const currentSeed = useLottoStore((s) => s.result?.seed ?? null);
  const locale = useI18n((s) => s.locale);
  const t = useI18n((s) => s.t);
  const [value, setValue] = useState('');

  const trimmed = value.trim();
  const parsed = parseSeedInput(trimmed);
  const hasInput = trimmed.length > 0;
  const isInvalid = hasInput && parsed === null;

  return (
    <div className="card">
      <h2 className="section-title">{t('seed.title')}</h2>
      <div className="seed-row">
        <input
          className="num-input"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_SEED}
          step={1}
          placeholder={
            currentSeed === null ? t('seed.placeholder') : String(currentSeed)
          }
          value={value}
          aria-label={t('seed.ariaLabel')}
          aria-invalid={isInvalid}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && parsed !== null) drawWithSeed(parsed);
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={parsed === null}
          onClick={() => parsed !== null && drawWithSeed(parsed)}
        >
          {t('seed.apply')}
        </button>
      </div>
      {isInvalid && (
        <p className="hint" role="alert" style={{ color: 'var(--danger)' }}>
          {t('seed.invalid', { max: MAX_SEED.toLocaleString(locale) })}
        </p>
      )}
      <p className="hint">{t('seed.hint')}</p>
    </div>
  );
}
