/**
 * 유리 구슬 통 안의 공 45개. 통의 안쪽 반지름을 1로 두고, y 가 위, z 가 보는 사람 쪽이다.
 * 결과(번호)는 여기서 정하지 않는다. 도메인이 이미 정한 것을 보여 주는 장면일 뿐이다.
 */
export type Vec3 = [number, number, number];
/** x, y, z, w */
export type Quat = [number, number, number, number];

export interface DrumBall {
  id: number;
  p: Vec3;
  v: Vec3;
  q: Quat;
  /** 회전 속도 (rad/s) */
  w: Vec3;
}

export type DrumMode = 'mix' | 'boost' | 'settle';

export const BALL_COUNT = 45;
export const BALL_R = 0.162;
export const MAX_THROW = 6.5;
const WALL = 1 - BALL_R;
const MAX_SPEED = 7;
const SUBSTEP = 1 / 240;
const REST_SPEED = 0.035;

const MODES = {
  mix: { gravity: 8.5, jet: 62, swirl: 2.4, drag: 0.5, wall: 0.55, ball: 0.6, spinDrag: 0.8, face: 0 },
  boost: { gravity: 9, jet: 92, swirl: 3.6, drag: 0.35, wall: 0.66, ball: 0.72, spinDrag: 0.5, face: 0 },
  settle: { gravity: 9, jet: 0, swirl: 0, drag: 1.4, wall: 0, ball: 0, spinDrag: 1.5, face: 3.2 },
} as const;

/** 공에는 여섯 방향으로 번호가 찍혀 있다. 셰이더(scene.ts)의 printed() 와 같은 순서와 위쪽이어야 한다. */
const PRINTS: { n: Vec3; up: Vec3 }[] = [
  { n: [1, 0, 0], up: [0, 1, 0] },
  { n: [-1, 0, 0], up: [0, 1, 0] },
  { n: [0, 1, 0], up: [0, 0, 1] },
  { n: [0, -1, 0], up: [0, 0, 1] },
  { n: [0, 0, 1], up: [0, 1, 0] },
  { n: [0, 0, -1], up: [0, 1, 0] },
];

/** 테스트할 수 있는 결정적 난수 (mulberry32) */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function rotate(q: Quat, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const t = cross(u, v);
  t[0] *= 2;
  t[1] *= 2;
  t[2] *= 2;
  const c = cross(u, t);
  return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]];
}

/** q 를 월드 축 기준 회전 벡터 (축 × 각도) 만큼 더 돌린다 */
export function turn(q: Quat, x: number, y: number, z: number): void {
  const a = Math.hypot(x, y, z);
  if (a < 1e-9) return;
  const s = Math.sin(a / 2) / a;
  const [bx, by, bz, bw] = [x * s, y * s, z * s, Math.cos(a / 2)];
  const [qx, qy, qz, qw] = q;
  q[0] = bw * qx + bx * qw + by * qz - bz * qy;
  q[1] = bw * qy - bx * qz + by * qw + bz * qx;
  q[2] = bw * qz + bx * qy - by * qx + bz * qw;
  q[3] = bw * qw - bx * qx - by * qy - bz * qz;
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  for (let i = 0; i < 4; i += 1) q[i] /= l;
}

/** 가장 가까운 번호 면이 보는 사람 쪽으로 바로 서려면 얼마나 돌아야 하는지 (축 × 각도) */
export function facingTurn(q: Quat, view: Vec3 = [0, 0.1, 0.995]): Vec3 {
  let best = PRINTS[0];
  let bestDot = -2;
  for (const print of PRINTS) {
    const d = dot(rotate(q, print.n), view);
    if (d > bestDot) {
      bestDot = d;
      best = print;
    }
  }
  const n = rotate(q, best.n);
  const up = rotate(q, best.up);
  const lean = cross(n, view);
  const s = Math.hypot(lean[0], lean[1], lean[2]);
  const a = Math.atan2(s, bestDot);
  // 번호가 거꾸로 서지 않게 보는 방향을 축으로 한 번 더 돌린다
  const right = cross([0, 1, 0], view);
  const twist = Math.atan2(dot(up, right), up[1]);
  const k = s > 1e-6 ? a / s : 0;
  return [lean[0] * k + view[0] * twist, lean[1] * k + view[1] * twist, lean[2] * k + view[2] * twist];
}

