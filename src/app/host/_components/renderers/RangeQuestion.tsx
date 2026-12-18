'use client';

import type { ClientQuestion } from '@/lib/types';

interface Props {
  question: ClientQuestion;
}

export function RangeQuestion({ question }: Props) {
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 gap-8">
      {/* Media if present */}
      {question.mediaUrl && (
        <img
          src={question.mediaUrl}
          alt=""
          className="max-h-[35vh] rounded-2xl object-contain"
        />
      )}

      {/* Prompt */}
      <h2 className="text-4xl font-black text-center max-w-4xl text-stroke">
        {question.prompt}
      </h2>

      {/* Range visual */}
      <div className="w-full max-w-2xl">
        <div className="flex justify-between text-zinc-400 text-lg mb-2">
          <span>
            {question.min?.toLocaleString()} {question.unit}
          </span>
          <span>
            {question.max?.toLocaleString()} {question.unit}
          </span>
        </div>
        <div className="h-4 bg-zinc-800 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-neon-green to-neon-pink w-0 rounded-full" />
        </div>
      </div>

      <p className="text-zinc-500 text-xl">SLIDE TO GUESS 📊🔥</p>
    </div>
  );
}
