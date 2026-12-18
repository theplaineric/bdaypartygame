'use client';

import { useSyncExternalStore, useRef, useCallback } from 'react';

export function useTimer(startTime: number | undefined, timeLimit: number | undefined) {
  const subscribersRef = useRef(new Set<() => void>());
  const remainingRef = useRef(0);

  const subscribe = useCallback((cb: () => void) => {
    subscribersRef.current.add(cb);

    if (!startTime || !timeLimit) {
      remainingRef.current = 0;
      return () => { subscribersRef.current.delete(cb); };
    }

    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      const left = Math.max(0, timeLimit - elapsed);
      if (left !== remainingRef.current) {
        remainingRef.current = left;
        subscribersRef.current.forEach((fn) => fn());
      }
      if (left <= 0) clearInterval(interval);
    }, 100);

    // Initial calc
    const elapsed = (Date.now() - startTime) / 1000;
    remainingRef.current = Math.max(0, timeLimit - elapsed);

    return () => {
      clearInterval(interval);
      subscribersRef.current.delete(cb);
    };
  }, [startTime, timeLimit]);

  const remaining = useSyncExternalStore(
    subscribe,
    () => remainingRef.current,
    () => 0,
  );

  return {
    remaining,
    percent: timeLimit ? (remaining / timeLimit) * 100 : 0,
    isExpired: remaining <= 0,
    isUrgent: remaining > 0 && remaining <= 5,
  };
}
