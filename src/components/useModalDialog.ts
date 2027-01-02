import { useEffect, type RefObject } from 'react';
import { exitMenu, motionMs } from '@/components/movement';
import { useReturnFocus } from '@/components/dialogFocus';

interface ModalDialogOptions {
  animated?: boolean;
  onOpen?: () => void;
}

/**
 * Shared lifecycle hook for native `<dialog>` elements with fallback attributes
 * for jsdom, optional exit animation, and automatic focus restoration.
 */
export function useModalDialog(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
  options: ModalDialogOptions = {}
): void {
  const { animated = false, onOpen } = options;
  useReturnFocus(open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
      onOpen?.();
    } else if (dialog.open) {
      if (animated && typeof dialog.animate === 'function' && motionMs() > 0) {
        const anim = exitMenu(dialog);
        anim.onfinish = () => {
          if (typeof dialog.close === 'function') dialog.close();
          else dialog.removeAttribute('open');
        };
        return () => anim.cancel();
      }
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [ref, open, animated, onOpen]);
}
