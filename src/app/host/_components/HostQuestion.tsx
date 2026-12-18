'use client';

import { useEffect, useRef } from 'react';
import type { ClientQuestion, HostRendererType } from '@/lib/types';
import { VARIANT_RENDERER } from '@/lib/types';
import { MediaQuestion } from './renderers/MediaQuestion';
import { TimedRevealQuestion } from './renderers/TimedRevealQuestion';
import { VoteQuestion } from './renderers/VoteQuestion';
import { RangeQuestion } from './renderers/RangeQuestion';

const RENDERERS: Record<HostRendererType, React.ComponentType<{ question: ClientQuestion; onFlashbangChange?: (active: boolean) => void }>> = {
  media: MediaQuestion,
  'timed-reveal': TimedRevealQuestion,
  vote: VoteQuestion,
  range: RangeQuestion,
};

interface Props {
  question: ClientQuestion;
  answeredCount?: number;
  totalPlayers: number;
  startTime?: number;
  timeLimit?: number;
  onFlashbangChange?: (active: boolean) => void;
}

export function HostQuestion({ question, answeredCount, totalPlayers, startTime, timeLimit, onFlashbangChange }: Props) {
  const rendererType = VARIANT_RENDERER[question.variant];
  const Renderer = RENDERERS[rendererType];
  const kahootAudioRef = useRef<HTMLAudioElement | null>(null);
  const kahootTriggered = useRef(false);

  // Play Kahoot timer music at 10 seconds remaining (non-chaos, non-custom-audio questions only)
  useEffect(() => {
    if (!startTime || !timeLimit || question.chaos || question.audioUrl) return;
    kahootTriggered.current = false;

    const interval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      const remaining = timeLimit - elapsed;

      if (remaining <= 10 && !kahootTriggered.current) {
        kahootTriggered.current = true;
        const audio = new Audio('/audio/kahoot-timer.mp3');
        audio.currentTime = 0; // full 14s plays, 10s mark = timer hits 0
        audio.volume = 0.8;
        audio.play().catch(() => {});
        kahootAudioRef.current = audio;
      }
    }, 200);

    return () => {
      clearInterval(interval);
      // Don't pause — let the last 4s of the track play into the reveal phase
    };
  }, [startTime, timeLimit, question.chaos, question.audioUrl]);

  return (
    <div className="relative h-full">
      {/* Audio handled by persistent QuestionAudio in host page */}
      <Renderer question={question} onFlashbangChange={onFlashbangChange} />

      {/* Answer counter overlay */}
      {answeredCount !== undefined && (
        <div className="absolute bottom-6 right-6 bg-zinc-800/80 backdrop-blur px-4 py-2 rounded-full text-lg font-bold">
          {answeredCount} / {totalPlayers} answered
        </div>
      )}
    </div>
  );
}
