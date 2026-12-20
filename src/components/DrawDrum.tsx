import { useEffect, useRef } from 'react';

import { useI18n } from '../i18n/index.ts';
import {
  BOOST_DRUM_CONFIG,
  DEFAULT_BALL_RADIUS,
  DEFAULT_DRUM_RADIUS,
  IDLE_DRUM_CONFIG,
  SETTLE_DRUM_CONFIG,
  createSettledBalls,
  freezeDrumBalls,
  impulseDrumBalls,
  isDrumSettled,
  stepDrumPhysics,
  type DrumBall,
} from '../lib/drumPhysics.ts';
import { useMotion } from '../store/useMotion.ts';
import { useTheme } from '../store/useTheme.ts';

interface Props {
  /** true 면 고속 에어제트 추첨 연출 실행 */
  drawing?: boolean;
  /** 결과로 강조할 번호 집합(선택 사항) */
  highlightNumbers?: number[];
  /** 추첨 중 탭하면 즉시 결과 표시 */
  onSkip?: () => void;
  /** 크기 변형: main(기본 264px), compact(표지용 232px) */
  size?: 'main' | 'compact';
  /** 마운트 직후 짧게 경쾌하게 회전한 뒤 가라앉게 할 시간(ms). 표지 화면용. */
  introMixMs?: number;
}

const LOGICAL_SIZE = 280;
const CENTER = LOGICAL_SIZE / 2;
const SETTLE_STABLE_FRAMES = 10;
const MAX_SETTLE_SEC = 4.2;

