import { ballColor } from './ballColor.ts';

export const DRUM_BALL_COUNT = 45;
export const DEFAULT_DRUM_RADIUS = 122;
export const DEFAULT_BALL_RADIUS = 11.2;
const MAX_DT = 0.033;
const MAX_SPEED = 520;

export interface DrumBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  vAngle: number;
  color: string;
}

export interface DrumConfig {
  radius: number;
  ballRadius: number;
  gravity: number;
  airJetForce: number;
  swirlForce: number;
  damping: number;
  wallRestitution: number;
  ballRestitution: number;
}

export const IDLE_DRUM_CONFIG: DrumConfig = {
  radius: DEFAULT_DRUM_RADIUS,
  ballRadius: DEFAULT_BALL_RADIUS,
  gravity: 135,
  airJetForce: 295,
  swirlForce: 140,
  damping: 0.992,
  wallRestitution: 0.78,
  ballRestitution: 0.82,
};

export const BOOST_DRUM_CONFIG: DrumConfig = {
  radius: DEFAULT_DRUM_RADIUS,
  ballRadius: DEFAULT_BALL_RADIUS,
  gravity: 110,
  airJetForce: 690,
  swirlForce: 340,
  damping: 0.994,
  wallRestitution: 0.86,
  ballRestitution: 0.88,
};

/** 테스트 가능한 결정적 PRNG (mulberry32) */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 1~45번 공 45개를 겹침 없는 동심원 배치로 생성한다.
 * data-motion="off" 정적 표시 및 초기 배치에 모두 사용한다.
 */
export function createStaticDrumBalls(
  radius: number = DEFAULT_DRUM_RADIUS,
  ballRadius: number = DEFAULT_BALL_RADIUS,
): DrumBall[] {
  // 1 + 8 + 15 + 21 = 45개 — 드럼 안에 고르게 퍼져 모든 번호가 선명하게 보인다.
  const rings: { count: number; ringRadius: number; phase: number }[] = [
    { count: 1, ringRadius: 0, phase: 0 },
    { count: 8, ringRadius: radius * 0.25, phase: -Math.PI / 2 },
    { count: 15, ringRadius: radius * 0.54, phase: -Math.PI / 2 + 0.14 },
    { count: 21, ringRadius: radius * 0.83, phase: -Math.PI / 2 + 0.08 },
  ];

  const balls: DrumBall[] = [];
  let id = 1;
  for (const ring of rings) {
    for (let i = 0; i < ring.count && id <= DRUM_BALL_COUNT; i += 1) {
      const theta = ring.phase + (Math.PI * 2 * i) / ring.count;
      balls.push({
        id,
        x: ring.ringRadius * Math.cos(theta),
        y: ring.ringRadius * Math.sin(theta),
        vx: 0,
        vy: 0,
        r: ballRadius,
        angle: 0,
        vAngle: 0,
        color: ballColor(id),
      });
      id += 1;
    }
  }
  return balls;
}

/** 초기 속도를 부여한 물리 시뮬레이션용 45개 공을 만든다. */
export function createDrumBalls(
  config: DrumConfig = IDLE_DRUM_CONFIG,
  seed: number = 20261220,
): DrumBall[] {
  const rng = createRng(seed);
  const balls = createStaticDrumBalls(config.radius, config.ballRadius);
  for (const ball of balls) {
    const speed = 70 + rng() * 140;
    const dir = rng() * Math.PI * 2;
    ball.vx = Math.cos(dir) * speed;
    ball.vy = Math.sin(dir) * speed - 40;
    ball.vAngle = (rng() - 0.5) * 4;
  }
  return balls;
}

