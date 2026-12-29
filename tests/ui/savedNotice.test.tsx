import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useSavedNotice } from '@/components/useSavedNotice';
it('restarts a repeated notice and releases the timer when leaving', () => {
  vi.useFakeTimers();
  const hook = renderHook(useSavedNotice);
  try {
    act(() => hook.result.current[1]());
    act(() => vi.advanceTimersByTime(2000));
    act(() => hook.result.current[1]());
    act(() => vi.advanceTimersByTime(600));
    expect(hook.result.current[0]).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
