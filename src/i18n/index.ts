import { create } from 'zustand';

import { MESSAGES } from './messages.ts';
import { HTML_LANG, LOCALES, type Locale, type Messages } from './types.ts';

export const LOCALE_KEY = 'lottogak:v1:locale';

export type MessageKey = keyof Messages;
export type TranslateParams = Record<string, string | number>;

function normalizeLocale(tag: string | undefined | null): Locale | null {
  if (!tag) return null;
  const lower = tag.toLowerCase();
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('zh')) return 'zh';
  return null;
}

/**
 * localStorage → navigator.languages → navigator.language → 'ko' 순으로 초기 언어를 결정한다.
 */
export function detectLocale(
  stored: string | null,
  navigatorLanguages?: readonly string[],
  navigatorLanguage?: string,
): Locale {
  if (stored && (LOCALES as readonly string[]).includes(stored)) {
    return stored as Locale;
  }
  if (navigatorLanguages) {
    for (const lang of navigatorLanguages) {
      const matched = normalizeLocale(lang);
      if (matched) return matched;
    }
  }
  const fallback = normalizeLocale(navigatorLanguage);
  if (fallback) return fallback;
  return 'ko';
}

function readStoredLocale(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(LOCALE_KEY);
  } catch {
    return null;
  }
}

function readInitialLocale(): Locale {
  if (typeof navigator === 'undefined') {
    return detectLocale(readStoredLocale());
  }
  return detectLocale(
    readStoredLocale(),
    navigator.languages,
    navigator.language,
  );
}

/** 간단한 `{key}` 및 `{count, singular|plural}` 치환 */
export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)(?:,\s*([^|}]+)\|([^}]+))?\}/g, (_, key, singular, plural) => {
    const val = params[key];
    if (val === undefined) return `{${key}}`;
    if (singular !== undefined && plural !== undefined) {
      return Number(val) === 1 ? singular : plural;
    }
    return String(val);
  });
}

export function translate(locale: Locale, key: MessageKey, params?: TranslateParams): string {
  const dict = MESSAGES[locale] ?? MESSAGES.ko;
  const template = dict[key] ?? MESSAGES.ko[key] ?? key;
  return interpolate(template, params);
}

function applyLocaleToDom(locale: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = HTML_LANG[locale];
  document.title = translate(locale, 'app.docTitle');

  const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', translate(locale, 'app.docDesc'));
  }
}

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: TranslateParams) => string;
}

const initialLocale = readInitialLocale();
applyLocaleToDom(initialLocale);

export const useI18n = create<I18nState>()((set, get) => ({
  locale: initialLocale,

  setLocale: (locale) => {
    applyLocaleToDom(locale);
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // 저장 실패 무시
    }
    set({ locale });
  },

  t: (key, params) => translate(get().locale, key, params),
}));

export { LOCALES, LOCALE_LABELS, HTML_LANG, type Locale, type Messages } from './types.ts';
export { MESSAGES } from './messages.ts';
