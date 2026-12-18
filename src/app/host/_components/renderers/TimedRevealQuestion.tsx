'use client';

import { useState, useEffect } from 'react';
import type { ClientQuestion } from '@/lib/types';
import { ANSWER_COLORS, FLASH_GIF_VISIBLE_MS } from '@/lib/constants';
import { FlashbangJumpscare } from '@/components/FlashbangJumpscare';

function generateBarStyles(count: number) {
  const styles: Array<{ height: string; animationDelay: string; animationDuration: string }> = [];
  for (let i = 0; i < count; i++) {
    const h = 20 + ((i * 37 + 13) % 80);
    const d = 0.5 + ((i * 23 + 7) % 50) / 100;
    styles.push({
      height: `${h}%`,
      animationDelay: `${i * 0.1}s`,
      animationDuration: `${d}s`,
    });
  }
  return styles;
}

interface Props {
  question: ClientQuestion;
  onFlashbangChange?: (active: boolean) => void;
}

const FLASHBANG_QUESTION_ID = 'q14';

export function TimedRevealQuestion({ question, onFlashbangChange }: Props) {
  const [mediaVisible, setMediaVisible] = useState(true);
  const isFlash = question.variant === 'flash-gif';
  const isAudio = question.variant === 'name-that-brainrot' || question.mediaType === 'audio';
  const isEmoji = question.variant === 'emoji-decode';
  const isSlowReveal = question.id === FLASHBANG_QUESTION_ID;

  const [revealedCount, setRevealedCount] = useState(isSlowReveal ? 0 : 999);
  const [flashbangNow, setFlashbangNow] = useState(false);

  useEffect(() => {
    if (isFlash) {
      const timer = setTimeout(() => setMediaVisible(false), FLASH_GIF_VISIBLE_MS);
      return () => clearTimeout(timer);
    }
  }, [isFlash]);

  useEffect(() => {
    if (!isSlowReveal || !question.options) return;

    const correctIdx = 2; // "A tongue posture technique to reshape the jawline"
    const totalOptions = question.options.length;
    const timers: ReturnType<typeof setTimeout>[] = [];

    // Reveal options one by one, 2.5s apart
    for (let i = 0; i < totalOptions; i++) {
      if (i === correctIdx) {
        // Right before the correct answer — FLASHBANG
        timers.push(setTimeout(() => setFlashbangNow(true), i * 2500));
        // After flashbang (4.5s), reveal ALL remaining options
        timers.push(setTimeout(() => {
          setFlashbangNow(false);
          setRevealedCount(totalOptions);
        }, i * 2500 + 4500));
      } else if (i < correctIdx) {
        timers.push(setTimeout(() => setRevealedCount(i + 1), i * 2500));
      }
    }

    return () => timers.forEach(clearTimeout);
  }, [isSlowReveal, question.options]);

  return (
    <div className="flex flex-col items-center justify-center h-full p-8 gap-6">
      {/* Flashbang */}
      <FlashbangJumpscare trigger={flashbangNow} onActiveChange={onFlashbangChange} />

      {/* Flash GIF with timed hide */}
      {question.mediaUrl && !isAudio && (
        <div
          className={`relative max-h-[45vh] overflow-hidden rounded-2xl transition-opacity duration-300 ${
            isFlash && !mediaVisible ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <img
            src={question.mediaUrl}
            alt=""
            className="max-h-[45vh] object-contain"
          />
          {isFlash && mediaVisible && (
            <div className="absolute top-2 right-2 bg-red-500 text-white px-3 py-1 rounded-full text-sm font-bold animate-screenShake">
              MEMORIZE!
            </div>
          )}
        </div>
      )}

      {/* Audio playback + visualization + dancing GIFs */}
      {isAudio && (
        <>
          <audio src={question.mediaUrl} autoPlay loop playsInline />
          <div className="flex items-center gap-6">
            {question.optionImages?.[0] && (
              <img src={question.optionImages[0]} alt="" className="h-40 rounded-xl animate-idleWobble" />
            )}
            <AudioBars />
            {question.optionImages?.[1] && (
              <img src={question.optionImages[1]} alt="" className="h-40 rounded-xl animate-idleWobble" style={{ animationDelay: '0.5s' }} />
            )}
          </div>
        </>
      )}

      {/* Emoji decode - large emoji display */}
      {isEmoji && (
        <div className="text-8xl tracking-wider animate-scaleIn">
          {question.prompt}
        </div>
      )}

      {/* Prompt */}
      {!isEmoji && (
        <h2 className="text-4xl font-black text-center max-w-4xl leading-tight text-stroke">
          {question.prompt}
        </h2>
      )}
      {isEmoji && (
        <h2 className="text-2xl text-zinc-400 text-center">What is this?</h2>
      )}

      {/* Answer options — slow reveal for flashbang question */}
      {question.options && (
        <div className="grid grid-cols-2 gap-4 w-full max-w-4xl mt-4">
          {question.options.map((opt, i) => (
            <div
              key={i}
              className={`h-28 rounded-2xl flex items-center justify-center text-3xl font-black text-white px-6 transition-all duration-500 text-stroke ${
                i < revealedCount ? 'animate-scaleIn' : 'opacity-0 scale-75'
              }`}
              style={{
                backgroundColor: i < revealedCount ? ANSWER_COLORS[i % ANSWER_COLORS.length].bg : '#27272a',
              }}
            >
              {i < revealedCount ? opt : '?'}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const BAR_STYLES = generateBarStyles(20);

function AudioBars() {
  return (
    <div className="flex items-center gap-1 h-32">
      {BAR_STYLES.map((style, i) => (
        <div
          key={i}
          className="w-3 bg-neon-green rounded-full animate-pulse"
          style={style}
        />
      ))}
    </div>
  );
}
