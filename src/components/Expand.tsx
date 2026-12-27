import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";
export function Expand({ children }: { children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.div
          key="body"
          initial={{ opacity: 0, height: 0, overflow: "clip" }}
          animate={{
            opacity: 1,
            height: "auto",
            transitionEnd: { overflow: "visible" },
          }}
          exit={{ opacity: 0, height: 0, overflow: "clip" }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