function renderDrumScene(
  ctx: CanvasRenderingContext2D,
  balls: DrumBall[],
  radius: number,
  isDark: boolean,
  drawing: boolean,
  timeSec: number,
  highlighted: Set<number>,
): void {
  ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

  // 1) 외부 금속 베젤 림 + 드롭 섀도우
  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(24, 28, 36, 0.18)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const bezelGrad = ctx.createLinearGradient(0, CENTER - radius, 0, CENTER + radius);
  if (isDark) {
    bezelGrad.addColorStop(0, '#3a4254');
    bezelGrad.addColorStop(0.5, '#1d222c');
    bezelGrad.addColorStop(1, '#2f3748');
  } else {
    bezelGrad.addColorStop(0, '#ffffff');
    bezelGrad.addColorStop(0.5, '#cdd5e5');
    bezelGrad.addColorStop(1, '#aeb8ce');
  }
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, radius + 9, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.restore();

  // 내부 유리 돔 클립
  ctx.save();
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
  ctx.clip();

  // 2) 유리 돔 내부 배경 그라데이션
  const domeBg = ctx.createRadialGradient(
    CENTER - radius * 0.25,
    CENTER - radius * 0.3,
    radius * 0.12,
    CENTER,
    CENTER,
    radius * 1.05,
  );
  if (isDark) {
    domeBg.addColorStop(0, '#1e2433');
    domeBg.addColorStop(0.65, '#121620');
    domeBg.addColorStop(1, '#0b0e14');
  } else {
    domeBg.addColorStop(0, '#ffffff');
    domeBg.addColorStop(0.68, '#edf1f8');
    domeBg.addColorStop(1, '#d9e0ee');
  }
  ctx.fillStyle = domeBg;
  ctx.fillRect(CENTER - radius, CENTER - radius, radius * 2, radius * 2);

  // 3) 하단 에어제트 기류 하이라이트 (추첨 중일 때만 강하게 표시)
  const jetAlpha = drawing ? 0.28 + 0.12 * Math.sin(timeSec * 14) : 0.04;
  const jetGrad = ctx.createRadialGradient(
    CENTER,
    CENTER + radius * 0.92,
    4,
    CENTER,
    CENTER + radius * 0.65,
    radius * 0.72,
  );
  jetGrad.addColorStop(0, isDark ? `rgba(138, 127, 255, ${jetAlpha})` : `rgba(91, 76, 224, ${jetAlpha})`);
  jetGrad.addColorStop(1, 'rgba(138, 127, 255, 0)');
  ctx.fillStyle = jetGrad;
  ctx.fillRect(CENTER - radius, CENTER - radius, radius * 2, radius * 2);

  // 4) 45개 3D 로또 공 그리기
  for (const ball of balls) {
    const bx = CENTER + ball.x;
    const by = CENTER + ball.y;
    const r = ball.r;
    const isHit = highlighted.has(ball.id);

    ctx.save();
    ctx.translate(bx, by);

    // 기본 공 색
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = ball.color;
    ctx.fill();

    // 3D 구면 음영 + 광택 오버레이
    const sphereGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, 0, 0, r);
    sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
    sphereGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.12)');
    sphereGrad.addColorStop(0.72, 'rgba(0, 0, 0, 0.08)');
    sphereGrad.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
    ctx.fillStyle = sphereGrad;
    ctx.fill();

    // 강조 링(추첨된 공)
    if (isHit) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = isDark ? '#ffe169' : '#181c24';
      ctx.stroke();
    } else {
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.stroke();
    }

    // 번호 텍스트 (가독성 그림자 포함)
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${r >= 10.5 ? 9.5 : 8.5}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 2.5;
    ctx.shadowOffsetY = 0.8;
    ctx.fillText(String(ball.id), 0, 0.6);

    ctx.restore();
  }

  // 5) 유리 돔 상단 반사광(하이라이트 아크)
  const glareGrad = ctx.createLinearGradient(0, CENTER - radius, 0, CENTER - radius * 0.1);
  glareGrad.addColorStop(0, isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.62)');
  glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.ellipse(
    CENTER,
    CENTER - radius * 0.56,
    radius * 0.66,
    radius * 0.28,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = glareGrad;
  ctx.fill();

  ctx.restore();

  // 6) 내부 림 하이라이트 선
  ctx.beginPath();
  ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = drawing
    ? isDark
      ? 'rgba(167, 158, 255, 0.78)'
      : 'rgba(91, 76, 224, 0.65)'
    : isDark
      ? 'rgba(255, 255, 255, 0.14)'
      : 'rgba(24, 28, 36, 0.12)';
  ctx.stroke();

  // 7) 하단 슈트 받침대 장식
  const baseGrad = ctx.createLinearGradient(CENTER - 40, 0, CENTER + 40, 0);
  if (isDark) {
    baseGrad.addColorStop(0, '#212734');
    baseGrad.addColorStop(0.5, '#3b4459');
    baseGrad.addColorStop(1, '#212734');
  } else {
    baseGrad.addColorStop(0, '#c8d1e2');
    baseGrad.addColorStop(0.5, '#e8edf7');
    baseGrad.addColorStop(1, '#c8d1e2');
  }
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.roundRect(CENTER - 36, CENTER + radius + 3, 72, 11, 5);
  ctx.fill();
}

/**
 * 1~45번 공 45개가 실제 유리 드럼 안에서 움직이는 HiDPI Canvas 2D 컴포넌트.
 * - 추첨 중(drawing=true): 에어제트·소용돌이 부스트로 활발하게 혼합
 * - 추첨 완료/대기 중: 에어제트를 끄고 중력·감쇠로 자연스럽게 바닥에 쌓인 뒤 rAF 루프 완전 정지
 * - 모션 OFF: rAF 없이 바닥에 자연스럽게 쌓인 45개 정적 배치를 즉시 1회 렌더링
 */
