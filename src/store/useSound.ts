import { create } from 'zustand';

export type SoundMode = 'on' | 'off';

export const SOUND_KEY = 'lottogak:v1:sound';

/**
 * 저장값으로 초기 효과음/햅틱 모드를 결정한다 (기본 ON).
 * 테스트 가능하도록 순수 함수로 분리한다.
 */
export function resolveInitialSound(stored: string | null): SoundMode {
  if (stored === 'on' || stored === 'off') return stored;
  return 'on';
}

function readStoredSound(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(SOUND_KEY);
  } catch {
    return null;
  }
}

interface SoundState {
  mode: SoundMode;
  enabled: boolean;
  setMode: (mode: SoundMode) => void;
  toggle: () => void;
}

const initialMode = resolveInitialSound(readStoredSound());

export const useSound = create<SoundState>()((set, get) => ({
  mode: initialMode,
  enabled: initialMode === 'on',

  setMode: (mode) => {
    try {
      localStorage.setItem(SOUND_KEY, mode);
    } catch {
      // 저장소 접근 불가 시 무시
    }
    set({ mode, enabled: mode === 'on' });
  },

  toggle: () => {
    const next: SoundMode = get().mode === 'on' ? 'off' : 'on';
    get().setMode(next);
  },
}));