function randomQuat(rng: () => number): Quat {
  const [a, b, c] = [rng(), rng() * Math.PI * 2, rng() * Math.PI * 2];
  return [Math.sqrt(1 - a) * Math.sin(b), Math.sqrt(1 - a) * Math.cos(b), Math.sqrt(a) * Math.sin(c), Math.sqrt(a) * Math.cos(c)];
}

/** 통 안에 흩어 놓은 공 */
export function createBalls(seed: number): DrumBall[] {
  const rng = createRng(seed);
  const order = Array.from({ length: BALL_COUNT }, (_, i) => i + 1);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((id, i) => {
    // 해바라기 씨 배열로 고르게 놓고 떨어뜨린다
    const h = 1 - (2 * (i + 0.5)) / BALL_COUNT;
    const a = i * 2.39996;
    const rad = Math.cbrt(0.12 + 0.88 * rng()) * WALL * 0.97;
    const s = Math.sqrt(1 - h * h);
    return { id, p: [Math.cos(a) * s * rad, h * rad, Math.sin(a) * s * rad], v: [0, 0, 0], q: randomQuat(rng), w: [0, 0, 0] };
  });
}

/** 바닥에 다 쌓여 멈춘 공. 같은 seed 면 늘 같은 모습이다. */
export function createSettledBalls(seed: number): DrumBall[] {
  const balls = createBalls(seed);
  for (let i = 0; i < 260 && !(i > 60 && isSettled(balls)); i += 1) stepDrum(balls, 1 / 60, 'settle', 0);
  faceAll(balls);
  freeze(balls);
  return balls;
}

export function faceAll(balls: DrumBall[]): void {
  for (const b of balls) for (let i = 0; i < 3; i += 1) turn(b.q, ...facingTurn(b.q));
}

export function freeze(balls: DrumBall[]): void {
  for (const b of balls) {
    b.v = [0, 0, 0];
    b.w = [0, 0, 0];
  }
}

export function isSettled(balls: readonly DrumBall[]): boolean {
  return balls.every((b) => Math.hypot(...b.v) < REST_SPEED * 3 && Math.hypot(...facingTurn(b.q)) < 0.06);
}

/** 멈춰 있던 공들을 한 번에 띄운다 */
export function kick(balls: DrumBall[], seed: number): void {
  const rng = createRng(seed);
  for (const b of balls) {
    const a = rng() * Math.PI * 2;
    b.v = [b.v[0] + Math.cos(a) * 1.2, b.v[1] + 2.2 + rng() * 2.4, b.v[2] + Math.sin(a) * 1.2];
    b.w = [(rng() - 0.5) * 14, (rng() - 0.5) * 14, (rng() - 0.5) * 14];
  }
}

export function clampThrow(v: Vec3): Vec3 {
  const s = Math.hypot(...v);
  if (!Number.isFinite(s)) return [0, 0, 0];
  return s > MAX_THROW ? [(v[0] / s) * MAX_THROW, (v[1] / s) * MAX_THROW, (v[2] / s) * MAX_THROW] : v;
}

/** 통 밖으로 나가지 않게 안쪽으로 당긴 자리 */
export function insideDrum(p: Vec3): Vec3 {
  const d = Math.hypot(...p);
  return d > WALL ? [(p[0] / d) * WALL, (p[1] / d) * WALL, (p[2] / d) * WALL] : p;
}

