import { beforeEach, describe, expect, it } from 'vitest';

import { BUMP_MIN_INTERVAL_MS, shouldTriggerThrottle } from '../lib/sfx.ts';
import { resolveInitialSound, useSound } from './useSound.ts';

describe('useSound', () => {
  beforeEach(() => {
    useSound.setState({ mode: 'on', enabled: true });
  });

  it('저장값이 없으면 기본값 on 으로 시작한다', () => {
    expect(resolveInitialSound(null)).toBe('on');
    expect(resolveInitialSound('invalid')).toBe('on');
  });

  it('저장값이 on/off 이면 그대로 따른다', () => {
    expect(resolveInitialSound('off')).toBe('off');
    expect(resolveInitialSound('on')).toBe('on');
  });

  it('toggle 이 on/off 상태를 반전한다', () => {
    expect(useSound.getState().mode).toBe('on');
    expect(useSound.getState().enabled).toBe(true);

    useSound.getState().toggle();
    expect(useSound.getState().mode).toBe('off');
    expect(useSound.getState().enabled).toBe(false);

    useSound.getState().toggle();
    expect(useSound.getState().mode).toBe('on');
    expect(useSound.getState().enabled).toBe(true);
  });

  it('setMode 가 명시적으로 상태를 갱신한다', () => {
    useSound.getState().setMode('off');
    expect(useSound.getState().enabled).toBe(false);
    useSound.getState().setMode('on');
    expect(useSound.getState().enabled).toBe(true);
  });

  it('충돌 효과음 throttle 간격을 정확히 판별한다', () => {
    expect(shouldTriggerThrottle(100, 0, BUMP_MIN_INTERVAL_MS)).toBe(true);
    expect(shouldTriggerThrottle(150, 100, BUMP_MIN_INTERVAL_MS)).toBe(false);
    expect(shouldTriggerThrottle(190, 100, BUMP_MIN_INTERVAL_MS)).toBe(true);
  });
});
