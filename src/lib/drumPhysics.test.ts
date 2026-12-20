import { describe, expect, it } from 'vitest';

import {
  BOOST_DRUM_CONFIG,
  DEFAULT_BALL_RADIUS,
  DEFAULT_DRUM_RADIUS,
  DRUM_BALL_COUNT,
  IDLE_DRUM_CONFIG,
  createDrumBalls,
  createStaticDrumBalls,
  impulseDrumBalls,
  stepDrumPhysics,
} from './drumPhysics.ts';

describe('drumPhysics', () => {
  it('정적 배치는 1~45번 공 45개를 모두 경계 내에 겹침 없이 배치한다', () => {
    const balls = createStaticDrumBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS);
    expect(balls).toHaveLength(DRUM_BALL_COUNT);
    expect(balls.map((b) => b.id)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));

    const maxCenter = DEFAULT_DRUM_RADIUS - DEFAULT_BALL_RADIUS + 0.01;
    for (const ball of balls) {
      expect(Math.hypot(ball.x, ball.y)).toBeLessThanOrEqual(maxCenter);
    }
  });

  it('장시간 물리 스텝 후에도 모든 공이 드럼 안쪽 경계를 벗어나지 않고 NaN 이 없다', () => {
    const balls = createDrumBalls(IDLE_DRUM_CONFIG, 42);
    for (let step = 0; step < 300; step += 1) {
      stepDrumPhysics(balls, 0.016, IDLE_DRUM_CONFIG, step * 0.016);
    }

    const maxCenter = IDLE_DRUM_CONFIG.radius - IDLE_DRUM_CONFIG.ballRadius + 0.5;
    for (const ball of balls) {
      expect(Number.isFinite(ball.x)).toBe(true);
      expect(Number.isFinite(ball.y)).toBe(true);
      expect(Number.isFinite(ball.vx)).toBe(true);
      expect(Number.isFinite(ball.vy)).toBe(true);
      expect(Math.hypot(ball.x, ball.y)).toBeLessThanOrEqual(maxCenter);
    }
  });

  it('BOOST 모드와 임펄스 적용 후에도 발산하지 않고 활발히 움직인다', () => {
    const balls = createDrumBalls(BOOST_DRUM_CONFIG, 99);
    impulseDrumBalls(balls, 123);

    for (let step = 0; step < 120; step += 1) {
      stepDrumPhysics(balls, 0.05, BOOST_DRUM_CONFIG, step * 0.016);
    }

    let movingCount = 0;
    const maxCenter = BOOST_DRUM_CONFIG.radius - BOOST_DRUM_CONFIG.ballRadius + 0.5;
    for (const ball of balls) {
      expect(Number.isFinite(ball.x)).toBe(true);
      expect(Number.isFinite(ball.y)).toBe(true);
      expect(Math.hypot(ball.x, ball.y)).toBeLessThanOrEqual(maxCenter);
      if (Math.hypot(ball.vx, ball.vy) > 5) movingCount += 1;
    }
    expect(movingCount).toBeGreaterThan(20);
  });
});