/** 화면에서 쏜 광선에 가장 먼저 닿는 공. slack 만큼은 빗나가도 집어 준다. */
export function pickBall(balls: readonly DrumBall[], from: Vec3, dir: Vec3, slack = 0.05): DrumBall | null {
  let hit: DrumBall | null = null;
  let near = Infinity;
  for (const b of balls) {
    const c: Vec3 = [b.p[0] - from[0], b.p[1] - from[1], b.p[2] - from[2]];
    const along = dot(c, dir);
    const miss = Math.sqrt(Math.max(0, dot(c, c) - along * along));
    if (miss > BALL_R + slack) continue;
    const at = along - Math.sqrt(Math.max(0, BALL_R * BALL_R - miss * miss)) + Math.max(0, miss - BALL_R) * 4;
    if (at < near) {
      near = at;
      hit = b;
    }
  }
  return hit;
}

/** 부딪힌 자리에서의 마찰. 미끄러지는 만큼 속도를 줄이고 그만큼 공을 굴린다. n 은 a 에서 바깥(상대) 쪽. */
function rub(a: DrumBall, n: Vec3, slipX: number, slipY: number, slipZ: number, grip: number): void {
  const [jx, jy, jz] = [-slipX * grip, -slipY * grip, -slipZ * grip];
  a.v[0] += jx;
  a.v[1] += jy;
  a.v[2] += jz;
  // 속이 찬 공: I = 2/5 m r²
  const k = 2.5 / BALL_R;
  a.w[0] += (n[1] * jz - n[2] * jy) * k;
  a.w[1] += (n[2] * jx - n[0] * jz) * k;
  a.w[2] += (n[0] * jy - n[1] * jx) * k;
}

