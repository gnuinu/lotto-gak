import { describe, expect, it } from 'vitest';

import {
  BALL_COUNT,
  BALL_R,
  MAX_THROW,
  clampThrow,
  createBalls,
  createSettledBalls,
  facingTurn,
  insideDrum,
  isSettled,
  kick,
  pickBall,
  stepDrum,
  type DrumBall,
} from './physics.ts';

const deepest = (balls: DrumBall[]) => {
  let worst = 0;
  balls.forEach((a, i) =>
    balls.slice(i + 1).forEach((b) => {
      worst = Math.max(worst, 2 * BALL_R - Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]));
    }),
  );
  return worst;
};
const farthest = (balls: DrumBall[]) => Math.max(...balls.map((b) => Math.hypot(...b.p)));

describe('3D 추첨기 물리', () => {
  it('1번부터 45번까지 하나씩 있다', () => {
    const ids = createBalls(7).map((b) => b.id).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: BALL_COUNT }, (_, i) => i + 1));
  });

  it('쌓인 공은 통 안의 아래쪽에 있고 서로 파고들지 않는다', () => {
    const balls = createSettledBalls(20261223);
    expect(farthest(balls)).toBeLessThanOrEqual(1 - BALL_R + 1e-6);
    expect(deepest(balls)).toBeLessThan(BALL_R * 0.12);
    expect(balls.reduce((s, b) => s + b.p[1], 0) / BALL_COUNT).toBeLessThan(-0.35);
  });

  it('같은 seed 면 같은 모습이다', () => {
    expect(createSettledBalls(3)).toEqual(createSettledBalls(3));
  });

  it('멈춘 공은 번호가 보는 쪽으로 바로 선다', () => {
    for (const b of createSettledBalls(11)) expect(Math.hypot(...facingTurn(b.q))).toBeLessThan(0.02);
  });

  it('섞는 동안 통을 벗어나지 않고 위까지 떠오른다', () => {
    const balls = createSettledBalls(5);
    kick(balls, 9);
    let top = -1;
    for (let i = 0; i < 240; i += 1) {
      stepDrum(balls, 1 / 60, 'boost', i / 60);
      top = Math.max(top, ...balls.map((b) => b.p[1]));
      expect(farthest(balls)).toBeLessThanOrEqual(1 - BALL_R + 1e-6);
      expect(balls.every((b) => [...b.p, ...b.v, ...b.q].every(Number.isFinite))).toBe(true);
    }
    expect(top).toBeGreaterThan(0.45);
    const high = balls.filter((b) => b.p[1] > -0.2).length;
    expect(high).toBeGreaterThan(8);
  });

  it('바람을 끄면 5초 안에 멈춘다', () => {
    const balls = createSettledBalls(5);
    kick(balls, 9);
    for (let i = 0; i < 90; i += 1) stepDrum(balls, 1 / 60, 'boost', i / 60);
    let i = 0;
    while (i < 300 && !isSettled(balls)) {
      stepDrum(balls, 1 / 60, 'settle', 0);
      i += 1;
    }
    expect(i).toBeLessThan(300);
  });

  it('지난 시간이 0이거나 거꾸로여도 공이 그대로 있다', () => {
    const balls = createSettledBalls(5);
    const before = structuredClone(balls);
    for (const mode of ['mix', 'boost', 'settle'] as const) for (const dt of [0, -0.01, NaN]) stepDrum(balls, dt, mode, 0);
    expect(balls).toEqual(before);
  });

  it('잡은 공은 밀려나지 않는다', () => {
    const balls = createSettledBalls(5);
    const held = balls[0];
    held.p = [0, 0, 0];
    for (let i = 0; i < 30; i += 1) stepDrum(balls, 1 / 60, 'boost', i / 60, held.id);
    expect(held.p).toEqual([0, 0, 0]);
  });

  it('화면 앞의 공을 집고, 빈 곳은 집지 않는다', () => {
    const balls = createSettledBalls(5);
    const front = balls.reduce((a, b) => (b.p[2] > a.p[2] ? b : a));
    expect(pickBall(balls, [front.p[0], front.p[1], 5], [0, 0, -1])?.id).toBe(front.id);
    expect(pickBall(balls, [0, 0.9, 5], [0, 0, -1])).toBeNull();
  });

  it('던지는 속도와 자리에 한계가 있다', () => {
    expect(Math.hypot(...clampThrow([90, 0, 0]))).toBeCloseTo(MAX_THROW);
    expect(clampThrow([NaN, 0, 0])).toEqual([0, 0, 0]);
    expect(Math.hypot(...insideDrum([3, 0, 0]))).toBeCloseTo(1 - BALL_R);
  });
});
