'use client';

import { useEffect, useState } from 'react';

export function useMinuteClock(enabled = true) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;

    const tick = () => {
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(tick, 60_000 - current.getTime() % 60_000);
    };
    const sync = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(tick, 0);
    };

    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled]);

  return now;
}
