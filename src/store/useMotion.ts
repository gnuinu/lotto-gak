import { create } from 'zustand';

export type MotionMode = 'on' | 'off';

export const MOTION_KEY = 'lottogak:v1:motion';

/**
 * 저장값과 OS 모션 축소 설정으로 초기 애니메이션 모드를 결정한다.
 * 테스트 가능하도록 순수 함수로 분리한다.
 */
export function resolveInitialMotion(
  stored: string | null,
  prefersReducedMotion: boolean,
): MotionMode {
  if (stored === 'on' || stored === 'off') return stored;
  return prefersReducedMotion ? 'off' : 'on';
}

function readStoredMotion(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(MOTION_KEY);
  } catch {
    return null;
  }
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyMotionToDom(mode: MotionMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-motion', mode);
}

interface MotionState {
  mode: MotionMode;
  enabled: boolean;
  setMode: (mode: MotionMode) => void;
  toggle: () => void;
}

const initialMode = resolveInitialMotion(
  readStoredMotion(),
  getPrefersReducedMotion(),
);
applyMotionToDom(initialMode);

export const useMotion = create<MotionState>()((set, get) => ({
  mode: initialMode,
  enabled: initialMode === 'on',

  setMode: (mode) => {
    applyMotionToDom(mode);
    try {
      localStorage.setItem(MOTION_KEY, mode);
    } catch {
      // 저장소 접근 불가 시 무시
    }
    set({ mode, enabled: mode === 'on' });
  },

  toggle: () => {
    const next: MotionMode = get().mode === 'on' ? 'off' : 'on';
    get().setMode(next);
  },
}));
