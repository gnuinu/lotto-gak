import { describe, expect, it } from 'vitest';

import { defaultOptions, drawGames } from '../domain/index.ts';
import { buildDrawShow } from './drawShow.ts';

function gamesOf(seed: number, gameCount: number): number[][] {
  const outcome = drawGames(seed, { ...defaultOptions(), gameCount }, 0);
  if (!outcome.ok) throw new Error(outcome.reason);
  return outcome.result.games.map((g) => [...g.numbers]);
}

describe('buildDrawShow', () => {
  it('뽑힌 번호를 하나도 빠짐없이, 자기 칸으로 한 번씩만 내보낸다', () => {
    for (const seed of [1, 77, 868748621]) {
      const games = gamesOf(seed, 5);
      const show = buildDrawShow(games);
      expect(show.events).toHaveLength(30);
      games.forEach((numbers, g) => {
        const row = show.events.filter((e) => e.game === g);
        expect([...row].sort((a, b) => a.slot - b.slot).map((e) => e.ball)).toEqual(numbers);
      });
    }
  });

  it('시각이 앞으로만 흐르고, 받침은 줄이 다 찬 뒤 다음 공이 나오기 전에 비운다', () => {
    const show = buildDrawShow(gamesOf(5, 5));
    for (let i = 1; i < show.events.length; i += 1) {
      expect(show.events[i].at).toBeGreaterThan(show.events[i - 1].at);
    }
    show.rowClear.forEach((at, g) => {
      expect(at).toBeGreaterThan(show.rowDone[g]);
      expect(show.events.find((e) => e.game === g + 1)!.at).toBeGreaterThan(at);
    });
    expect(show.total).toBeGreaterThan(show.rowDone[4]);
  });

  it('한 게임이든 다섯 게임이든 지루하지 않은 길이로 끝난다', () => {
    expect(buildDrawShow(gamesOf(9, 1)).total).toBeLessThan(5.5);
    expect(buildDrawShow(gamesOf(9, 5)).total).toBeLessThan(12);
  });
});
