import { beforeEach, describe, expect, it } from 'vitest';

import { MAX_INCLUDE, PICK_COUNT, defaultOptions } from '../domain/index.ts';
import { useI18n } from '../i18n/index.ts';
import { useLottoStore } from './useLottoStore.ts';

function resetStore() {
  useI18n.setState({ locale: 'ko' });
  useLottoStore.setState({
    tab: 'draw',
    options: defaultOptions(),
    result: null,
    failure: null,
    notice: null,
    history: [],
    draws: [],
    drawsStatus: 'idle',
    selectedRound: null,
    manualNumbers: [],
  });
}

describe('useLottoStore', () => {
  beforeEach(() => {
    resetStore();
  });

  it('게임 수를 변경한다', () => {
    useLottoStore.getState().setGameCount(3);
    expect(useLottoStore.getState().options.gameCount).toBe(3);
  });

  it('cycleBall 은 없음 -> 고정 -> 제외 -> 없음 순으로 순환한다', () => {
    const { cycleBall } = useLottoStore.getState();

    cycleBall(7);
    expect(useLottoStore.getState().options.include).toEqual([7]);
    expect(useLottoStore.getState().options.exclude).toEqual([]);

    cycleBall(7);
    expect(useLottoStore.getState().options.include).toEqual([]);
    expect(useLottoStore.getState().options.exclude).toEqual([7]);

    cycleBall(7);
    expect(useLottoStore.getState().options.include).toEqual([]);
    expect(useLottoStore.getState().options.exclude).toEqual([]);
  });

  it('고정수가 MAX_INCLUDE 개면 새 번호는 제외수로 들어가고 안내 문구가 표시된다', () => {
    const store = useLottoStore.getState();
    for (let n = 1; n <= MAX_INCLUDE; n += 1) {
      store.cycleBall(n);
    }
    store.cycleBall(45);

    const state = useLottoStore.getState();
    expect(state.options.include).toHaveLength(MAX_INCLUDE);
    expect(state.options.exclude).toContain(45);
    expect(state.notice).toContain('45번');
  });

  it('drawWithSeed 는 같은 시드/조건으로 동일 결과를 만들고 중복 이력을 쌓지 않는다', () => {
    const store = useLottoStore.getState();
    store.setTab('filter');
    store.drawWithSeed(12345);

    const first = useLottoStore.getState();
    expect(first.tab).toBe('draw');
    expect(first.result?.seed).toBe(12345);
    expect(first.history).toHaveLength(1);

    first.drawWithSeed(12345);
    const second = useLottoStore.getState();
    expect(second.result?.games).toEqual(first.result?.games);
    expect(second.history).toHaveLength(1);
  });

  it('조건이 불가능하면 failure 를 기록하고 draw 탭으로 이동한다', () => {
    const store = useLottoStore.getState();
    store.setTab('filter');
    store.setSumRange([21, 21]);
    store.cycleBall(45);
    store.drawWithSeed(1);

    const state = useLottoStore.getState();
    expect(state.tab).toBe('draw');
    expect(state.result).toBeNull();
    expect(state.failure).not.toBeNull();
  });

  it('restore 와 removeHistoryEntry / clearHistory 가 동작한다', () => {
    const store = useLottoStore.getState();
    store.drawWithSeed(111);
    store.drawWithSeed(222);

    const entries = useLottoStore.getState().history;
    expect(entries).toHaveLength(2);

    store.restore(entries[1]);
    expect(useLottoStore.getState().result?.seed).toBe(111);

    store.removeHistoryEntry(entries[0].id);
    expect(useLottoStore.getState().history).toHaveLength(1);

    store.clearHistory();
    expect(useLottoStore.getState().history).toHaveLength(0);
  });

  it('toggleManualNumber 는 PICK_COUNT 개를 넘지 않고 정렬을 유지한다', () => {
    const { toggleManualNumber } = useLottoStore.getState();
    [10, 2, 30, 5, 22, 41, 45].forEach((n) => toggleManualNumber(n));

    const state = useLottoStore.getState();
    expect(state.manualNumbers).toHaveLength(PICK_COUNT);
    expect(state.manualNumbers).toEqual([2, 5, 10, 22, 30, 41]);
  });
});
