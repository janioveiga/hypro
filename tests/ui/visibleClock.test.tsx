import { act, renderHook } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { useVisibleClock } from '@/components/useVisibleClock';

it('only wakes for visible time boundaries, resumes from wall time and cleans up', () => {
  vi.useFakeTimers();
  const start = Date.now() - 750;
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const hook = renderHook((origin: number | null) => useVisibleClock(origin), {
    initialProps: start as number | null,
  });
  try {
    act(() => vi.advanceTimersByTime(250));
    expect(hook.result.current).toBe(start + 1000);
    hidden.mockReturnValue(true);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(20000));
    hidden.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(hook.result.current).toBe(start + 21000);
    hook.rerender(null);
    expect(vi.getTimerCount()).toBe(0);
    hook.rerender(start);
    hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    hidden.mockRestore();
    vi.useRealTimers();
  }
});
