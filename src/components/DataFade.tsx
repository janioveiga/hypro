import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { timing } from "./movement";

// Keep just the current value in the accessibility tree during the overlap.
function Value({ value }: { value: string }) {
  const present = useIsPresent();
  return (
    <motion.bdi
      aria-hidden={!present}
      style={{ gridArea: "1/1" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={timing("data")}
    >
      {value}
    </motion.bdi>
  );
}
export function DataFade({ value }: { value: string }) {
  return (
    <bdi style={{ display: "inline-grid" }}>
      <AnimatePresence initial={false}>
        <Value key={value} value={value} />
      </AnimatePresence>
    </bdi>
  );
}
