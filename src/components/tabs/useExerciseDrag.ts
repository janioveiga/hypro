import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

export function useExerciseDrag(
  count: number,
  move: (from: number, to: number) => Promise<void>,
) {
  const ref = useRef<HTMLDivElement>(null);
  const stop = useRef<() => void>(() => {});
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => () => stop.current(), [count]);
  async function commit(from: number, to: number) {
    if (saving.current || from === to || to < 0 || to >= count) return;
    saving.current = true;
    setError('');
    try {
      await move(from, to);
      setMessage('Exercício movido para a posição ' + (to + 1) + '.');
    } catch {
      setError('Não foi possível salvar a ordem. Tente novamente.');
    } finally {
      saving.current = false;
    }
  }
  function start(event: PointerEvent<HTMLElement>, from: number) {
    if (
      count < 2 ||
      saving.current ||
      !event.isPrimary ||
      event.button !== 0 ||
      (event.target as Element).closest(
        'button,input,summary,select,a,textarea,[role=option]',
      )
    )
      return;
    stop.current();
    const source = event.currentTarget;
    const cards = Array.from(
      ref.current!.querySelectorAll<HTMLElement>(':scope > article'),
    );
    const abort = new AbortController();
    const options = { signal: abort.signal };
    const { clientX: x, clientY: y, pointerId } = event;
    let ghost: HTMLElement | undefined,
      frame = 0,
      to = from,
      px = x,
      py = y;
    let points: { x: number; y: number; index: number }[] = [];
    const scrollStart = window.scrollY;
    const timer = window.setTimeout(
      () => {
        const rect = source.getBoundingClientRect();
        points = cards.map((card, index) => {
          const r = card.getBoundingClientRect();
          return {
            x: r.left + r.width / 2,
            y: r.top + r.height / 2 + window.scrollY,
            index,
          };
        });
        ghost = source.cloneNode(true) as HTMLElement;
        ghost.inert = true;
        ghost
          .querySelectorAll('[id]')
          .forEach((el) => el.removeAttribute('id'));
        ghost.classList.add('drag-copy');
        ghost.style.cssText =
          'position:fixed;z-index:10000;pointer-events:none;transition:none;animation:none;margin:0;left:0;top:0;width:' +
          rect.width +
          'px;';
        document.body.append(ghost);
        source.classList.add('drag-source');
        source.setPointerCapture(pointerId);
        function draw() {
          if (!ghost) return;
          const edge = Math.min(72, innerHeight / 6);
          const step = py < edge ? -10 : py > innerHeight - edge ? 10 : 0;
          if (step) window.scrollBy({ top: step, behavior: 'instant' });
          ghost.style.transform =
            'translate3d(' +
            (rect.left + px - x) +
            'px,' +
            (rect.top + py - y) +
            'px,0)';
          const score = (p: (typeof points)[number]) =>
            (p.x - px) ** 2 + (p.y - py - window.scrollY) ** 2;
          const nearest = points.reduce((a, b) =>
            score(a) < score(b) ? a : b,
          ).index;
          if (to !== nearest) {
            cards[to].removeAttribute('data-drop');
            to = nearest;
            if (to !== from)
              cards[to].dataset.drop = to < from ? 'before' : 'after';
          }
          frame = requestAnimationFrame(draw);
        }
        draw();
      },
      event.pointerType === 'mouse' ? 160 : 340,
    );
    function end(save = false) {
      abort.abort();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      source.classList.remove('drag-source');
      cards[to]?.removeAttribute('data-drop');
      ghost?.remove();
      stop.current = () => {};
      if (ghost && save) void commit(from, to);
    }
    stop.current = () => end();
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== pointerId) return;
        px = e.clientX;
        py = e.clientY;
        if (
          !ghost &&
          (Math.hypot(px - x, py - y) > 9 || scrollStart !== window.scrollY)
        )
          end();
      },
      options,
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (ghost && e.cancelable) e.preventDefault();
      },
      { ...options, passive: false },
    );
    window.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId === pointerId) end(true);
      },
      options,
    );
    for (const type of ['pointercancel', 'blur', 'resize'])
      window.addEventListener(type, () => end(), options);
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') end();
      },
      options,
    );
  }
  return {
    ref,
    message,
    error,
    props: (index: number, name: string) => ({
      tabIndex: count > 1 ? 0 : undefined,
      'aria-label': name + ', posição ' + (index + 1) + ' de ' + count,
      'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
      onPointerDown: (e: PointerEvent<HTMLElement>) => start(e, index),
      onContextMenu: (e: React.MouseEvent) => {
        if (!(e.target as Element).closest('input,button,summary'))
          e.preventDefault();
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (
          e.target === e.currentTarget &&
          e.altKey &&
          ['ArrowUp', 'ArrowDown'].includes(e.key)
        ) {
          e.preventDefault();
          void commit(index, index + (e.key === 'ArrowUp' ? -1 : 1));
        }
      },
    }),
  };
}
