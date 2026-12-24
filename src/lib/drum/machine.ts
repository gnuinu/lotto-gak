/**
 * 추첨기 하나를 움직인다: 물리(physics.ts)를 진행하고, 시간표(drawShow.ts)대로 공을 내보내고,
 * 손으로 집어 던지게 하고, 장면(scene.ts)을 그린다. 다 멈추면 그리기도 멈춘다.
 */
import type { DrawShow, ShowEvent } from '../drawShow.ts';
import { playBallBump, playBallLand, playDrawTick } from '../sfx.ts';
import {
  BALL_R,
  clampThrow,
  createSettledBalls,
  facingTurn,
  freeze,
  insideDrum,
  isSettled,
  kick,
  pickBall,
  stepDrum,
  turn,
  type DrumBall,
  type Vec3,
} from './physics.ts';
import { CHUTE, TRAY_R, createDrumScene, eyeOf, slotPosition, viewAspect, type DrumScene, type SceneBall, type SceneView } from './scene.ts';

const REST_SEED = 20261220;
const MAX_SETTLE_SEC = 5;
/** 받침 뒤에서 공이 구르는 길 */
const LANE: Vec3 = [0, -1.545, 1];
const WALL = 1 - BALL_R;

interface TrayBall {
  ball: DrumBall;
  event: ShowEvent;
  from: Vec3;
  landed: boolean;
  /** 받침을 비울 때 사라지기 시작한 시각 */
  leaving: number | null;
}

interface Grab {
  id: number;
  pointer: number;
  target: Vec3;
  speed: Vec3;
}

export interface DrumMachine {
  setDark(dark: boolean): void;
  setMotion(on: boolean): void;
  /** 켜자마자 잠깐 섞었다가 가라앉힌다 */
  intro(ms: number): void;
  play(show: DrawShow): void;
  /** 추첨을 끝내고 이 번호들을 받침에 올려 둔다 */
  rest(numbers: readonly number[]): void;
  dispose(): void;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

/** p(0~1)일 때 공의 자리: 통 바닥으로 빠지고, 앞 구멍으로 나와, 받침 뒤를 굴러 자기 칸에 올라앉는다 */
function pathOf(from: Vec3, slot: number, p: number): Vec3 {
  if (p < 0.28) {
    const t = ramp(0, 0.28, p) ** 1.7;
    return [mix(from[0], 0, t), mix(from[1], -1.02, t), mix(from[2], 0, t)];
  }
  if (p < 0.4) {
    const t = ramp(0.28, 0.4, p);
    return [0, mix(-1.02, CHUTE[1], t), mix(0, 0.45, t)];
  }
  const to = slotPosition(slot);
  const out = ramp(0.4, 0.6, p);
  const roll = ramp(0.5, 0.9, p);
  const side = roll * roll * (3 - 2 * roll);
  const hop = ramp(0.8, 1, p);
  // 구멍 턱을 다 지난 다음에 떨어진다
  const z = mix(0.45, LANE[2], out);
  const y = mix(mix(CHUTE[1], LANE[1], ramp(CHUTE[2], LANE[2], z) ** 1.5), to[1], hop) + Math.sin(hop * Math.PI) * 0.13;
  return [mix(0, to[0], side), y, mix(z, to[2], hop * hop * (3 - 2 * hop))];
}

export function createDrumMachine(host: HTMLElement, options: { view: SceneView; interactive: boolean; onGrab?: (on: boolean) => void }): DrumMachine | null {
  const { view, interactive, onGrab } = options;
  // React 가 같은 자리에 다시 만들어도 되도록 캔버스는 매번 새로 만든다
  const canvas = document.createElement('canvas');
  canvas.className = 'drum-machine__canvas';
  const appear = () => canvas.classList.add('is-ready');
  let scene: DrumScene | null = null;
  try {
    scene = createDrumScene(canvas, view, appear);
  } catch (error) {
    console.error(error);
  }
  if (!scene) return null;
  host.append(canvas);

  let balls = createSettledBalls(REST_SEED);
  let tray: TrayBall[] = [];
  const born = new Map<number, number>();
  let dark = true;
  let motion = true;
  let show: DrawShow | null = null;
  let showStart = 0;
  let nextEvent = 0;
  let nextClear = 0;
  let mixUntil = 0;
  let mixing = false;
  let settle = 0;
  let calm = 0;
  let yaw = 0;
  let yawTo = 0;
  let grab: Grab | null = null;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let sharp = 1;
  let slow = 0;
  let visible = true;

  /* ── 크기 ── */
  const fit = () => {
    const width = host.clientWidth;
    if (!width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5) * sharp;
    const w = Math.round(Math.min(width * dpr, 1100));
    const h = Math.round(w / viewAspect(view));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      paint();
    }
  };

