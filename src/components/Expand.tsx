import { AnimatePresence, motion } from "framer-motion";
import { timing, useMotionOff } from "./movement";
import type { ReactNode } from "react";
export function Expand({ children }: { children: ReactNode }) {
  const simple = useMotionOff();
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.div
          key="body"
          transition={timing("expand")}
          initial={{
            opacity: 0,
            height: simple ? "auto" : 0,
            overflow: "clip",
          }}
          animate={{
            opacity: 1,
            height: "auto",
            transitionEnd: { overflow: "visible" },
          }}
          exit={{ opacity: 0, height: simple ? "auto" : 0, overflow: "clip" }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
