import { ballColor } from './ballColor.ts';

export const DRUM_BALL_COUNT = 45;
export const DEFAULT_DRUM_RADIUS = 122;
export const DEFAULT_BALL_RADIUS = 11.2;
export const SETTLE_SPEED_THRESHOLD = 3.0;
const MAX_DT = 0.033;
const MAX_SPEED = 520;
const FIXED_SETTLE_DT = 1 / 60;
const SETTLE_SIM_STEPS = 300;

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

/** 에어제트 없이 중력과 위치 기반(PBD) 감쇠로 바닥에 자연스럽게 가라앉는 설정 */
export const SETTLE_DRUM_CONFIG: DrumConfig = {
  radius: DEFAULT_DRUM_RADIUS,
  ballRadius: DEFAULT_BALL_RADIUS,
  gravity: 480,
  airJetForce: 0,
  swirlForce: 0,
  damping: 0.96,
  wallRestitution: 0.15,
  ballRestitution: 0.1,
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
 * 결정적 시드로 1~45번 공을 드럼 내부 상단~중앙에 흩뿌려 놓은 뒤
 * 에어제트 0 + 중력·충돌·PBD 감쇠 스텝을 충분히 돌려
 * 바닥에 차곡차곡 자연스럽게 쌓인 정적 좌표를 만든다.
 */
export function createSettledBalls(
  radius: number = DEFAULT_DRUM_RADIUS,
  ballRadius: number = DEFAULT_BALL_RADIUS,
  seed: number = 20261220,
): DrumBall[] {
  const rng = createRng(seed);
  const cols = 7;
  const spacing = ballRadius * 2.15;
  const startY = -radius * 0.18;

  // 번호 순서를 자연스럽게 섞어 같은 색 공끼리만 띠처럼 뭉치지 않게 한다.
  const ids = Array.from({ length: DRUM_BALL_COUNT }, (_, i) => i + 1);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  const balls: DrumBall[] = [];
  for (let idx = 0; idx < ids.length; idx += 1) {
    const id = ids[idx];
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const rowOffset = row % 2 === 1 ? spacing * 0.42 : 0;
    let x = (col - (cols - 1) / 2) * spacing + rowOffset + (rng() - 0.5) * 4;
    let y = startY + row * (ballRadius * 1.92) + (rng() - 0.5) * 4;

    const maxDist = Math.max(0, radius - ballRadius - 1);
    const dist = Math.hypot(x, y);
    if (dist > maxDist && dist > 0.0001) {
      x = (x / dist) * maxDist;
      y = (y / dist) * maxDist;
    }

    balls.push({
      id,
      x,
      y,
      vx: (rng() - 0.5) * 35,
      vy: 15 + rng() * 30,
      r: ballRadius,
      angle: rng() * Math.PI * 2,
      vAngle: 0,
      color: ballColor(id),
    });
  }

  const settleConfig: DrumConfig = {
    ...SETTLE_DRUM_CONFIG,
    radius,
    ballRadius,
  };

  for (let step = 0; step < SETTLE_SIM_STEPS; step += 1) {
    stepDrumPhysics(balls, FIXED_SETTLE_DT, settleConfig, step * FIXED_SETTLE_DT);
  }

  // 마지막 위치 보정 패스로 겹침과 경계 이탈을 완전히 제거
  resolveCollisions(balls, settleConfig, 12, true);
  balls.sort((a, b) => a.id - b.id);
  freezeDrumBalls(balls);
  return balls;
}

/**
 * 정적 표시용 1~45번 공 배치를 반환한다.
 * 기존 동심원 대신 바닥에 자연스럽게 쌓인 배치를 사용한다.
 */
export function createStaticDrumBalls(
  radius: number = DEFAULT_DRUM_RADIUS,
  ballRadius: number = DEFAULT_BALL_RADIUS,
): DrumBall[] {
  return createSettledBalls(radius, ballRadius, 20261220);
}

/** 초기 속도를 부여한 물리 시뮬레이션용 45개 공을 만든다. */
export function createDrumBalls(
  config: DrumConfig = IDLE_DRUM_CONFIG,
  seed: number = 20261220,
): DrumBall[] {
  const rng = createRng(seed);
  const balls = createSettledBalls(config.radius, config.ballRadius, seed);
  for (const ball of balls) {
    const speed = 70 + rng() * 140;
    const dir = rng() * Math.PI * 2;
    ball.vx = Math.cos(dir) * speed;
    ball.vy = Math.sin(dir) * speed - 40;
    ball.vAngle = (rng() - 0.5) * 4;
  }
  return balls;
}

/** 모든 공의 속도가 임계값 이하로 가라앉았는지 검사한다. */
export function isDrumSettled(
  balls: readonly DrumBall[],
  threshold: number = SETTLE_SPEED_THRESHOLD,
): boolean {
  const thSq = threshold * threshold;
  for (const ball of balls) {
    const speedSq = ball.vx * ball.vx + ball.vy * ball.vy;
    if (!Number.isFinite(speedSq) || speedSq > thSq) {
      return false;
    }
  }
  return true;
}

/** 미세한 잔여 속도를 0으로 고정한다. */
export function freezeDrumBalls(balls: DrumBall[]): void {
  for (const ball of balls) {
    ball.vx = 0;
    ball.vy = 0;
    ball.vAngle = 0;
  }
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

function resolveCollisions(
  balls: DrumBall[],
  config: DrumConfig,
  iterations: number,
  positionOnly: boolean = false,
): void {
  const { radius, wallRestitution, ballRestitution } = config;
  const len = balls.length;

  for (let iter = 0; iter < iterations; iter += 1) {
    const applyImpulse = !positionOnly && iter === 0;

    // 공-공 탄성 충돌 + 위치 보정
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

        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        if (!applyImpulse) continue;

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

    // 원형 유리 드럼 벽면 충돌
    for (const ball of balls) {
      const maxDist = radius - ball.r;
      const dist = Math.hypot(ball.x, ball.y);
      if (dist > maxDist && dist > 0.0001) {
        const nx = ball.x / dist;
        const ny = ball.y / dist;
        ball.x = nx * maxDist;
        ball.y = ny * maxDist;

        if (applyImpulse) {
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn > 0) {
            ball.vx -= (1 + wallRestitution) * vn * nx;
            ball.vy -= (1 + wallRestitution) * vn * ny;
            const vt = -ball.vx * ny + ball.vy * nx;
            ball.vAngle = (vt / Math.max(ball.r, 1)) * 0.65;
          }
        }
      }
      clampSpeed(ball);
    }
  }
}

/**
 * 1프레임 물리 스텝을 진행한다 (배열 내부 값 갱신).
 * - airJetForce/swirlForce > 0: 중력 + 하단 에어제트 상승 힘 + 회전 소용돌이
 * - airJetForce/swirlForce === 0: 위치 기반 동역학(PBD)으로 바닥에 자연스럽게 안착하고 속도가 0으로 수렴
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
  } = config;
  const isSettling = airJetForce === 0 && swirlForce === 0;
  const prevX = isSettling ? balls.map((b) => b.x) : null;
  const prevY = isSettling ? balls.map((b) => b.y) : null;

  // 1) 힘 적분
  for (const ball of balls) {
    if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
      ball.x = 0;
      ball.y = 0;
      ball.vx = 0;
      ball.vy = isSettling ? 0 : -80;
    }

    // 중력
    ball.vy += gravity * dt;

    // 하단 에어제트: 공이 아래쪽에 모이면 좌우로 흔들리는 바람으로 위로 솟구치게 한다.
    const distNorm = Math.hypot(ball.x, ball.y) / radius;
    if (airJetForce > 0 && ball.y > radius * 0.08 && Math.abs(ball.x) < radius * 0.62) {
      const centerFactor = 1 - Math.abs(ball.x) / (radius * 0.62);
      const depthFactor = Math.min(1, (ball.y - radius * 0.08) / (radius * 0.65));
      const gust = 0.72 + 0.28 * Math.sin(timeSec * 7.5 + ball.id * 0.7);
      ball.vy -= airJetForce * centerFactor * (0.45 + 0.55 * depthFactor) * gust * dt;
      ball.vx += Math.sin(timeSec * 5.2 + ball.id * 1.1) * airJetForce * 0.16 * centerFactor * dt;
    }

    // 원주 방향 소용돌이 힘 (공이 바닥이나 중앙에 뭉치지 않고 고르게 회전)
    if (swirlForce > 0 && distNorm > 0.12) {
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
    ball.vAngle *= isSettling ? 0.9 : 0.99;
  }

  // 2) 충돌 및 위치 보정
  if (isSettling && prevX && prevY) {
    // PBD 안착: 실제 이동량으로 속도를 갱신하므로 바닥에 막힌 공은 자연스럽게 0으로 수렴한다.
    resolveCollisions(balls, config, 5, true);
    const invDt = 1 / dt;
    for (let i = 0; i < balls.length; i += 1) {
      const b = balls[i];
      b.vx = (b.x - prevX[i]) * invDt * 0.94;
      b.vy = (b.y - prevY[i]) * invDt * 0.94;
      clampSpeed(b);
    }
  } else {
    resolveCollisions(balls, config, 1, false);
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
