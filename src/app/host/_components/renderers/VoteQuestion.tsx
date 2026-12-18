'use client';

import type { ClientQuestion } from '@/lib/types';

interface Props {
  question: ClientQuestion;
}

export function VoteQuestion({ question }: Props) {
  const isHotTake = question.variant === 'hot-take-meter';
  const isWouldTheyRather = question.variant === 'would-they-rather';

  return (
    <div className="flex flex-col items-center justify-center h-full p-8 gap-8">
      {/* Vote icon */}
      <div className="text-8xl animate-float">
        {isHotTake ? '🔥' : isWouldTheyRather ? '🤔' : '👀'}
      </div>

      {/* Prompt */}
      <h2 className="text-5xl font-black text-center max-w-4xl leading-tight text-stroke">
        {question.prompt}
      </h2>

      {/* Vote options */}
      {question.options && (
        <div
          className={`flex ${
            question.options.length <= 2 ? 'gap-8' : 'flex-wrap justify-center gap-4'
          } mt-4`}
        >
          {question.options.map((opt, i) => (
            <div
              key={i}
              className={`${
                question.options!.length <= 2
                  ? 'px-12 py-8 text-3xl min-w-[200px]'
                  : 'px-8 py-4 text-xl'
              } rounded-2xl bg-zinc-800 font-bold text-center border-2 border-neon-pink`}
            >
              {opt}
            </div>
          ))}
        </div>
      )}

      <p className="text-zinc-500 text-xl">VOTE NOW 🗳️💀</p>
    </div>
  );
}
