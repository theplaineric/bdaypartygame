'use client';

import { useEffect, useState } from 'react';
import { GameProvider, useGame } from '@/components/GameProvider';
import { ConnectionStatus } from '@/components/ConnectionStatus';
import { ANSWER_COLORS } from '@/lib/constants';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTimer } from '@/hooks/useTimer';
import { PlayerFlashbang } from '@/components/FlashbangJumpscare';

function getInitialPin() {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('pin')?.replace(/\D/g, '').slice(0, 6) ?? '';
}

function PlayerContent() {
  const { state, send, status, rejectionReason, clearRejection, playerId } = useGame();
  const [pin, setPin] = useState(getInitialPin);
  const [nickname, setNickname] = useState('');
  const [pinEntered, setPinEntered] = useState(() => getInitialPin().length === 6);
  const [answeredQuestionId, setAnsweredQuestionId] = useState<string | null>(null);
  const [selectedMultiState, setSelectedMultiState] = useState<{ questionId: string | null; values: number[] }>({
    questionId: null,
    values: [],
  });
  const [blindHiddenQuestionId, setBlindHiddenQuestionId] = useState<string | null>(null);
  const [sabotageVotedRound, setSabotageVotedRound] = useState<number | null>(null);
  const [flashReadyQuestionId, setFlashReadyQuestionId] = useState<string | null>(null);

  useScreenWakeLock();

  const currentQId = state.currentQuestion?.id ?? null;
  const isJoined = Boolean(playerId);
  const answered = currentQId !== null && answeredQuestionId === currentQId;
  const selectedMulti = selectedMultiState.questionId === currentQId ? selectedMultiState.values : [];
  const isBlindRound = state.currentQuestion?.chaos === 'blind-round' && state.phase === 'answering';
  const blindHidden = isBlindRound && blindHiddenQuestionId === currentQId;
  const sabotageVoted = state.phase === 'sabotage-vote' && sabotageVotedRound === state.currentQuestionIndex;
  const playerFlashTrigger =
    state.currentQuestion?.id === 'q14' &&
    state.phase === 'answering' &&
    flashReadyQuestionId === currentQId;

  const timer = useTimer(state.questionStartTime, state.currentQuestion?.timeLimit);

  const handleJoin = () => {
    if (!nickname.trim() || !pin.trim()) return;
    clearRejection();
    send({ type: 'player:join', nickname: nickname.trim(), pin: pin.trim() });
  };

  const handleAnswer = (answer: string | number) => {
    if (answered || !state.currentQuestion) return;
    send({ type: 'player:answer', questionId: state.currentQuestion.id, answer });
    setAnsweredQuestionId(state.currentQuestion.id);
  };

  // Blind round: hide options after 3 seconds
  useEffect(() => {
    if (!isBlindRound || !currentQId) return;
    const questionId = currentQId;
    const t = setTimeout(() => setBlindHiddenQuestionId(questionId), 3000);
    return () => clearTimeout(t);
  }, [currentQId, isBlindRound]);

  // Player flashbang for Q14 (mewing) — triggers ~5s after question starts
  useEffect(() => {
    if (state.currentQuestion?.id !== 'q14' || state.phase !== 'answering' || !currentQId) return;
    const questionId = currentQId;
    const t = setTimeout(() => setFlashReadyQuestionId(questionId), 5000);
    return () => clearTimeout(t);
  }, [currentQId, state.currentQuestion?.id, state.phase]);

  // PIN entry
  if (!pinEntered) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-8">
        <ConnectionStatus status={status} />
        <h1 className="text-3xl font-black mb-2">GET IN LOSER 🧠</h1>
        <p className="text-zinc-400 mb-6">enter the game PIN from the big screen</p>
        <input
          type="text"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onKeyDown={(e) => e.key === 'Enter' && pin.length === 6 && setPinEntered(true)}
          placeholder="000000"
          maxLength={6}
          className="w-full max-w-xs h-16 px-4 rounded-xl bg-zinc-800 text-white text-3xl font-black text-center tracking-[0.5em] outline-none focus:ring-2 focus:ring-neon-pink"
          autoFocus
        />
        <button
          onClick={() => setPinEntered(true)}
          disabled={pin.length !== 6}
          className="mt-4 w-full max-w-xs h-14 rounded-xl bg-neon-blue text-black font-black text-xl disabled:opacity-50 disabled:scale-100 hover:scale-105 active:scale-95 transition-transform"
        >
          NEXT →
        </button>
      </div>
    );
  }

  // Nickname entry
  if (!isJoined) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-8">
        <ConnectionStatus status={status} />
        <h1 className="text-3xl font-black mb-8">WHATS YOUR NAME 🧠</h1>
        {rejectionReason && (
          <p className="text-red-400 font-bold mb-4 animate-shake">{rejectionReason}</p>
        )}
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
          placeholder="drop ur name (emojis allowed 💀)"
          maxLength={20}
          className="w-full max-w-xs h-14 px-4 rounded-xl bg-zinc-800 text-white text-xl font-bold text-center outline-none focus:ring-2 focus:ring-neon-pink"
          autoFocus
        />
        <button
          onClick={handleJoin}
          disabled={!nickname.trim()}
          className="mt-4 w-full max-w-xs h-14 rounded-xl bg-neon-pink text-white font-black text-xl disabled:opacity-50 disabled:scale-100 hover:scale-105 active:scale-95 transition-transform"
        >
          LOCK IN ⛓️
        </button>
      </div>
    );
  }

  // Waiting in lobby
  if (state.phase === 'lobby') {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <ConnectionStatus status={status} />
        <div className="text-6xl mb-6 animate-float">🧠</div>
        <h2 className="text-2xl font-bold">locked in ⛓️</h2>
        <p className="text-zinc-400 mt-2">waiting for host to cook... 🧑‍🍳</p>
      </div>
    );
  }

  // Get ready
  if (state.phase === 'get-ready') {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <p className="text-zinc-400 text-lg">Question {state.currentQuestionIndex + 1} / {state.totalQuestions}</p>
        <h2 className="text-5xl font-black mt-4 animate-pulse">oh its about to get crazy 👀</h2>
        {state.activeChaos && (
          <p className="text-2xl text-chaos-gold font-bold mt-4">⚡ CHAOS MODE ⚡</p>
        )}
      </div>
    );
  }

  // Answering
  if ((state.phase === 'question' || state.phase === 'answering') && !answered) {
    const q = state.currentQuestion;
    if (!q) return null;

    // Q14 (mewing): show "look at the screen" instead of answers until flashbang fires
    if (q.id === 'q14' && !playerFlashTrigger) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-4">
          <div className="text-6xl mb-4">👀</div>
          <h2 className="text-3xl font-black text-center">LOOK AT THE BIG SCREEN</h2>
          <p className="text-zinc-400 mt-2">answers are being revealed...</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full p-4">
        {/* Flashbang on player phone for Q14 */}
        <PlayerFlashbang trigger={playerFlashTrigger} />
        {/* Timer bar */}
        <div className="h-2 rounded-full bg-zinc-800 mb-4 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-100"
            style={{
              width: `${timer.percent}%`,
              backgroundColor: timer.isUrgent ? '#FF4655' : '#34D399',
            }}
          />
        </div>

        {/* Answer buttons */}
        <div
          className="flex-1 grid gap-3"
          style={{
            gridTemplateColumns: q.options && q.options.length <= 2 ? '1fr' : '1fr 1fr',
            gridTemplateRows: q.options && q.options.length <= 2 ? '1fr 1fr' : '1fr 1fr',
          }}
        >
          {q.options?.map((opt, i) => {
            const isSelected = selectedMulti.includes(i);
            return (
              <button
                key={i}
                onClick={() => {
                  if (q.multiSelect) {
                    setSelectedMultiState((prev) => {
                      const previousValues = prev.questionId === currentQId ? prev.values : [];
                      return {
                        questionId: currentQId,
                        values: previousValues.includes(i)
                          ? previousValues.filter((x) => x !== i)
                          : [...previousValues, i],
                      };
                    });
                  } else {
                    handleAnswer(i);
                  }
                }}
                className={`rounded-2xl text-white font-bold text-lg flex flex-col items-center justify-center active:scale-95 transition-transform p-3 gap-1 ${
                  q.multiSelect && isSelected ? 'ring-4 ring-white scale-95' : ''
                }`}
                style={{ backgroundColor: ANSWER_COLORS[i % ANSWER_COLORS.length].bg }}
              >
                {q.optionImages?.[i] && !blindHidden && (
                  <img src={q.optionImages[i]} alt={opt} className="h-16 w-16 object-cover rounded-lg" />
                )}
                {blindHidden ? '???' : opt}
                {q.multiSelect && isSelected && <span className="text-2xl">✓</span>}
              </button>
            );
          })}
          {q.multiSelect && selectedMulti.length > 0 && (
            <button
              onClick={() => handleAnswer(selectedMulti.join(','))}
              className="col-span-2 px-8 py-4 bg-neon-pink rounded-xl font-bold text-xl active:scale-95 transition-transform animate-pulse"
            >
              LOCK IN ({selectedMulti.length} selected) ⛓️
            </button>
          )}
          {q.answerMode === 'slider' && (
            <div className="col-span-2 flex flex-col items-center justify-center gap-4">
              <input
                type="range"
                min={q.min}
                max={q.max}
                defaultValue={Math.round(((q.min ?? 0) + (q.max ?? 100)) / 2)}
                className="w-full h-3 accent-neon-pink"
                id="slider-input"
              />
              <button
                onClick={() => {
                  const el = document.getElementById('slider-input') as HTMLInputElement;
                  handleAnswer(Number(el.value));
                }}
                className="px-8 py-4 bg-neon-pink rounded-xl font-bold text-xl"
              >
                LOCK IN
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Answered, waiting for reveal
  if (answered && (state.phase === 'answering' || state.phase === 'question')) {
    return (
      <div className="flex flex-col items-center justify-center h-full">
        <div className="text-6xl mb-4 animate-float">⏳</div>
        <p className="text-xl font-bold">LOCKED IN ⛓️</p>
        <p className="text-zinc-400 mt-2">no turning back bestie...</p>
      </div>
    );
  }

  if (state.phase === 'sabotage-vote') {
    if (state.sabotageResultNickname) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-4">
          <h2 className="text-3xl font-black">🔪 SABOTAGED 🔪</h2>
          <p className="text-4xl font-black text-neon-pink mt-4 animate-zoomPunch">{state.sabotageResultNickname} 💀</p>
        </div>
      );
    }
    if (sabotageVoted) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-4">
          <div className="text-6xl animate-float">🔪</div>
          <p className="text-xl font-bold mt-4">Vote submitted...</p>
          <p className="text-zinc-400 mt-2">waiting for others 👀</p>
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center h-full p-4 gap-3">
        <h2 className="text-3xl font-black">🔪 SABOTAGE 🔪</h2>
        <p className="text-zinc-400 mb-4">Vote to HALVE someone&apos;s points 💀</p>
        <div className="w-full max-w-xs flex flex-col gap-3">
          {state.players.filter(p => p.id !== playerId).map((p) => (
            <button
              key={p.id}
              onClick={() => {
                send({ type: 'sabotage:vote', targetId: p.id });
                setSabotageVotedRound(state.currentQuestionIndex);
              }}
              className="w-full py-4 rounded-xl bg-neon-pink text-white font-bold text-xl active:scale-95 transition-transform"
            >
              {p.nickname}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Reveal / Result
  if (state.phase === 'reveal') {
    const result = state.lastPlayerResult;
    const timedOut = !answered;
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        {timedOut ? (
          <>
            <div className="text-7xl mb-4">⏰</div>
            <h2 className="text-3xl font-black">TOO SLOW BESTIE 💀</h2>
            <p className="text-zinc-400 mt-2">+0 points</p>
          </>
        ) : result ? (
          <>
            <div className="text-7xl mb-4">{result.correct ? '✅' : '❌'}</div>
            <h2 className="text-3xl font-black">{result.correct ? 'W RIZZ 🔥' : 'EMOTIONAL DAMAGE 💀'}</h2>
            <p className="text-5xl font-black text-neon-green mt-4 animate-scoreFloat">+{result.points}</p>
            {result.streak >= 2 && (
              <p className="text-xl text-neon-yellow mt-2">🔥 {result.streak} streak!</p>
            )}
            <p className="text-zinc-400 mt-4">Rank: #{result.rank} of {result.totalPlayers}</p>
          </>
        ) : (
          <>
            <div className="text-6xl animate-float">⏳</div>
            <p className="text-xl font-bold mt-4">calculating aura... 🧠</p>
          </>
        )}
      </div>
    );
  }

  // Leaderboard
  if (state.phase === 'leaderboard') {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        <h2 className="text-2xl font-black mb-6">AURA RANKINGS</h2>
        <p className="text-zinc-400">peep the big screen 📺</p>
      </div>
    );
  }

  // Podium
  if (state.phase === 'podium') {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        <h2 className="text-3xl font-black animate-neonGlow">🏆 GG NO RE 🏆💀 🏆</h2>
        <p className="text-zinc-400 mt-4">check the screen for final aura rankings 💀</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full">
      <p className="text-zinc-400">vibing... 🧠</p>
    </div>
  );
}

export default function PlayPage() {
  const [roomId] = useState('brainrot-kahoot');

  return (
    <GameProvider roomId={roomId} role="player">
      <PlayerContent />
    </GameProvider>
  );
}