/** 장면을 dt 초만큼 진행한다. held 는 손에 잡혀 있어 스스로 움직이지 않는 공의 번호. */
export function stepDrum(balls: DrumBall[], dt: number, mode: DrumMode, time: number, held: number | null = null): number {
  const m = MODES[mode];
  const total = Math.min(Math.max(dt, 0), 0.034);
  // 화면의 첫 장면은 지난 시간이 0일 수 있다. 0으로 나누면 공이 모두 사라진다.
  if (!(total > 0)) return 0;
  const steps = Math.max(1, Math.round(total / SUBSTEP));
  const h = total / steps;
  let bump = 0;
  const calm = mode === 'settle';
  const before = new Float64Array(balls.length * 3);

  for (let step = 0; step < steps; step += 1) {
    const t = time + step * h;
    balls.forEach((b, i) => before.set(b.p, i * 3));
    for (const b of balls) {
      if (b.id === held) continue;
      const [x, y, z] = b.p;
      const v = b.v;
      v[1] -= m.gravity * h;
      if (m.jet > 0) {
        // 바닥 가운데에서 위로 부는 바람. 줄기가 천천히 흔들려서 한곳만 솟지 않는다.
        const cx = Math.sin(t * 1.7) * 0.2;
        const cz = Math.cos(t * 1.3) * 0.2;
        const off = Math.hypot(x - cx, z - cz);
        const push = m.jet * Math.max(0, 1 - off / 0.62) * Math.max(0, 1 - (y + 1) / 1.9);
        v[1] += push * h;
        // 위에서는 벽 쪽으로 퍼지고, 전체가 조금씩 돈다
        const spread = Math.max(0, y) * 5;
        v[0] += (x * spread - z * m.swirl + Math.sin(t * 5.1 + b.id * 2.4) * 2.4) * h;
        v[2] += (z * spread + x * m.swirl + Math.cos(t * 4.3 + b.id * 1.7) * 2.4) * h;
      }
      const drag = Math.exp(-m.drag * h);
      v[0] *= drag;
      v[1] *= drag;
      v[2] *= drag;
      const s = Math.hypot(v[0], v[1], v[2]);
      if (s > MAX_SPEED) for (let i = 0; i < 3; i += 1) v[i] *= MAX_SPEED / s;
      for (let i = 0; i < 3; i += 1) b.p[i] += v[i] * h;
      const spin = Math.exp(-m.spinDrag * h);
      for (let i = 0; i < 3; i += 1) b.w[i] *= spin;
      turn(b.q, b.w[0] * h, b.w[1] * h, b.w[2] * h);
      if (m.face > 0) {
        // 느려진 공은 번호를 보는 쪽으로 천천히 돌린다
        const ease = Math.max(0, 1 - s / 0.5) * m.face * h;
        if (ease > 0) {
          const f = facingTurn(b.q);
          turn(b.q, f[0] * ease, f[1] * ease, f[2] * ease);
        }
      }
    }

    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < balls.length; i += 1) {
        const a = balls[i];
        for (let j = i + 1; j < balls.length; j += 1) {
          const b = balls[j];
          const dx = b.p[0] - a.p[0];
          if (dx > 2 * BALL_R || dx < -2 * BALL_R) continue;
          const dy = b.p[1] - a.p[1];
          const dz = b.p[2] - a.p[2];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= 4 * BALL_R * BALL_R || d2 < 1e-12) continue;
          const d = Math.sqrt(d2);
          const n: Vec3 = [dx / d, dy / d, dz / d];
          const ka = a.id === held ? 0 : b.id === held ? 1 : 0.5;
          const kb = 1 - ka;
          const gap = (2 * BALL_R - d) * 0.8;
          for (let c = 0; c < 3; c += 1) {
            a.p[c] -= n[c] * gap * ka;
            b.p[c] += n[c] * gap * kb;
          }
          if (pass || calm) continue;
          const vn = (b.v[0] - a.v[0]) * n[0] + (b.v[1] - a.v[1]) * n[1] + (b.v[2] - a.v[2]) * n[2];
          if (vn >= 0) continue;
          const j0 = -(1 + (vn < -0.35 ? m.ball : 0)) * vn;
          for (let c = 0; c < 3; c += 1) {
            a.v[c] -= n[c] * j0 * ka;
            b.v[c] += n[c] * j0 * kb;
          }
          const sum: Vec3 = [a.w[0] + b.w[0], a.w[1] + b.w[1], a.w[2] + b.w[2]];
          const roll = cross(sum, n);
          const slip: Vec3 = [a.v[0] - b.v[0] + roll[0] * BALL_R, a.v[1] - b.v[1] + roll[1] * BALL_R, a.v[2] - b.v[2] + roll[2] * BALL_R];
          const sn = dot(slip, n);
          rub(a, n, slip[0] - sn * n[0], slip[1] - sn * n[1], slip[2] - sn * n[2], 0.06 * ka * 2);
          rub(b, [-n[0], -n[1], -n[2]], sn * n[0] - slip[0], sn * n[1] - slip[1], sn * n[2] - slip[2], 0.06 * kb * 2);
        }
      }
      for (const b of balls) {
        const d = Math.hypot(b.p[0], b.p[1], b.p[2]);
        if (d <= WALL) continue;
        const n: Vec3 = [b.p[0] / d, b.p[1] / d, b.p[2] / d];
        for (let c = 0; c < 3; c += 1) b.p[c] = n[c] * WALL;
        if (b.id === held || pass) continue;
        const vn = dot(b.v, n);
        bump = Math.max(bump, vn);
        if (calm) continue;
        if (vn > 0) {
          const j0 = (1 + (vn > 0.35 ? m.wall : 0)) * vn;
          for (let c = 0; c < 3; c += 1) b.v[c] -= n[c] * j0;
        }
        const roll = cross(b.w, n);
        const slip: Vec3 = [b.v[0] + roll[0] * BALL_R, b.v[1] + roll[1] * BALL_R, b.v[2] + roll[2] * BALL_R];
        const sn = dot(slip, n);
        rub(b, n, slip[0] - sn * n[0], slip[1] - sn * n[1], slip[2] - sn * n[2], 0.08);
      }
    }
    // 가라앉을 때는 실제로 움직인 거리로 속도를 다시 구한다. 그래야 쌓인 공이 떨지 않고 멈춘다.
    if (calm) {
      balls.forEach((b, i) => {
        if (b.id === held) return;
        for (let c = 0; c < 3; c += 1) b.v[c] = (b.p[c] - before[i * 3 + c]) / h;
        b.w[0] += (b.v[2] / BALL_R - b.w[0]) * 0.04;
        b.w[2] += (-b.v[0] / BALL_R - b.w[2]) * 0.04;
      });
    }
  }
  return bump;
}
