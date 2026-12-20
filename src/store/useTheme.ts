import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

const THEME_KEY = 'lottogak:v1:theme';
const DARK_THEME_COLOR = '#101318';
const LIGHT_THEME_COLOR = '#f5f6fa';

function readStoredTheme(): ThemeMode {
  if (typeof localStorage === 'undefined') return 'system';
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw;
  } catch {
    // 저장소 접근 불가 시 기본값 유지
  }
  return 'system';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? getSystemTheme() : mode;
}

function applyThemeToDom(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', resolved);

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
}

interface ThemeState {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
  syncSystem: () => void;
}

const initialMode = readStoredTheme();
const initialResolved = resolveTheme(initialMode);
applyThemeToDom(initialResolved);

export const useTheme = create<ThemeState>()((set, get) => ({
  mode: initialMode,
  resolved: initialResolved,

  setMode: (mode) => {
    const resolved = resolveTheme(mode);
    applyThemeToDom(resolved);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      // 저장 실패는 무시
    }
    set({ mode, resolved });
  },

  toggle: () => {
    const next: ResolvedTheme = get().resolved === 'dark' ? 'light' : 'dark';
    get().setMode(next);
  },

  syncSystem: () => {
    if (get().mode !== 'system') return;
    const resolved = getSystemTheme();
    applyThemeToDom(resolved);
    set({ resolved });
  },
}));

/** 앱 시작 시 1회 호출해 OS 테마 변경을 추적한다. */
export function initThemeListener(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => useTheme.getState().syncSystem();
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
