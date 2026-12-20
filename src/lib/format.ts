import type { DrawFailureReason, DrawResult } from '../domain/index.ts';
import { translate, type Locale, type MessageKey } from '../i18n/index.ts';

const FAILURE_KEY_MAP: Partial<Record<DrawFailureReason, MessageKey>> = {
  FILTER_TOO_STRICT: 'failure.FILTER_TOO_STRICT',
  INVALID_GAME_COUNT: 'failure.INVALID_GAME_COUNT',
  INVALID_BALL: 'failure.INVALID_BALL',
  TOO_MANY_INCLUDE: 'failure.TOO_MANY_INCLUDE',
  INCLUDE_EXCLUDE_OVERLAP: 'failure.INCLUDE_EXCLUDE_OVERLAP',
  NOT_ENOUGH_CANDIDATES: 'failure.NOT_ENOUGH_CANDIDATES',
  INVALID_SUM_RANGE: 'failure.INVALID_SUM_RANGE',
  INVALID_MAX_CONSECUTIVE: 'failure.INVALID_MAX_CONSECUTIVE',
};

/** 도메인 실패 사유를 현재 언어의 쉬운 안내 문구로 바꾼다. */
export function failureMessage(reason: DrawFailureReason, locale: Locale = 'ko'): string {
  const key = FAILURE_KEY_MAP[reason] ?? 'failure.DEFAULT';
  return translate(locale, key);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 2026. 08. 08. 21:04 */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}. ${pad(d.getMonth() + 1)}. ${pad(d.getDate())}. ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

/** 공유/복사용 텍스트. 재현 번호를 함께 담아 상대도 같은 번호를 만들 수 있게 한다. */
export function formatResultText(result: DrawResult, locale: Locale = 'ko'): string {
  const lines = result.games.map(
    (game) =>
      `${game.label}  ${game.numbers.map((n) => pad(n)).join('  ')}`,
  );
  return [
    translate(locale, 'share.header'),
    ...lines,
    '',
    translate(locale, 'share.reproCode', { seed: result.seed }),
    formatDateTime(result.createdAt),
    translate(locale, 'share.disclaimer'),
  ].join('\n');
}
