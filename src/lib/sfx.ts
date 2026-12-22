import { useSound } from '../store/useSound.ts';

let audioCtx: AudioContext | null = null;
let lastBumpAt = 0;
let lastTickAt = 0;

export const BUMP_MIN_INTERVAL_MS = 90;
export const TICK_MIN_INTERVAL_MS = 230;

/** 충돌/틱 효과음이 너무 잦아지지 않도록 최소 간격을 검사한다. */
export function shouldTriggerThrottle(
  nowMs: number,
  lastMs: number,
  minIntervalMs: number,
): boolean {
  return nowMs - lastMs >= minIntervalMs;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {
      // 브라우저 자동 재생 정책 차단 시 조용히 무시
    });
  }
  return audioCtx;
}

function vibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // 미지원/권한 제한 환경 무시
  }
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  delaySec = 0,
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** 추첨 시작 시 부드러운 상승 폽 + 짧은 햅틱 */
export function playDrawStart(): void {
  if (!useSound.getState().enabled) return;
  vibrate(14);
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 290, 480, 0.14, 0.055, 'triangle');
}

/** 고속 믹싱 중 과하지 않은 미세 틱 (throttle 적용) */
export function playDrawTick(nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()): void {
  if (!useSound.getState().enabled) return;
  if (!shouldTriggerThrottle(nowMs, lastTickAt, TICK_MIN_INTERVAL_MS)) return;
  lastTickAt = nowMs;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 560, 420, 0.045, 0.02, 'sine');
}

/** 공 하나가 받침 칸에 굴러 들어갈 때. 칸마다 음이 달라 여섯 개가 모이면 가락이 된다 */
export function playBallLand(slot: number): void {
  if (!useSound.getState().enabled) return;
  vibrate(9);
  const ctx = getAudioContext();
  if (!ctx) return;
  const note = [392, 440, 493.88, 587.33, 659.25, 783.99][slot] ?? 440;
  playTone(ctx, 210, 110, 0.05, 0.05, 'triangle');
  playTone(ctx, note, note, 0.2, 0.034, 'sine', 0.012);
}

/** 추첨 결과 공개 시 부드러운 3음 차임 + 햅틱 */
export function playDrawReveal(): void {
  if (!useSound.getState().enabled) return;
  vibrate([16, 28, 12]);
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 523.25, 523.25, 0.22, 0.048, 'triangle', 0);
  playTone(ctx, 659.25, 659.25, 0.24, 0.044, 'triangle', 0.075);
  playTone(ctx, 783.99, 783.99, 0.34, 0.04, 'sine', 0.15);
}

/** 표지 드럼에서 공이 유리 벽/바닥에 부딪힐 때 아주 미세한 톡 소리 (throttle 적용) */
export function playBallBump(
  intensity = 0.5,
  nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now(),
): void {
  if (!useSound.getState().enabled) return;
  if (!shouldTriggerThrottle(nowMs, lastBumpAt, BUMP_MIN_INTERVAL_MS)) return;
  lastBumpAt = nowMs;
  const ctx = getAudioContext();
  if (!ctx) return;
  const clamped = Math.max(0.15, Math.min(1, intensity));
  playTone(ctx, 220 + clamped * 160, 120, 0.055, 0.014 + clamped * 0.024, 'triangle');
}

/** 복사·공유 성공 시 가벼운 확인 클릭음 + 햅틱 */
export function playCopyFeedback(): void {
  if (!useSound.getState().enabled) return;
  vibrate(10);
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 740, 880, 0.08, 0.032, 'sine');
}
