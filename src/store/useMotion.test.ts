import { beforeEach, describe, expect, it } from 'vitest';

import { resolveInitialMotion, useMotion } from './useMotion.ts';

describe('useMotion', () => {
  beforeEach(() => {
    useMotion.setState({ mode: 'on', enabled: true });
  });

  it('저장값이 있으면 prefers-reduced-motion 보다 우선한다', () => {
    expect(resolveInitialMotion('on', true)).toBe('on');
    expect(resolveInitialMotion('off', false)).toBe('off');
  });

  it('저장값이 없으면 prefers-reduced-motion 설정을 따른다', () => {
    expect(resolveInitialMotion(null, true)).toBe('off');
    expect(resolveInitialMotion(null, false)).toBe('on');
  });

  it('toggle 이 on/off 상태를 반전한다', () => {
    expect(useMotion.getState().mode).toBe('on');
    expect(useMotion.getState().enabled).toBe(true);

    useMotion.getState().toggle();
    expect(useMotion.getState().mode).toBe('off');
    expect(useMotion.getState().enabled).toBe(false);

    useMotion.getState().toggle();
    expect(useMotion.getState().mode).toBe('on');
    expect(useMotion.getState().enabled).toBe(true);
  });
});
