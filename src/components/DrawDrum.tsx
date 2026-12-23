import { useEffect, useRef, useState } from 'react';

import { useI18n } from '../i18n/index.ts';
import type { DrawShow } from '../lib/drawShow.ts';
import { createDrumMachine, type DrumMachine } from '../lib/drum/machine.ts';
import { useMotion } from '../store/useMotion.ts';
import { useTheme } from '../store/useTheme.ts';

interface Props {
  /** 추첨 장면 시간표. 있는 동안 공을 섞고 하나씩 받침으로 내보낸다 */
  show?: DrawShow | null;
  /** 추첨 중이 아닐 때 받침에 놓아 둘 번호 (마지막 게임) */
  placed?: readonly number[] | null;
  /** 추첨 중 탭하면 즉시 결과 표시 */
  onSkip?: () => void;
  /** main 은 받침 여섯 칸이 달린 추첨 화면용, compact 는 표지용 */
  size?: 'main' | 'compact';
  /** 처음 나타날 때 잠깐 섞는 시간(ms) */
  introMixMs?: number;
  /** true 면 공을 집어 끌고 던질 수 있다 */
  interactive?: boolean;
}

const NONE: readonly number[] = [];

/** 유리구 안에서 공 45개가 구르는 3D 추첨기. 움직임과 그림은 lib/drum 이 맡는다. */
export function DrawDrum({ show = null, placed = null, onSkip, size = 'main', introMixMs = 0, interactive = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const machineRef = useRef<DrumMachine | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  /** WebGL2 를 쓸 수 없는 브라우저: 추첨기 대신 같은 모양의 아이콘을 보여 준다 */
  const [flat, setFlat] = useState(false);
  const motionEnabled = useMotion((s) => s.enabled);
  const theme = useTheme((s) => s.resolved);
  const t = useI18n((s) => s.t);
  const drawing = show !== null;

  useEffect(() => {
    if (!hostRef.current) return;
    const machine = createDrumMachine(hostRef.current, { view: size, interactive, onGrab: setGrabbing });
    machineRef.current = machine;
    setFlat(machine === null);
    return () => {
      machineRef.current = null;
      machine?.dispose();
    };
  }, [size, interactive]);

  useEffect(() => machineRef.current?.setDark(theme === 'dark'), [theme, size, interactive]);
  useEffect(() => machineRef.current?.setMotion(motionEnabled), [motionEnabled, size, interactive]);
  useEffect(() => {
    if (introMixMs > 0) machineRef.current?.intro(introMixMs);
  }, [introMixMs, size, interactive]);
  useEffect(() => {
    if (show) machineRef.current?.play(show);
    else machineRef.current?.rest(placed ?? NONE);
  }, [show, placed, size, interactive]);

  const className = [
    'drum-machine',
    `drum-machine--${size}`,
    drawing ? 'drum-machine--drawing' : '',
    interactive && motionEnabled && !drawing ? 'drum-machine--interactive' : '',
    grabbing ? 'drum-machine--grabbing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      role={drawing ? 'button' : 'img'}
      tabIndex={drawing ? 0 : undefined}
      aria-label={drawing ? t('drum.drawingAria') : t('drum.idleAria')}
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
      <div className="drum-machine__stage" ref={hostRef}>
        {flat && <img className="drum-machine__flat" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />}
      </div>
      {size === 'main' && (
        <p className={`drum-machine__status${drawing ? '' : ' is-hidden'}`} aria-hidden={!drawing}>
          {t('drum.tapToSkip')}
        </p>
      )}
    </div>
  );
}
