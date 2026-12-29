import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { it, expect, vi } from 'vitest';
import { useSequence, setMotionLevel } from '@/components/movement';

function Cards() {
  const ref = useRef<HTMLDivElement>(null);
  useSequence(ref, 'i', 1);
  return (
    <div ref={ref}>
      <i />
      <i />
    </div>
  );
}

it('does not animate in light mode and cancels the full sequence on mode changes', () => {
  const cancel = vi.fn();
  const previous = HTMLElement.prototype.animate;
  const animate = vi.fn(() => ({ cancel }));
  HTMLElement.prototype.animate = animate as unknown as typeof previous;
  setMotionLevel('Mínimo');
  const cards = render(<Cards />);
  try {
    expect(animate).not.toHaveBeenCalled();
    act(() => setMotionLevel('Ultra'));
    expect(animate).toHaveBeenCalledTimes(2);
    act(() => setMotionLevel('Máximo'));
    expect(cancel).toHaveBeenCalledTimes(2);
  } finally {
    cards.unmount();
    HTMLElement.prototype.animate = previous;
    setMotionLevel('Máximo');
  }
});
