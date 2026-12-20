import { useState } from 'react';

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

/**
 * 시드를 직접 넣어 같은 번호를 다시 만든다.
 * 같은 시드 + 같은 조건이면 결과는 항상 같다.
 */
export function SeedBar() {
  const drawWithSeed = useLottoStore((s) => s.drawWithSeed);
  const currentSeed = useLottoStore((s) => s.result?.seed ?? null);
  const [value, setValue] = useState('');

  const trimmed = value.trim();
  const parsed = parseSeedInput(trimmed);
  const hasInput = trimmed.length > 0;
  const isInvalid = hasInput && parsed === null;

  return (
    <div className="card">
      <h2 className="section-title">시드로 재현하기</h2>
      <div className="seed-row">
        <input
          className="num-input"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_SEED}
          step={1}
          placeholder={
            currentSeed === null ? '시드 숫자 입력' : String(currentSeed)
          }
          value={value}
          aria-label="시드"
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
          재현
        </button>
      </div>
      {isInvalid && (
        <p className="hint" role="alert" style={{ color: 'var(--danger)' }}>
          시드는 0부터 {MAX_SEED.toLocaleString('ko-KR')} 사이의 정수만 입력할 수
          있어요.
        </p>
      )}
      <p className="hint">
        같은 시드와 같은 조건이면 언제든 같은 번호가 나옵니다. 조건을 바꾸면
        결과도 달라집니다.
      </p>
    </div>
  );
}