  /* ── 그리기 ── */
  const progress = (b: TrayBall) => (b.landed ? 1 : ramp(b.event.at, b.event.at + b.event.travel, clock - showStart));
  function paint(): void {
    if (!scene) return;
    const list: SceneBall[] = balls.map((b) => {
      const at = born.get(b.id);
      return { id: b.id, p: b.p, q: b.q, r: at === undefined ? BALL_R : BALL_R * ramp(at, at + 0.16, clock) };
    });
    for (const b of tray) {
      const grow = ramp(0.4, 0.9, progress(b));
      const fade = b.leaving === null ? 1 : 1 - ramp(b.leaving, b.leaving + 0.16, clock);
      list.push({ id: b.ball.id, p: b.ball.p, q: b.ball.q, r: mix(BALL_R, TRAY_R, grow) * fade });
    }
    scene.draw({ balls: list.filter((b) => b.r > 0.004), dark, yaw, held: grab?.id ?? null });
  }

  /* ── 받침 ── */
  const release = (event: ShowEvent) => {
    const at = balls.findIndex((b) => b.id === event.ball);
    if (at < 0) return;
    const [ball] = balls.splice(at, 1);
    tray.push({ ball, event, from: [...ball.p], landed: false, leaving: null });
  };
  /** 받침의 공을 통 위쪽으로 돌려보낸다. 게임마다 45개로 다시 뽑는다는 뜻이기도 하다 */
  const refill = (list: TrayBall[]) => {
    list.forEach(({ ball }, i) => {
      const a = (i / Math.max(1, list.length)) * Math.PI * 2;
      ball.p = [Math.cos(a) * 0.34, 0.68, Math.sin(a) * 0.34];
      ball.v = [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4];
      born.set(ball.id, clock);
      balls.push(ball);
    });
    tray = tray.filter((b) => !list.includes(b));
  };
  const eye = eyeOf(view);
  const facing = (p: Vec3): Vec3 => {
    const d: Vec3 = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]];
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l, d[2] / l];
  };
  const stepTray = (dt: number) => {
    for (const b of tray) {
      const p = progress(b);
      const before = b.ball.p;
      const next = pathOf(b.from, b.event.slot, p);
      const move: Vec3 = [next[0] - before[0], next[1] - before[1], next[2] - before[2]];
      b.ball.p = next;
      // 구르는 만큼 돈다. 칸에 가까워지면 번호를 앞으로 세운다.
      if (p < 0.86) turn(b.ball.q, move[2] / TRAY_R, 0, -move[0] / TRAY_R);
      const f = facingTurn(b.ball.q, facing(next));
      const k = (1 - Math.exp(-dt * 13)) * ramp(0.62, 0.9, p);
      turn(b.ball.q, f[0] * k, f[1] * k, f[2] * k);
      if (!b.landed && p >= 1) {
        b.landed = true;
        playBallLand(b.event.slot);
      }
    }
    const gone = tray.filter((b) => b.leaving !== null && clock - b.leaving >= 0.17);
    if (gone.length) refill(gone);
  };

  /* ── 한 장면씩 ── */
  const tick = (now: number) => {
    raf = 0;
    const real = (now - last) / 1000;
    last = now;
    const dt = Math.min(Math.max(real, 0), 0.05);
    clock += real > 0 ? real : 0;
    watchSpeed(real);

    if (show) {
      const t = clock - showStart;
      while (nextClear < show.rowClear.length && t >= show.rowClear[nextClear]) {
        for (const b of tray) if (b.leaving === null) b.leaving = clock;
        nextClear += 1;
      }
      while (nextEvent < show.events.length && t >= show.events[nextEvent].at) {
        // 다음 게임에 같은 번호가 또 나올 수 있으니 돌아오는 중인 공을 먼저 넣는다
        const event = show.events[nextEvent];
        const back = tray.filter((b) => b.leaving !== null);
        if (back.length) refill(back);
        release(event);
        nextEvent += 1;
      }
      playDrawTick(now);
    }
    mixing = show === null && clock < mixUntil && grab === null;
    if (grab) follow(dt);
    const bump = stepDrum(balls, dt, show ? 'boost' : mixing ? 'mix' : 'settle', clock, grab?.id ?? null);
    if (!show && !mixing && interactive && bump > 0.9) playBallBump((bump - 0.9) / 4, now);
    stepTray(dt);
    yaw += (yawTo - yaw) * (1 - Math.exp(-dt * 4.5));
    paint();

    const turning = Math.abs(yawTo - yaw) > 0.0015;
    const busy = show !== null || mixing || grab !== null || tray.some((b) => !b.landed || b.leaving !== null);
    if (busy) {
      settle = 0;
      calm = 0;
    } else {
      settle += dt;
      calm = isSettled(balls) ? calm + 1 : 0;
      if ((calm > 12 || settle > MAX_SETTLE_SEC) && !turning) {
        freeze(balls);
        return;
      }
    }
    if (visible) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    settle = 0;
    calm = 0;
    if (raf || !motion || !visible) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const sleep = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  /** 버거운 기기에서는 그림을 조금 덜 또렷하게 그려 움직임을 지킨다 */
  const watchSpeed = (real: number) => {
    if (real > 0.2) return;
    slow = Math.max(0, slow + (real > 0.026 ? 1 : -0.5));
    if (slow > 24 && sharp > 0.55) {
      sharp *= 0.8;
      slow = 0;
      fit();
    }
  };

  /* ── 손으로 집어 던지기 ── */
  const rayAt = (e: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    return scene && box.width ? scene.ray((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, yaw) : null;
  };
  const canGrab = () => interactive && motion && show === null;
  /** 손가락이 가리키는 곳: 공이 있던 깊이를 지키되 통 밖으로는 나가지 않는다 */
  const reach = (ray: { from: Vec3; dir: Vec3 }, z: number): Vec3 => {
    const along = -(ray.from[0] * ray.dir[0] + ray.from[1] * ray.dir[1] + ray.from[2] * ray.dir[2]);
    const miss2 = ray.from[0] ** 2 + ray.from[1] ** 2 + ray.from[2] ** 2 - along * along;
    const half = Math.sqrt(Math.max(0, WALL * WALL - miss2));
    const plane = (z - ray.from[2]) / ray.dir[2];
    const t = Math.min(along + half, Math.max(along - half, plane));
    return insideDrum([ray.from[0] + ray.dir[0] * t, ray.from[1] + ray.dir[1] * t, ray.from[2] + ray.dir[2] * t]);
  };
  const follow = (dt: number) => {
    const held = grab && balls.find((b) => b.id === grab?.id);
    if (!grab || !held || dt <= 0) return;
    const k = 1 - Math.exp(-dt * 30);
    const move: Vec3 = [0, 1, 2].map((i) => (grab!.target[i] - held.p[i]) * k) as Vec3;
    held.p = insideDrum([held.p[0] + move[0], held.p[1] + move[1], held.p[2] + move[2]]);
    held.v = [0, 0, 0];
    held.w = [0, 0, 0];
    for (let i = 0; i < 3; i += 1) grab.speed[i] = mix(grab.speed[i], move[i] / dt, 0.4);
    const f = facingTurn(held.q);
    turn(held.q, f[0] * k * 0.4, f[1] * k * 0.4, f[2] * k * 0.4);
  };
  let depth = 0;
  const onDown = (e: PointerEvent) => {
    if (!canGrab() || grab) return;
    const ray = rayAt(e);
    const hit = ray && pickBall(balls, ray.from, ray.dir, e.pointerType === 'mouse' ? 0.02 : 0.07);
    if (!ray || !hit) return;
    canvas.setPointerCapture(e.pointerId);
    depth = hit.p[2];
    mixUntil = 0;
    grab = { id: hit.id, pointer: e.pointerId, target: reach(ray, depth), speed: [0, 0, 0] };
    onGrab?.(true);
    wake();
  };
  const onMove = (e: PointerEvent) => {
    const ray = rayAt(e);
    if (grab?.pointer === e.pointerId) {
      if (ray) grab.target = reach(ray, depth);
      return;
    }
    // 마우스가 지나가는 쪽으로 살짝 돌아본다
    if (interactive && e.pointerType === 'mouse' && motion) {
      const box = canvas.getBoundingClientRect();
      yawTo = ((e.clientX - box.left) / box.width - 0.5) * -0.36;
      if (!raf) wake();
    }
  };
  const onLeave = () => {
    if (yawTo === 0) return;
    yawTo = 0;
    if (!raf) wake();
  };
  const onUp = (e: PointerEvent) => {
    if (grab?.pointer !== e.pointerId) return;
    const held = balls.find((b) => b.id === grab?.id);
    if (held) {
      held.v = clampThrow(grab.speed);
      held.w = [-held.v[2] * 2, 0, held.v[0] * -2];
    }
    grab = null;
    onGrab?.(false);
    wake();
  };
  // 공을 집었을 때만 화면 스크롤을 막는다. 빈 곳에서는 평소처럼 넘어간다.
  const onTouch = (e: TouchEvent) => {
    const ray = canGrab() && e.touches.length === 1 ? rayAt(e.touches[0]) : null;
    if (grab || (ray && pickBall(balls, ray.from, ray.dir, 0.07))) e.preventDefault();
  };

  /* ── 듣기 ── */
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('touchstart', onTouch, { passive: false });
  const onLost = (e: Event) => {
    e.preventDefault();
    sleep();
  };
  const onRestored = () => {
    try {
      scene = createDrumScene(canvas, view, appear);
    } catch {
      scene = null;
    }
    paint();
    wake();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  const sizes = new ResizeObserver(fit);
  sizes.observe(host);
  const sight = new IntersectionObserver(([entry]) => {
    const before = visible;
    visible = entry.isIntersecting;
    if (visible && !before && !raf) wake();
  });
  sight.observe(host);
  fit();
  paint();

  /** 물리를 건너뛰고 이 번호들이 이미 받침에 놓인 모습으로 만든다 */
  const seat = (numbers: readonly number[]) => {
    const keep = tray.filter((b) => b.leaving === null && numbers[b.event.slot] === b.ball.id);
    refill(tray.filter((b) => !keep.includes(b)));
    numbers.forEach((n, slot) => {
      if (!tray.some((b) => b.ball.id === n)) release({ at: 0, game: 0, slot, ball: n, travel: 0.01 });
    });
    for (const b of tray) {
      const fresh = !b.landed;
      b.landed = true;
      b.ball.p = slotPosition(b.event.slot);
      if (fresh || !motion) for (let i = 0; i < 3; i += 1) turn(b.ball.q, ...facingTurn(b.ball.q, facing(b.ball.p)));
    }
  };

  return {
    setDark(on) {
      if (dark === on) return;
      dark = on;
      if (!raf) paint();
    },
    setMotion(on) {
      motion = on;
      if (on) return;
      sleep();
      show = null;
      grab = null;
      mixUntil = 0;
      yaw = 0;
      yawTo = 0;
      onGrab?.(false);
      const numbers = tray.filter((b) => b.leaving === null).sort((a, b) => a.event.slot - b.event.slot).map((b) => b.ball.id);
      tray = [];
      born.clear();
      balls = createSettledBalls(REST_SEED);
      if (numbers.length === 6) seat(numbers);
      paint();
    },
    intro(ms) {
      if (!motion) return;
      mixUntil = clock + ms / 1000;
      yaw = 0.55;
      kick(balls, REST_SEED);
      wake();
    },
    play(next) {
      if (!motion) return;
      if (grab) onGrab?.(false);
      grab = null;
      yawTo = 0;
      refill(tray);
      show = next;
      nextEvent = 0;
      nextClear = 0;
      sleep();
      last = performance.now();
      showStart = clock;
      kick(balls, Date.now());
      wake();
    },
    rest(numbers) {
      show = null;
      seat(numbers);
      if (motion) wake();
      paint();
    },
    dispose() {
      sleep();
      sizes.disconnect();
      sight.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      scene?.dispose();
      scene = null;
      canvas.remove();
    },
  };
}
