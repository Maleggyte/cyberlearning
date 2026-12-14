'use client';

import { useEffect, useState } from 'react';

/**
 * Keeps a component mounted long enough for its exit animation to play.
 */
export function useAnimatedMount(isOpen: boolean, exitDurationMs = 170) {
  const [previousOpen, setPreviousOpen] = useState(isOpen);
  const [closing, setClosing] = useState(false);

  if (isOpen !== previousOpen) {
    setPreviousOpen(isOpen);
    setClosing(!isOpen);
  }

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => setClosing(false), exitDurationMs);
    return () => clearTimeout(timer);
  }, [closing, exitDurationMs]);

  return { rendered: isOpen || closing, isClosing: closing };
}