export function DrawDrum({
  drawing = false,
  highlightNumbers = [],
  onSkip,
  size = 'main',
  introMixMs = 0,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ballsRef = useRef<DrumBall[]>(
    createSettledBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS, 20261220),
  );
  const prevDrawingRef = useRef(false);
  const introPlayedRef = useRef(false);
  const motionEnabled = useMotion((s) => s.enabled);
  const resolvedTheme = useTheme((s) => s.resolved);
  const t = useI18n((s) => s.t);
  const highlightSetRef = useRef<Set<number>>(new Set(highlightNumbers));

  useEffect(() => {
    highlightSetRef.current = new Set(highlightNumbers);
  }, [highlightNumbers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_SIZE * dpr;
    canvas.height = LOGICAL_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = resolvedTheme === 'dark';

    // 애니메이션 OFF일 때는 rAF 없이 바닥에 자연스럽게 쌓인 45개 정적 배치만 1회 렌더
    if (!motionEnabled) {
      prevDrawingRef.current = false;
      const settled = createSettledBalls(DEFAULT_DRUM_RADIUS, DEFAULT_BALL_RADIUS, 20261220);
      ballsRef.current = settled;
      renderDrumScene(
        ctx,
        settled,
        DEFAULT_DRUM_RADIUS,
        isDark,
        false,
        0,
        highlightSetRef.current,
      );
      return;
    }

    // 추첨 시작(false -> true) 순간 에너지 주입
    if (drawing && !prevDrawingRef.current) {
      impulseDrumBalls(ballsRef.current, Date.now());
    }
    const justFinishedDrawing = !drawing && prevDrawingRef.current;
    prevDrawingRef.current = drawing;

    // 표지 등 마운트 직후 1회만 짧게 섞고 가라앉히는 인트로 연출
    const shouldPlayIntro = !drawing && !introPlayedRef.current && introMixMs > 0;
    if (shouldPlayIntro) {
      introPlayedRef.current = true;
      impulseDrumBalls(ballsRef.current, 20261220);
    }

    // 이미 바닥에 완전히 멈춰 있는 대기 상태면 rAF를 돌리지 않고 1회만 그린다.
    if (!drawing && !justFinishedDrawing && !shouldPlayIntro && isDrumSettled(ballsRef.current)) {
      freezeDrumBalls(ballsRef.current);
      renderDrumScene(
        ctx,
        ballsRef.current,
        DEFAULT_DRUM_RADIUS,
        isDark,
        false,
        0,
        highlightSetRef.current,
      );
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;
    let settleElapsed = 0;
    let stableFrames = 0;
    const introEndSec = shouldPlayIntro ? introMixMs / 1000 : 0;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      const inIntroMix = shouldPlayIntro && elapsed < introEndSec;
      const activeConfig = drawing
        ? BOOST_DRUM_CONFIG
        : inIntroMix
          ? IDLE_DRUM_CONFIG
          : SETTLE_DRUM_CONFIG;

      stepDrumPhysics(ballsRef.current, dt, activeConfig, elapsed);
      renderDrumScene(
        ctx,
        ballsRef.current,
        activeConfig.radius,
        isDark,
        drawing,
        elapsed,
        highlightSetRef.current,
      );

      if (!drawing && !inIntroMix) {
        settleElapsed += Math.min(Math.max(dt, 0), 0.033);
        if (isDrumSettled(ballsRef.current)) {
          stableFrames += 1;
        } else {
          stableFrames = 0;
        }

        if (stableFrames >= SETTLE_STABLE_FRAMES || settleElapsed >= MAX_SETTLE_SEC) {
          freezeDrumBalls(ballsRef.current);
          renderDrumScene(
            ctx,
            ballsRef.current,
            DEFAULT_DRUM_RADIUS,
            isDark,
            false,
            0,
            highlightSetRef.current,
          );
          return;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [motionEnabled, resolvedTheme, drawing, highlightNumbers, introMixMs]);

  const wrapperClass = `drum-machine drum-machine--${size}${drawing ? ' drum-machine--drawing' : ''}`;

  return (
    <div
      className={wrapperClass}
      role={drawing ? 'button' : 'img'}
      tabIndex={drawing ? 0 : undefined}
      aria-label={
        drawing
          ? t('drum.drawingAria')
          : motionEnabled
            ? t('drum.idleAria')
            : t('drum.staticAria')
      }
      onClick={drawing ? onSkip : undefined}
      onKeyDown={
        drawing && onSkip
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSkip();
              }
            }
          : undefined
      }
    >
      <canvas ref={canvasRef} className="drum-machine__canvas" />
      {drawing && (
        <div className="drum-machine__overlay" aria-live="polite">
          <span className="drum-machine__status">{t('drum.mixing')}</span>
          <span className="drum-machine__skip">{t('drum.tapToSkip')}</span>
        </div>
      )}
    </div>
  );
}
