'use client';

import { useState, useEffect } from 'react';
import type { ClientQuestion } from '@/lib/types';
import { ANSWER_COLORS } from '@/lib/constants';
import { FlashbangJumpscare } from '@/components/FlashbangJumpscare';

interface Props {
  question: ClientQuestion;
}

// The ONE question that gets the slow reveal + flashbang
const FLASHBANG_QUESTION_ID = '__none__'; // flashbang is in TimedRevealQuestion for q14

export function MediaQuestion({ question }: Props) {
  const isZoom = question.variant === 'zoom-enhance';
  const isReverse = question.variant === 'reverse-gif';
  const isSlowReveal = question.id === FLASHBANG_QUESTION_ID;

  const [revealedCount, setRevealedCount] = useState(isSlowReveal ? 0 : 999);
  const [flashbangNow, setFlashbangNow] = useState(false);

  useEffect(() => {
    if (!isSlowReveal || !question.options) return;

    const totalOptions = question.options.length;
    const timers: ReturnType<typeof setTimeout>[] = [];

    // Reveal options one by one, 2s apart
    for (let i = 0; i < totalOptions; i++) {
      if (i === 2) {
        // Right before the correct answer (index 2) — FLASHBANG
        timers.push(setTimeout(() => setFlashbangNow(true), i * 2000));
        // After flashbang (4.5s), reveal the correct answer + remaining
        timers.push(setTimeout(() => {
          setFlashbangNow(false);
          setRevealedCount(totalOptions);
        }, i * 2000 + 4500));
      } else if (i < 2) {
        timers.push(setTimeout(() => setRevealedCount(i + 1), i * 2000));
      }
    }

    return () => timers.forEach(clearTimeout);
  }, [isSlowReveal, question.options]);

  return (
    <div className="flex flex-col items-center justify-center h-full p-8 gap-6">
      {/* Flashbang */}
      <FlashbangJumpscare trigger={flashbangNow} />

      {/* Audio handled by persistent QuestionAudio in host page */}
      {question.mediaUrl && question.mediaType === 'video' && (
        <div className="relative max-h-[45vh] overflow-hidden rounded-2xl">
          <video
            src={question.mediaUrl}
            autoPlay
            loop
            muted={false}
            playsInline
            className="max-h-[45vh] object-contain"
          />
        </div>
      )}
      {question.mediaUrl && question.mediaType !== 'video' && question.mediaType !== 'audio' && (
        <div className="relative max-h-[45vh] overflow-hidden rounded-2xl deep-fried">
          <img
            src={question.mediaUrl}
            alt=""
            className={`max-h-[45vh] object-contain transition-transform duration-[10s] ${
              isZoom ? 'scale-[3] hover:scale-100' : ''
            }`}
            style={
              isZoom
                ? { animation: 'zoomOut 10s ease-out forwards' }
                : isReverse
                ? { transform: 'scaleX(-1)' }
                : undefined
            }
          />
        </div>
      )}

      {/* Prompt */}
      <h2 className="text-4xl font-black text-center max-w-4xl leading-tight text-stroke">
        {question.prompt}
      </h2>

      {/* Answer options grid — slow reveal for flashbang question */}
      {question.options && (
        <div className="grid grid-cols-2 gap-4 w-full max-w-4xl mt-4">
          {question.options.map((opt, i) => (
            <div
              key={i}
              className={`rounded-2xl flex flex-col items-center justify-center text-3xl font-black text-white px-6 py-5 overflow-hidden transition-all duration-500 text-stroke ${
                i < revealedCount ? 'animate-scaleIn' : 'opacity-0 scale-75'
              }`}
              style={{
                backgroundColor: i < revealedCount ? ANSWER_COLORS[i % ANSWER_COLORS.length].bg : '#27272a',
                minHeight: question.optionImages ? '180px' : '120px',
              }}
            >
              {i < revealedCount && (
                <>
                  {question.optionImages?.[i] && (
                    <img
                      src={question.optionImages[i]}
                      alt={opt}
                      className="h-24 w-24 object-cover rounded-lg mb-2"
                    />
                  )}
                  <span>{opt}</span>
                </>
              )}
              {i >= revealedCount && (
                <span className="text-zinc-600 text-3xl">?</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
