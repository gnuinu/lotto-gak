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
import {
  HISTORY_LIMIT,
  loadHistory,
  makeEntryId,
  saveHistory,
} from '../lib/storage.ts';

export type TabId = 'draw' | 'filter' | 'history' | 'win';

/**
 * 당첨 번호 데이터 상태.
 * unavailable = 파일이 아직 배포되지 않았거나 비어 있음. 이때도 추첨은 정상 동작한다.
 */
export type DrawsStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

/** 번호 그리드에서 한 번호가 가질 수 있는 상태. */
export type BallState = 'none' | 'include' | 'exclude';

interface LottoState {
  tab: TabId;
  options: DrawOptions;
  result: DrawResult | null;
  /** 마지막 추첨 실패 사유. 성공하면 null 로 지워진다. */
  failure: DrawFailureReason | null;
  /** 안내 문구(고정수 5개 초과 등). 도메인 실패와 구분한다. */
  notice: string | null;
  history: HistoryEntry[];

  /** 실제 회차 당첨 번호 (Phase 2). 정적 파일에서 한 번만 읽는다. */
  draws: OfficialDraw[];
  drawsStatus: DrawsStatus;
  /** 당첨 탭에서 보고 있는 회차. */
  selectedRound: number | null;
  /**
   * 당첨 탭에서 직접 입력한 대조용 번호. 최대 6개.
   *
   * 일부러 localStorage 에 저장하지 않는다 — 저장 키는 이력 하나만 쓴다는 규칙을
   * 지키려는 것이고, 이건 "지금 이 회차와 견줘 보는" 임시 입력이다.
   */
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

/**
 * 두 옵션이 추첨 결과에 같은 영향을 주는지 비교한다.
 * 도메인에서 정규화된 옵션끼리만 비교하므로 순서 차이는 이미 사라진 상태다.
 */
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

export const useLottoStore = create<LottoState>()((set, get) => ({
  tab: 'draw',
  options: defaultOptions(),
  result: null,
  failure: null,
  notice: null,
  history: loadHistory(),

  draws: [],
  drawsStatus: 'idle',
  selectedRound: null,
  manualNumbers: [],

  setTab: (tab) => set({ tab }),

  setGameCount: (count) =>
    set((state) => ({
      options: { ...state.options, gameCount: count },
    })),

  /**
   * 지정 없음 → 고정수 → 제외수 → 지정 없음 순으로 순환한다.
   * 고정수가 이미 5개면 고정수 단계를 건너뛰고 제외수로 간다.
   */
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

  draw: () => get().drawWithSeed(randomSeed()),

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
  },

  dismissNotice: () => set({ notice: null }),

  restore: (entry) =>
    set({
      result: entry.result,
      options: { ...defaultOptions(), ...entry.result.options },
      failure: null,
      notice: null,
      tab: 'draw',
    }),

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
