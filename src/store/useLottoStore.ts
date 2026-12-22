import { create } from 'zustand';

import {
  DEFAULT_MAX_CONSECUTIVE,
  MAX_INCLUDE,
  PICK_COUNT,
  defaultOptions,
  drawGames,
  latestDraw,
  type Ball,
  type DrawFailureReason,
  type DrawOptions,
  type DrawResult,
  type HistoryEntry,
  type OfficialDraw,
} from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { loadOfficialDraws } from '../lib/draws.ts';
import { randomSeed } from '../lib/seed.ts';
import { buildDrawShow } from '../lib/drawShow.ts';
import { playDrawReveal, playDrawStart } from '../lib/sfx.ts';
import {
  HISTORY_LIMIT,
  loadHistory,
  makeEntryId,
  saveHistory,
} from '../lib/storage.ts';
import { useMotion } from './useMotion.ts';

export type TabId = 'draw' | 'filter' | 'history' | 'win';
export type DrawsStatus = 'idle' | 'loading' | 'ready' | 'unavailable';
export type BallState = 'none' | 'include' | 'exclude';

let drawTimer: number | null = null;

interface LottoState {
  tab: TabId;
  options: DrawOptions;
  result: DrawResult | null;
  failure: DrawFailureReason | null;
  notice: string | null;
  history: HistoryEntry[];
  /** 45개 공 물리 드럼 고속 추첨 연출 진행 여부 */
  isDrawing: boolean;
  pendingSeed: number | null;
  /** 연출 중에 하나씩 공개할 결과. 같은 시드로 다시 뽑아도 같으므로 미리 계산해 둔다 */
  pendingResult: DrawResult | null;

  draws: OfficialDraw[];
  drawsStatus: DrawsStatus;
  selectedRound: number | null;
  manualNumbers: Ball[];

  setTab: (tab: TabId) => void;
  setGameCount: (count: number) => void;
  cycleBall: (ball: Ball) => void;
  clearBallSelection: () => void;
  setOddEvenBalance: (value: boolean) => void;
  setSumRange: (range: [number, number] | null) => void;
  setMaxConsecutive: (value: number) => void;
  resetFilters: () => void;

  draw: () => void;
  startDraw: () => void;
  finishDraw: () => void;
  drawWithSeed: (seed: number) => void;
  dismissNotice: () => void;

  restore: (entry: HistoryEntry) => void;
  removeHistoryEntry: (id: string) => void;
  clearHistory: () => void;

  loadDrawData: () => Promise<void>;
  setSelectedRound: (round: number) => void;
  toggleManualNumber: (ball: Ball) => void;
  clearManualNumbers: () => void;
  setManualNumbers: (numbers: Ball[]) => void;
}

function sameOptions(a: DrawOptions, b: DrawOptions): boolean {
  return (
    a.gameCount === b.gameCount &&
    a.oddEvenBalance === b.oddEvenBalance &&
    a.maxConsecutive === b.maxConsecutive &&
    a.include.join(',') === b.include.join(',') &&
    a.exclude.join(',') === b.exclude.join(',') &&
    String(a.sumRange) === String(b.sumRange)
  );
}

function ballStateOf(options: DrawOptions, ball: Ball): BallState {
  if (options.include.includes(ball)) return 'include';
  if (options.exclude.includes(ball)) return 'exclude';
  return 'none';
}

function clearDrawTimer(): void {
  if (drawTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(drawTimer);
    drawTimer = null;
  }
}

