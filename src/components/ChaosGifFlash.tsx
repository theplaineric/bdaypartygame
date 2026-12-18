'use client';

import { useState, useEffect } from 'react';

// GIFs that flash in/out during chaos rounds
const CHAOS_GIFS = [
  'https://media.giphy.com/media/bhoRGJHLkcNUz7aKSn/giphy.gif',
  'https://media.giphy.com/media/uBP61bsDVKNSQIso4i/giphy.gif',
];

// GIF that plays after correct answer reveal
export const CORRECT_REVEAL_GIF = 'https://media.giphy.com/media/D63HGAzG15LQrjBPRE/giphy.gif';
export const SIDE_GIF = 'https://media.giphy.com/media/s5wFafpHxqKbIEERl9/giphy.gif';

// GIFs that flash when music kicks in during normal rounds
export const MUSIC_VIBE_GIFS = [
  'https://media.giphy.com/media/2J54tSa4XjIHLFeVfS/giphy.gif',
  'https://media.giphy.com/media/5CuK6HUWXTg7urXdXU/giphy.gif',
  'https://media.giphy.com/media/qZFHPmI9fSb6D13BsC/giphy.gif',
];

interface ChaosGifFlashProps {
  active: boolean;
}

export function ChaosGifFlash({ active }: ChaosGifFlashProps) {
  const [currentGif, setCurrentGif] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    // Flash GIFs occasionally — show for 800ms, spread out
    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const schedule = (callback: () => void, delayMs: number) => {
      const timeout = setTimeout(callback, delayMs);
      timeouts.push(timeout);
      return timeout;
    };
    let idx = 0;
    // First one after 3s, then every 8-12s (randomized)
    const scheduleNext = () => {
      const delay = 6000 + Math.floor(Math.random() * 6000);
      return schedule(() => {
        setVisible(true);
        setCurrentGif(idx % CHAOS_GIFS.length);
        idx++;
        schedule(() => setVisible(false), 800);
        scheduleNext();
      }, delay);
    };
    // Initial flash after 3s
    schedule(() => {
      setVisible(true);
      setCurrentGif(0);
      idx = 1;
      schedule(() => setVisible(false), 800);
      scheduleNext();
    }, 3000);

    return () => timeouts.forEach(clearTimeout);
  }, [active]);

  if (!active || !visible) return null;

  return (
    <div className="fixed top-0 left-0 w-[40vw] h-full z-30 pointer-events-none flex items-center justify-center animate-fadeIn" style={{ transform: 'rotate(-6deg)' }}>
      <img
        src={CHAOS_GIFS[currentGif]}
        alt=""
        className="max-h-[50vh] max-w-[50vw] object-contain opacity-90"
      />
    </div>
  );
}

interface CorrectRevealGifProps {
  visible: boolean;
}

export function CorrectRevealGif({ visible }: CorrectRevealGifProps) {
  if (!visible) return null;

  return (
    <div className="fixed top-8 left-8 z-20 pointer-events-none animate-fadeIn" style={{ transform: 'rotate(-3deg)' }}>
      <img
        src={CORRECT_REVEAL_GIF}
        alt=""
        className="h-60 rounded-xl"
      />
    </div>
  );
}

interface MusicVibeGifsProps {
  active: boolean;
}

export function MusicVibeGifs({ active }: MusicVibeGifsProps) {
  const [currentGif, setCurrentGif] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const schedule = (callback: () => void, delayMs: number) => {
      const timeout = setTimeout(callback, delayMs);
      timeouts.push(timeout);
      return timeout;
    };
    let idx = 0;
    const scheduleNext = () => {
      const delay = 7000 + Math.floor(Math.random() * 8000);
      return schedule(() => {
        setVisible(true);
        setCurrentGif(idx % MUSIC_VIBE_GIFS.length);
        idx++;
        schedule(() => setVisible(false), 600);
        scheduleNext();
      }, delay);
    };
    schedule(() => {
      setVisible(true);
      setCurrentGif(0);
      idx = 1;
      schedule(() => setVisible(false), 600);
      scheduleNext();
    }, 4000);

    return () => timeouts.forEach(clearTimeout);
  }, [active]);

  if (!active || !visible) return null;

  return (
    <div className="fixed top-8 left-8 z-20 pointer-events-none animate-fadeIn" style={{ transform: 'rotate(-3deg)' }}>
      <img
        src={MUSIC_VIBE_GIFS[currentGif]}
        alt=""
        className="h-60 rounded-xl opacity-90"
      />
    </div>
  );
}
