import { useEffect, useState } from 'react';

// Restart the notice on a second save, and always release it on navigation.
export function useSavedNotice() {
  const [notice, setNotice] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(0), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return [notice > 0, () => setNotice((n) => n + 1)] as const;
}
