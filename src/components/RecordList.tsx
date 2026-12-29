import { AnimatePresence } from 'framer-motion';
import type { ReactNode } from 'react';
import { timing, useMotionOff } from './movement';

// Keep a list's presence transitions local. No permanent observers or
// polling intervals are needed for individual water, meal or cardio rows.
export function RecordList({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-2 relative">
      <AnimatePresence initial={false} mode="popLayout">
        {children}
      </AnimatePresence>
    </div>
  );
}

export function useRecordMotion() {
  const simple = useMotionOff();
  return simple
    ? { initial: false as const, animate: { opacity: 1, scale: 1 } }
    : {
        layout: 'position' as const,
        initial: { opacity: 0, scale: 0.98 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.98 },
        transition: timing('snap'),
      };
}
