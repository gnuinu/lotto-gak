import { describe, expect, it } from 'vitest';

import {
  BOOST_DRUM_CONFIG,
  DEFAULT_BALL_RADIUS,
  DEFAULT_DRUM_RADIUS,
  DRUM_BALL_COUNT,
  IDLE_DRUM_CONFIG,
  MAX_THROW_SPEED,
  SETTLE_DRUM_CONFIG,
  averageAngularMomentum,
  clampThrowVelocity,
  createDrumBalls,
  createSettledBalls,
  createStaticDrumBalls,
  findClosestDrumBall,
  impulseDrumBalls,
  isDrumSettled,
  smoothThrowVelocity,
  stepDrumPhysics,
} from './drumPhysics.ts';

describe('drumPhysics', () => {
  it('createSettledBalls 는 1~45번 공 45개를 겹침 없이 드럼 바닥에 자연스럽게 쌓는다', () => {
    const balls = createSettledBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS, 20261220);
    expect(balls).toHaveLength(DRUM_BALL_COUNT);
    expect(balls.map((b) => b.id)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));

    const maxCenter = DEFAULT_DRUM_RADIUS - DEFAULT_BALL_RADIUS + 0.25;
    let sumY = 0;
    for (const ball of balls) {
      expect(Number.isFinite(ball.x)).toBe(true);
      expect(Number.isFinite(ball.y)).toBe(true);
      expect(Math.hypot(ball.x, ball.y)).toBeLessThanOrEqual(maxCenter);
      expect(ball.vx).toBe(0);
      expect(ball.vy).toBe(0);
      sumY += ball.y;
    }

    // 동심원(평균 y ≈ 0)이 아닌 아래쪽 바닥 더미로 가라앉아야 한다.
    const avgY = sumY / balls.length;
    expect(avgY).toBeGreaterThan(DEFAULT_DRUM_RADIUS * 0.15);

    // 공끼리 심하게 겹치지 않아야 한다.
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = i + 1; j < balls.length; j += 1) {
        const dist = Math.hypot(balls[j].x - balls[i].x, balls[j].y - balls[i].y);
        expect(dist).toBeGreaterThanOrEqual(balls[i].r + balls[j].r - 0.8);
      }
    }

    // createStaticDrumBalls 도 동일한 자연 쌓임 배치를 반환한다.
    const staticBalls = createStaticDrumBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS);
    expect(staticBalls.map((b) => [b.x, b.y])).toEqual(balls.map((b) => [b.x, b.y]));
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

  it('BOOST 모드와 임펄스 적용 시 평균 각운동량이 시계방향(x*vy - y*vx > 0)을 유지한다', () => {
    const balls = createDrumBalls(BOOST_DRUM_CONFIG, 99);
    impulseDrumBalls(balls, 123);

    let angularSum = 0;
    let samples = 0;
    for (let step = 0; step < 120; step += 1) {
      stepDrumPhysics(balls, 0.016, BOOST_DRUM_CONFIG, step * 0.016);
      if (step >= 20) {
        angularSum += averageAngularMomentum(balls);
        samples += 1;
      }
    }

    const avgMomentum = angularSum / samples;
    expect(avgMomentum).toBeGreaterThan(0);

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

  it('추첨 완료 후 SETTLE 모드를 적용하면 속도가 수렴해 isDrumSettled 가 true 가 된다', () => {
    const balls = createDrumBalls(BOOST_DRUM_CONFIG, 7);
    impulseDrumBalls(balls, 7);
    for (let step = 0; step < 60; step += 1) {
      stepDrumPhysics(balls, 0.016, BOOST_DRUM_CONFIG, step * 0.016);
    }
    expect(isDrumSettled(balls)).toBe(false);

    for (let step = 0; step < 320; step += 1) {
      stepDrumPhysics(balls, 1 / 60, SETTLE_DRUM_CONFIG, step / 60);
    }
    expect(isDrumSettled(balls, 6)).toBe(true);
  });

  it('드래그/던지기 속도 클램프·EMA 보정·최근접 공 탐색이 안전하게 동작한다', () => {
    const clamped = clampThrowVelocity(1200, -1600, MAX_THROW_SPEED);
    expect(Math.hypot(clamped.vx, clamped.vy)).toBeCloseTo(MAX_THROW_SPEED, 3);
    expect(clampThrowVelocity(Number.NaN, 100)).toEqual({ vx: 0, vy: 100 });

    const smoothed = smoothThrowVelocity(0, 0, 200, -100, 0.5);
    expect(smoothed).toEqual({ vx: 100, vy: -50 });

    const balls = createSettledBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS, 20261220);
    const target = balls[10];
    expect(findClosestDrumBall(balls, target.x + 1, target.y - 1)?.id).toBe(target.id);
    expect(findClosestDrumBall(balls, 0, -DEFAULT_DRUM_RADIUS + 2, 0)).toBeNull();
  });
});
