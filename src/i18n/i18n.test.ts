import { describe, expect, it } from 'vitest';

import {
  LOCALES,
  MESSAGES,
  detectLocale,
  interpolate,
  translate,
  useI18n,
} from './index.ts';

function extractPlaceholders(text: string): string[] {
  const matches = text.matchAll(/\{(\w+)(?:,[^}]*)?\}/g);
  return Array.from(new Set(Array.from(matches, (m) => m[1]))).sort();
}

describe('detectLocale', () => {
  it('localStorage 저장값이 있으면 최우선으로 사용한다', () => {
    expect(detectLocale('en', ['ja-JP'], 'ko-KR')).toBe('en');
    expect(detectLocale('zh', ['en-US'], 'en-US')).toBe('zh');
  });

  it('유효하지 않은 저장값은 무시하고 navigator.languages 를 확인한다', () => {
    expect(detectLocale('fr', ['ja-JP', 'en-US'], 'ko-KR')).toBe('ja');
    expect(detectLocale(null, ['zh-CN', 'en'], 'en')).toBe('zh');
  });

  it('navigator.languages 가 비어있으면 navigator.language 를 확인한다', () => {
    expect(detectLocale(null, [], 'en-US')).toBe('en');
    expect(detectLocale(null, undefined, 'ja')).toBe('ja');
  });

  it('지원하지 않는 브라우저 언어는 ko 기본값으로 떨어진다', () => {
    expect(detectLocale(null, ['de-DE', 'fr-FR'], 'es-ES')).toBe('ko');
    expect(detectLocale(null, [], undefined)).toBe('ko');
  });
});

describe('useI18n reactivity', () => {
  it('setLocale 호출 시 t 함수 참조가 갱신되고 ko -> ja -> en -> zh 번역이 즉시 반영된다', () => {
    const store = useI18n.getState();

    const expected: Record<
      (typeof LOCALES)[number],
      { title: string; cta: string; drawTab: string }
    > = {
      ko: { title: '당첨각', cta: '번호 뽑으러 가기', drawTab: '추첨' },
      ja: { title: '当選角', cta: '番号を選ぶ', drawTab: '抽選' },
      en: { title: 'Dangcheomgak', cta: 'Draw numbers', drawTab: 'Draw' },
      zh: { title: '中奖阁', cta: '去选号', drawTab: '选号' },
    };

    const order: (typeof LOCALES)[number][] = ['ko', 'ja', 'en', 'zh'];
    let prevT = useI18n.getState().t;

    // 시작 상태를 먼저 ko가 아닌 상태로 두어 모든 전이가 실제 변경되도록 보장
    store.setLocale('en');
    prevT = useI18n.getState().t;

    for (const locale of order) {
      let notified = false;
      const unsub = useI18n.subscribe((state) => {
        if (state.t !== prevT) notified = true;
      });

      useI18n.getState().setLocale(locale);
      unsub();

      const nextState = useI18n.getState();
      expect(nextState.locale).toBe(locale);
      expect(nextState.t).not.toBe(prevT);
      expect(notified).toBe(true);
      expect(nextState.t('app.title')).toBe(expected[locale].title);
      expect(nextState.t('landing.startCta')).toBe(expected[locale].cta);
      expect(nextState.t('tabs.draw')).toBe(expected[locale].drawTab);
      prevT = nextState.t;
    }

    // direct setState({ locale }) 호출 시에도 t 함수 참조가 갱신되어야 한다
    useI18n.setState({ locale: 'ja' });
    expect(useI18n.getState().t).not.toBe(prevT);
    expect(useI18n.getState().t('app.title')).toBe('当選角');

    // 다른 테스트를 위해 ko 로 복원
    useI18n.getState().setLocale('ko');
  });
});

describe('MESSAGES parity', () => {
  const koKeys = Object.keys(MESSAGES.ko).sort();

  it('4개 언어 모두 동일한 키 집합을 갖고 빈 값이 없다', () => {
    for (const locale of LOCALES) {
      const keys = Object.keys(MESSAGES[locale]).sort();
      expect(keys, locale).toEqual(koKeys);
      for (const key of keys) {
        const value = MESSAGES[locale][key as keyof typeof MESSAGES.ko];
        expect(typeof value, `${locale}.${key}`).toBe('string');
        expect(value.trim().length, `${locale}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('4개 언어 모두 동일한 치환 변수({placeholder})를 가진다', () => {
    for (const key of koKeys) {
      const k = key as keyof typeof MESSAGES.ko;
      const expectedVars = extractPlaceholders(MESSAGES.ko[k]);
      for (const locale of LOCALES) {
        expect(
          extractPlaceholders(MESSAGES[locale][k]),
          `${locale}.${key}`,
        ).toEqual(expectedVars);
      }
    }
  });

  it('interpolate 와 translate 가 변수 및 단복수를 올바르게 치환한다', () => {
    expect(interpolate('{count} {count, game|games}', { count: 1 })).toBe('1 game');
    expect(interpolate('{count} {count, game|games}', { count: 3 })).toBe('3 games');
    expect(translate('ko', 'result.sum', { sum: 120 })).toBe('합 120');
  });
});