export const useLottoStore = create<LottoState>()((set, get) => ({
  tab: 'draw',
  options: defaultOptions(),
  result: null,
  failure: null,
  notice: null,
  history: loadHistory(),
  isDrawing: false,
  pendingSeed: null,
  pendingResult: null,

  draws: [],
  drawsStatus: 'idle',
  selectedRound: null,
  manualNumbers: [],

  setTab: (tab) => set({ tab }),

  setGameCount: (count) =>
    set((state) => ({
      options: { ...state.options, gameCount: count },
    })),

  cycleBall: (ball) =>
    set((state) => {
      const { options } = state;
      const current = ballStateOf(options, ball);

      if (current === 'include') {
        return {
          options: {
            ...options,
            include: options.include.filter((n) => n !== ball),
            exclude: [...options.exclude, ball],
          },
          notice: null,
        };
      }

      if (current === 'exclude') {
        return {
          options: {
            ...options,
            exclude: options.exclude.filter((n) => n !== ball),
          },
          notice: null,
        };
      }

      if (options.include.length >= MAX_INCLUDE) {
        return {
          options: { ...options, exclude: [...options.exclude, ball] },
          notice: useI18n.getState().t('notice.maxInclude', { max: MAX_INCLUDE, ball }),
        };
      }

      return {
        options: { ...options, include: [...options.include, ball] },
        notice: null,
      };
    }),

  clearBallSelection: () =>
    set((state) => ({
      options: { ...state.options, include: [], exclude: [] },
      notice: null,
    })),

  setOddEvenBalance: (value) =>
    set((state) => ({
      options: { ...state.options, oddEvenBalance: value },
    })),

  setSumRange: (range) =>
    set((state) => ({ options: { ...state.options, sumRange: range } })),

  setMaxConsecutive: (value) =>
    set((state) => ({
      options: { ...state.options, maxConsecutive: value },
    })),

  resetFilters: () =>
    set((state) => ({
      options: { ...defaultOptions(), gameCount: state.options.gameCount },
      failure: null,
      notice: null,
    })),

  draw: () => {
    clearDrawTimer();
    set({ isDrawing: false, pendingSeed: null, pendingResult: null });
    get().drawWithSeed(randomSeed());
  },

  startDraw: () => {
    // 애니메이션이 꺼져 있거나 SSR 환경이면 즉시 결과를 보여준다.
    if (!useMotion.getState().enabled || typeof window === 'undefined') {
      get().draw();
      return;
    }

    // 이미 추첨 연출 중이면 한 번 더 탭했을 때 즉시 결과로 건너뛴다.
    if (get().isDrawing) {
      get().finishDraw();
      return;
    }

    clearDrawTimer();
    const seed = randomSeed();
    const outcome = drawGames(seed, get().options);
    // 조건이 안 맞으면 공을 돌려 봐야 소용없다. 바로 이유를 알려 준다.
    if (!outcome.ok) {
      get().drawWithSeed(seed);
      return;
    }
    playDrawStart();
    set({ tab: 'draw', isDrawing: true, pendingSeed: seed, pendingResult: outcome.result, failure: null });

    drawTimer = window.setTimeout(() => {
      get().finishDraw();
    }, buildDrawShow(outcome.result.games.map((g) => g.numbers)).total * 1000);
  },

  finishDraw: () => {
    clearDrawTimer();
    const seed = get().pendingSeed;
    set({ isDrawing: false, pendingSeed: null, pendingResult: null });
    if (seed !== null) {
      get().drawWithSeed(seed);
    }
  },

  drawWithSeed: (seed) => {
    const { options, history } = get();
    const outcome = drawGames(seed, options);

    if (!outcome.ok) {
      set({ failure: outcome.reason, result: null, tab: 'draw' });
      return;
    }

    const previous = history[0];
    const isRepeat =
      previous !== undefined &&
      previous.result.seed === outcome.result.seed &&
      sameOptions(previous.result.options, outcome.result.options);

    const entry: HistoryEntry = {
      id: makeEntryId(outcome.result.seed, outcome.result.createdAt),
      result: outcome.result,
    };

    set({
      result: outcome.result,
      failure: null,
      tab: 'draw',
      options: outcome.result.options,
      history: isRepeat ? history : [entry, ...history].slice(0, HISTORY_LIMIT),
    });
    saveHistory(get().history);
    playDrawReveal();
  },

  dismissNotice: () => set({ notice: null }),

  restore: (entry) => {
    clearDrawTimer();
    set({
      result: entry.result,
      options: { ...defaultOptions(), ...entry.result.options },
      failure: null,
      notice: null,
      isDrawing: false,
      pendingSeed: null,
      pendingResult: null,
      tab: 'draw',
    });
  },

  removeHistoryEntry: (id) => {
    set((state) => ({ history: state.history.filter((e) => e.id !== id) }));
    saveHistory(get().history);
  },

  clearHistory: () => {
    set({ history: [] });
    saveHistory([]);
  },

  loadDrawData: async () => {
    const status = get().drawsStatus;
    if (status === 'loading' || status === 'ready') return;

    set({ drawsStatus: 'loading' });
    const outcome = await loadOfficialDraws();

    if (!outcome.ok) {
      set({ drawsStatus: 'unavailable' });
      return;
    }

    set({
      draws: outcome.draws,
      drawsStatus: 'ready',
      selectedRound: latestDraw(outcome.draws)?.round ?? null,
    });
  },

  setSelectedRound: (round) => set({ selectedRound: round }),

  toggleManualNumber: (ball) =>
    set((state) => {
      if (state.manualNumbers.includes(ball)) {
        return { manualNumbers: state.manualNumbers.filter((n) => n !== ball) };
      }
      if (state.manualNumbers.length >= PICK_COUNT) return {};
      return {
        manualNumbers: [...state.manualNumbers, ball].sort((a, b) => a - b),
      };
    }),

  clearManualNumbers: () => set({ manualNumbers: [] }),

  setManualNumbers: (numbers) =>
    set({
      manualNumbers: Array.from(new Set(numbers))
        .slice(0, PICK_COUNT)
        .sort((a, b) => a - b),
    }),
}));

export { ballStateOf, DEFAULT_MAX_CONSECUTIVE };
