import { useEffect, useRef } from 'react';
import { motionMs } from '@/components/movement';
import type { BayGymTabId } from '@/state/useBayGymStore';

function isFocusLost() {
  const active = document.activeElement;
  return (
    !active ||
    active === document.body ||
    active === document.documentElement ||
    (active instanceof HTMLElement && !active.isConnected)
  );
}

export function useReturnFocus(open: boolean) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const scheduleRestore = (target: HTMLElement | null) => {
      clearTimer();
      if (!target || !target.isConnected) return;
      const restoreIfIdle = () => {
        if (target.isConnected && isFocusLost()) {
          target.focus({ preventScroll: true });
        }
      };
      restoreIfIdle();
      const delay = motionMs('menu') + 80;
      timerRef.current = window.setTimeout(() => {
        restoreIfIdle();
        timerRef.current = null;
      }, delay);
    };

    if (open && !wasOpen.current) {
      clearTimer();
      triggerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    } else if (!open && wasOpen.current) {
      const target = triggerRef.current;
      triggerRef.current = null;
      scheduleRestore(target);
    }
    wasOpen.current = open;
    return clearTimer;
  }, [open]);

  useEffect(() => {
    return () => {
      if (wasOpen.current && triggerRef.current?.isConnected && isFocusLost()) {
        triggerRef.current.focus({ preventScroll: true });
      }
    };
  }, []);
}

export interface BackActionState {
  settingsOpen: boolean;
  reviewOpen: boolean;
  menuOpen: boolean;
  baymaxExpanded: boolean;
  activeExerciseExecutionId: string | null;
  ephemeralPracticeExerciseId?: string | null;
  activeTab: BayGymTabId;
  baseTab: BayGymTabId;
  setSettingsOpen: (open: boolean) => void;
  setReviewOpen: (open: boolean) => void;
  setMenuOpen: (open: boolean) => void;
  setBaymaxExpanded: (open: boolean) => void;
  closeExerciseRunner: () => void;
  closeEphemeralRunner?: () => void;
  setActiveTab: (tab: BayGymTabId) => void;
}

export function handleAppBackAction(state: BackActionState): boolean {
  if (state.settingsOpen) {
    state.setSettingsOpen(false);
    return true;
  }
  if (state.reviewOpen) {
    state.setReviewOpen(false);
    return true;
  }
  if (state.menuOpen) {
    state.setMenuOpen(false);
    return true;
  }
  if (state.baymaxExpanded) {
    state.setBaymaxExpanded(false);
    return true;
  }
  if (state.activeTab === 'biblioteca') {
    state.setActiveTab(state.baseTab);
    return true;
  }
  if (state.activeTab !== 'treino') {
    state.setActiveTab('treino');
    return true;
  }
  if (state.activeExerciseExecutionId) {
    state.closeExerciseRunner();
    return true;
  }
  if (state.ephemeralPracticeExerciseId && state.closeEphemeralRunner) {
    state.closeEphemeralRunner();
    return true;
  }
  return false;
}
