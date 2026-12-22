/**
 * 추첨 장면의 시간표. 결과는 이미 도메인이 정해 두었고, 여기서는
 * "몇 초에 어떤 공이 어느 칸으로 나오는가"만 정한다. 결과를 바꾸지 않는다.
 */
export interface ShowEvent {
  /** 추첨 시작부터의 초 */
  at: number;
  /** 게임 순서 (0 = A) */
  game: number;
  /** 받침 칸 (0~5, 번호 작은 순) */
  slot: number;
  ball: number;
  /** 통에서 칸까지 가는 데 걸리는 초 */
  travel: number;
}

export interface DrawShow {
  events: ShowEvent[];
  /** 게임별로 여섯 칸이 다 차는 시각 */
  rowDone: number[];
  /** 게임별로 받침을 비우는 시각. 마지막 게임은 비우지 않는다 */
  rowClear: number[];
  total: number;
}

const MIX_SEC = 1.1;
const FIRST = { gap: 0.46, travel: 0.72 };
const REST = { gap: 0.1, travel: 0.5 };
const HOLD_SEC = 0.32;
const CLEAR_SEC = 0.3;
const TAIL_SEC = 0.35;

/** 받침 칸이 왼쪽부터 차례로 차면 재미가 없어서 나오는 순서를 섞는다. 번호로만 정해져 늘 같다. */
function popOrder(numbers: readonly number[]): number[] {
  const key = (n: number, i: number) => (Math.imul(n * 31 + i * 17 + numbers[0], 2654435761) >>> 0) % 9973;
  return numbers.map((n, i) => ({ i, k: key(n, i) })).sort((a, b) => a.k - b.k || a.i - b.i).map((v) => v.i);
}

export function buildDrawShow(games: readonly (readonly number[])[]): DrawShow {
  const events: ShowEvent[] = [];
  const rowDone: number[] = [];
  const rowClear: number[] = [];
  let clock = MIX_SEC;

  games.forEach((numbers, game) => {
    const pace = game === 0 ? FIRST : REST;
    popOrder(numbers).forEach((slot, i) => {
      // 첫 게임의 마지막 공은 반 박자 더 기다리게 한다
      const wait = game === 0 && i === numbers.length - 1 ? 0.3 : 0;
      events.push({ at: clock + i * pace.gap + wait, game, slot, ball: numbers[slot], travel: pace.travel });
    });
    const done = events[events.length - 1].at + pace.travel;
    rowDone.push(done);
    if (game < games.length - 1) {
      rowClear.push(done + HOLD_SEC);
      clock = done + HOLD_SEC + CLEAR_SEC;
    } else {
      clock = done;
    }
  });

  return { events, rowDone, rowClear, total: clock + TAIL_SEC };
}
