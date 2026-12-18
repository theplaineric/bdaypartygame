'use client';

import { useEffect, useState, useRef } from 'react';

interface FlashbangJumpscareProps {
  trigger: boolean;
  onActiveChange?: (active: boolean) => void;
}

// Only fires ONCE per game — tracks globally
let hasFired = false;

export function resetFlashbang() {
  hasFired = false;
}

export function FlashbangJumpscare({ trigger, onActiveChange }: FlashbangJumpscareProps) {
  const [phase, setPhase] = useState<'idle' | 'white' | 'jumpscare' | 'done'>('idle');
  const firedRef = useRef(false);

  useEffect(() => {
    if (!trigger || hasFired || firedRef.current) {
      return;
    }

    hasFired = true;
    firedRef.current = true;
    onActiveChange?.(true);

    const t0 = setTimeout(() => {
      setPhase('white');
      const audio = new Audio('/audio/flashbang.mp3');
      audio.volume = 1.0; // MAX VOLUME
      audio.play().catch(() => {});
    }, 0);

    const t1 = setTimeout(() => setPhase('jumpscare'), 400);

    const t2 = setTimeout(() => {
      setPhase('done');
      onActiveChange?.(false);
    }, 4400);

    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [trigger, onActiveChange]);

  if (phase === 'idle' || phase === 'done') return null;

  return (
    <div className="fixed inset-0 z-[100]">
      {phase === 'white' && (
        <div className="absolute inset-0 bg-white" />
      )}
      {phase === 'jumpscare' && (
        <>
          <div className="absolute inset-0 bg-white" />
          <img
            src="/images/job-application.png"
            alt=""
            className="absolute inset-0 w-full h-full object-contain bg-white"
          />
          <video
            src="/videos/greenscreen-chaos.mp4"
            autoPlay
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover pointer-events-none mix-blend-multiply opacity-40"
          />
        </>
      )}
    </div>
  );
}

// Simpler version for player phones — just the visual + audio, no green screen
export function PlayerFlashbang({ trigger }: { trigger: boolean }) {
  const [phase, setPhase] = useState<'idle' | 'white' | 'jumpscare' | 'done'>('idle');
  const firedRef = useRef(false);

  useEffect(() => {
    if (!trigger || firedRef.current) return;
    firedRef.current = true;

    const t0 = setTimeout(() => {
      setPhase('white');
      const audio = new Audio('/audio/flashbang.mp3');
      audio.volume = 1.0;
      audio.play().catch(() => {});
    }, 0);

    const t1 = setTimeout(() => setPhase('jumpscare'), 400);
    const t2 = setTimeout(() => setPhase('done'), 4400);

    return () => { clearTimeout(t0); clearTimeout(t1); clearTimeout(t2); };
  }, [trigger]);

  // Reset for next game
  useEffect(() => {
    if (!trigger && firedRef.current && phase === 'done') {
      firedRef.current = false;
    }
  }, [trigger, phase]);

  if (phase === 'idle' || phase === 'done') return null;

  return (
    <div className="fixed inset-0 z-[100]">
      {phase === 'white' && <div className="absolute inset-0 bg-white" />}
      {phase === 'jumpscare' && (
        <img
          src="/images/job-application.png"
          alt=""
          className="absolute inset-0 w-full h-full object-contain bg-white"
        />
      )}
    </div>
  );
}