function clampSpeed(ball: DrumBall): void {
  const speedSq = ball.vx * ball.vx + ball.vy * ball.vy;
  if (!Number.isFinite(speedSq) || speedSq === 0) {
    ball.vx = Number.isFinite(ball.vx) ? ball.vx : 0;
    ball.vy = Number.isFinite(ball.vy) ? ball.vy : 0;
    return;
  }
  if (speedSq > MAX_SPEED * MAX_SPEED) {
    const scale = MAX_SPEED / Math.sqrt(speedSq);
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

/**
 * 1프레임 물리 스텝을 진행한다 (배열 내부 값 갱신).
 * - 약한 중력 + 하단 에어제트 상승 힘 + 회전 소용돌이
 * - 원형 유리 드럼 벽면 탄성 충돌 + 공-공 탄성 충돌 및 위치 보정
 */
export function stepDrumPhysics(
  balls: DrumBall[],
  rawDt: number,
  config: DrumConfig = IDLE_DRUM_CONFIG,
  timeSec: number = 0,
): void {
  const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0, 0), MAX_DT);
  if (dt <= 0) return;

  const {
    radius,
    gravity,
    airJetForce,
    swirlForce,
    damping,
    wallRestitution,
    ballRestitution,
  } = config;

  // 1) 힘 적분
  for (const ball of balls) {
    if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
      ball.x = 0;
      ball.y = 0;
      ball.vx = 0;
      ball.vy = -80;
    }

    // 약한 중력
    ball.vy += gravity * dt;

    // 하단 에어제트: 공이 아래쪽에 모이면 좌우로 흔들리는 바람으로 위로 솟구치게 한다.
    const distNorm = Math.hypot(ball.x, ball.y) / radius;
    if (ball.y > radius * 0.08 && Math.abs(ball.x) < radius * 0.62) {
      const centerFactor = 1 - Math.abs(ball.x) / (radius * 0.62);
      const depthFactor = Math.min(1, (ball.y - radius * 0.08) / (radius * 0.65));
      const gust = 0.72 + 0.28 * Math.sin(timeSec * 7.5 + ball.id * 0.7);
      ball.vy -= airJetForce * centerFactor * (0.45 + 0.55 * depthFactor) * gust * dt;
      ball.vx += Math.sin(timeSec * 5.2 + ball.id * 1.1) * airJetForce * 0.16 * centerFactor * dt;
    }

    // 원주 방향 소용돌이 힘 (공이 바닥이나 중앙에 뭉치지 않고 고르게 회전)
    if (distNorm > 0.12) {
      const invLen = 1 / Math.hypot(ball.x, ball.y);
      const tx = -ball.y * invLen;
      const ty = ball.x * invLen;
      const swirlScale = Math.min(1, distNorm) * (0.75 + 0.25 * Math.cos(timeSec * 2.1));
      ball.vx += tx * swirlForce * swirlScale * dt;
      ball.vy += ty * swirlForce * swirlScale * dt;
    }

    // 감쇠 및 속도 상한
    ball.vx *= damping;
    ball.vy *= damping;
    clampSpeed(ball);

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.angle += ball.vAngle * dt;
    ball.vAngle *= 0.99;
  }

  // 2) 공-공 탄성 충돌 + 위치 보정
  const len = balls.length;
  for (let i = 0; i < len; i += 1) {
    const a = balls[i];
    for (let j = i + 1; j < len; j += 1) {
      const b = balls[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.r + b.r;
      const distSq = dx * dx + dy * dy;

      if (distSq >= minDist * minDist) continue;

      const dist = Math.sqrt(distSq);
      const nx = dist > 0.0001 ? dx / dist : Math.cos(i + j);
      const ny = dist > 0.0001 ? dy / dist : Math.sin(i + j);

      // 겹침 보정
      const overlap = (minDist - dist) * 0.52;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      // 상대 속도 반발
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;
      if (velAlongNormal > 0) continue;

      const impulse = (-(1 + ballRestitution) * velAlongNormal) * 0.5;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      a.vAngle += (rvx * ny - rvy * nx) * 0.015;
      b.vAngle -= (rvx * ny - rvy * nx) * 0.015;
    }
  }

  // 3) 원형 유리 드럼 벽면 충돌
  for (const ball of balls) {
    const maxDist = radius - ball.r;
    const dist = Math.hypot(ball.x, ball.y);
    if (dist > maxDist && dist > 0.0001) {
      const nx = ball.x / dist;
      const ny = ball.y / dist;
      ball.x = nx * maxDist;
      ball.y = ny * maxDist;

      const vn = ball.vx * nx + ball.vy * ny;
      if (vn > 0) {
        ball.vx -= (1 + wallRestitution) * vn * nx;
        ball.vy -= (1 + wallRestitution) * vn * ny;
        // 벽면 마찰에 의한 회전
        const vt = -ball.vx * ny + ball.vy * nx;
        ball.vAngle = vt / Math.max(ball.r, 1) * 0.65;
      }
    }
    clampSpeed(ball);
  }
}

/** 부스트(추첨 중) 순간 모든 공에 에너지를 불어넣는다. */
export function impulseDrumBalls(balls: DrumBall[], seed: number = Date.now()): void {
  const rng = createRng(seed);
  for (const ball of balls) {
    const angle = rng() * Math.PI * 2;
    const mag = 160 + rng() * 240;
    ball.vx += Math.cos(angle) * mag;
    ball.vy -= 140 + rng() * 210;
    ball.vAngle += (rng() - 0.5) * 8;
    clampSpeed(ball);
  }
}
