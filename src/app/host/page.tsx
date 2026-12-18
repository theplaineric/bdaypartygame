'use client';

import { useState, useEffect, useRef } from 'react';
import { GameProvider, useGame } from '@/components/GameProvider';
import { ConnectionStatus } from '@/components/ConnectionStatus';
import { HostLobby } from './_components/HostLobby';
import { HostQuestion } from './_components/HostQuestion';
import { SubwaySurfers } from '@/components/SubwaySurfers';
import { ChaosGifFlash, CorrectRevealGif, MusicVibeGifs, SIDE_GIF } from '@/components/ChaosGifFlash';

function stopAudio(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.pause();
  audio.src = '';
}

// Persistent chaos music — plays Megalovania across the entire chaos section
// Sticky: once started, keeps playing until a question WITHOUT chaos appears
function ChaosMusic({ currentChaos, phase, muted }: { currentChaos?: string; phase: string; muted: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (currentChaos && !audioRef.current) {
      const audio = new Audio('/audio/chaos-music.mp3');
      audio.loop = true;
      audio.volume = 0.6;
      audio.play().catch(() => {});
      audioRef.current = audio;
    }
    if (phase === 'get-ready' && !currentChaos && audioRef.current) {
      stopAudio(audioRef.current);
      audioRef.current = null;
    }
  }, [currentChaos, phase]);

  // Mute/unmute based on flashbang
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : 0.6;
    }
  }, [muted]);

  useEffect(() => () => {
    stopAudio(audioRef.current);
    audioRef.current = null;
  }, []);

  return null;
}

// Persistent question audio — keeps playing across phase transitions, gets louder on reveal
function QuestionAudio({ audioUrl, audioStartAt, phase }: { audioUrl?: string; audioStartAt?: number; phase: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastUrl = useRef<string | null>(null);

  useEffect(() => {
    if (audioUrl && audioUrl !== lastUrl.current) {
      // New audio — stop old, start new
      if (audioRef.current) {
        stopAudio(audioRef.current);
        audioRef.current = null;
      }
      lastUrl.current = audioUrl;
      const audio = new Audio(audioUrl);
      if (audioStartAt) audio.currentTime = audioStartAt;
      audio.volume = 0.6;
      audio.play().catch(() => {});
      audioRef.current = audio;
    } else if (!audioUrl && audioRef.current) {
      stopAudio(audioRef.current);
      audioRef.current = null;
      lastUrl.current = null;
    }
  }, [audioUrl, audioStartAt]);

  // Stop on reveal (timer's up = song stops)
  useEffect(() => {
    if (phase === 'reveal' && audioRef.current) {
      stopAudio(audioRef.current);
      audioRef.current = null;
      lastUrl.current = null;
    }
  }, [phase]);

  // Clean up on get-ready for next question
  useEffect(() => {
    if (phase === 'get-ready' && audioRef.current) {
      stopAudio(audioRef.current);
      audioRef.current = null;
      lastUrl.current = null;
    }
  }, [phase]);

  useEffect(() => () => {
    stopAudio(audioRef.current);
    audioRef.current = null;
    lastUrl.current = null;
  }, []);

  return null;
}

const BUTTON_SOUNDS = ['/audio/vine-boom.mp3', '/audio/anime-wow.mp3', '/audio/surprised.mp3', '/audio/aye-yo-wtf.mp3', '/audio/what-the-hell.mp3'];
let soundIdx = 0;
function playButtonSound() {
  new Audio(BUTTON_SOUNDS[soundIdx++ % BUTTON_SOUNDS.length]).play().catch(() => {});
}

function HostContent() {
  const { state, send, status } = useGame();

  const [flashbangActive, setFlashbangActive] = useState(false);

  return (
    <div className="h-full w-full bg-black text-white overflow-hidden">
      <ConnectionStatus status={status} />
      <SubwaySurfers />
      {/* Persistent question audio — survives phase transitions, louder on reveal */}
      <QuestionAudio audioUrl={state.currentQuestion?.audioUrl} audioStartAt={state.currentQuestion?.audioStartAt} phase={state.phase} />
      {/* Persistent Megalovania for entire chaos section */}
      <ChaosMusic currentChaos={state.currentQuestion?.chaos ?? state.activeChaos} phase={state.phase} muted={flashbangActive} />
      {/* Chaos GIFs flash during chaos round questions */}
      <ChaosGifFlash active={!!state.currentQuestion?.chaos && (state.phase === 'question' || state.phase === 'answering')} />
      {/* Correct answer celebration GIF on reveals */}
      <CorrectRevealGif visible={state.phase === 'reveal'} />
      {/* Music vibe GIFs when audio is playing on normal rounds */}
      <MusicVibeGifs active={!!state.currentQuestion?.audioUrl && !state.currentQuestion?.chaos && (state.phase === 'question' || state.phase === 'answering')} />
      {/* Side GIF on question screen during normal rounds */}
      {!state.currentQuestion?.chaos && (state.phase === 'question' || state.phase === 'answering') && (
        <div className="fixed bottom-8 left-8 z-20 pointer-events-none" style={{ transform: 'rotate(3deg)' }}>
          <img src={SIDE_GIF} alt="" className="h-56 rounded-xl opacity-80" />
        </div>
      )}
      {state.phase === 'lobby' && <HostLobby />}
      {state.phase === 'get-ready' && (
        <div className="flex flex-col items-center justify-center h-full">
          <p className="text-2xl text-zinc-400">Question {state.currentQuestionIndex + 1} of {state.totalQuestions}</p>
          <h2 className="text-6xl font-black mt-4 animate-pulse">BRACE YOURSELF 👀</h2>
          {state.activeChaos && (
            <p className="text-3xl font-black text-chaos-gold mt-6 animate-chaosEntry">
              ⚡ CHAOS MODE ACTIVATED 💀 ⚡
            </p>
          )}
        </div>
      )}
      {state.phase === 'sabotage-vote' && (
        <div className="flex flex-col items-center justify-center h-full p-8">
          <h2 className="text-5xl font-black animate-screenShake text-stroke">🔪 SABOTAGE VOTE 🔪</h2>
          <p className="text-2xl text-zinc-400 mt-6">Players are voting to DESTROY someone&apos;s score... 💀</p>
          {state.sabotageResultNickname && (
            <p className="text-4xl font-black text-neon-pink mt-8 animate-zoomPunch">{state.sabotageResultNickname} GOT SABOTAGED 💀</p>
          )}
        </div>
      )}
      {(state.phase === 'question' || state.phase === 'answering') && state.currentQuestion && (
        <HostQuestion
          question={state.currentQuestion}
          answeredCount={state.answeredCount}
          totalPlayers={state.players.length}
          startTime={state.questionStartTime}
          timeLimit={state.currentQuestion.timeLimit}
          onFlashbangChange={setFlashbangActive}
        />
      )}
      {state.phase === 'reveal' && (
        <div className="flex flex-col items-center justify-center h-full p-8">
          {/* Delay GIF overlay before showing results */}
          <RevealDelayOverlay key={state.currentQuestion?.id ?? 'no-question'} question={state.currentQuestion} />
          {/* Staggered reveal audio */}
          <RevealAudio sounds={state.currentQuestion?.revealAudio} />
          <h2 className="text-5xl font-black mb-8 text-stroke">THE VERDICT 🗿</h2>
          {state.revealData && (
            <>
              <p className="text-5xl text-neon-green mb-6 font-black text-stroke animate-zoomPunch">
                {typeof state.revealData.correctAnswer === 'number' && state.currentQuestion?.options
                  ? state.currentQuestion.options[state.revealData.correctAnswer]
                  : state.revealData.correctAnswer}
              </p>
              <p className="text-zinc-400">
                {state.revealData.totalAnswered} / {state.revealData.totalPlayers} answered
              </p>
              {state.revealData.fastestCorrect && (
                <p className="text-neon-yellow mt-2">⚡ Fastest: {state.revealData.fastestCorrect}</p>
              )}
            </>
          )}
          {state.currentQuestionIndex < state.totalQuestions - 1 ? (
            <button
              onClick={() => { playButtonSound(); send({ type: 'host:show-leaderboard' }); }}
              className="mt-8 px-8 py-4 bg-neon-purple rounded-xl font-bold text-xl hover:scale-105 transition-transform"
            >
              AURA CHECK →
            </button>
          ) : (
            <button
              onClick={() => { playButtonSound(); send({ type: 'host:show-podium' }); }}
              className="mt-8 px-8 py-4 bg-neon-yellow text-black rounded-xl font-black text-xl hover:scale-105 transition-transform animate-pulse"
            >
              🏆 FINAL RESULTS 🏆
            </button>
          )}
        </div>
      )}
      {state.phase === 'leaderboard' && (
        <div className="flex flex-col items-center justify-center h-full p-8">
          <h2 className="text-4xl font-black mb-8">AURA RANKINGS 👑</h2>
          <div className="w-full max-w-lg space-y-3">
            {state.leaderboard.map((entry, i) => (
              <div
                key={entry.playerId}
                className="flex items-center justify-between px-6 py-4 rounded-xl text-xl font-bold animate-slideUp"
                style={{
                  backgroundColor: i === 0 ? '#FFD60A20' : i === 1 ? '#C0C0C020' : i === 2 ? '#CD7F3220' : '#ffffff10',
                  animationDelay: `${i * 0.15}s`,
                  animationFillMode: 'both',
                }}
              >
                <span className="flex items-center gap-3">
                  <span className="text-2xl">{i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${entry.rank}`}</span>
                  <span>{entry.nickname}</span>
                  {entry.streak >= 3 && <span className="text-sm">🔥{entry.streak}</span>}
                </span>
                <span className="text-neon-green">{entry.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
          <button
            onClick={() => { playButtonSound(); send({ type: 'host:next' }); }}
            className="mt-8 px-8 py-4 bg-neon-pink rounded-xl font-bold text-xl hover:scale-105 transition-transform"
          >
            NEXT ONE →
          </button>
        </div>
      )}
      {state.phase === 'podium' && (
        <div className="flex flex-col items-center justify-center h-full p-8 relative overflow-hidden">
          {/* Jumpscare before podium */}
          <PodiumJumpscare />
          {/* Confetti */}
          <Confetti />
          <h2 className="text-5xl font-black mb-12 animate-neonGlow text-stroke">🏆 FINAL AURA CHECK 💀🔥 🏆</h2>
          <div className="flex items-end gap-8">
            {/* 3rd place — reveals at 2s */}
            {state.leaderboard[2] && (
              <div className="flex flex-col items-center animate-slideUp" style={{ animationDelay: '2s', animationFillMode: 'both' }}>
                <p className="text-2xl font-bold mb-2">{state.leaderboard[2].nickname}</p>
                <div className="w-36 h-32 bg-gradient-to-t from-amber-900/40 to-zinc-800 rounded-t-xl flex items-center justify-center text-5xl border-2 border-amber-700/50">🥉</div>
                <p className="text-xl mt-2 text-zinc-400">{state.leaderboard[2].score.toLocaleString()}</p>
              </div>
            )}
            {/* 1st place — reveals at 6s with screen shake */}
            {state.leaderboard[0] && (
              <div className="flex flex-col items-center animate-slideUp" style={{ animationDelay: '6s', animationFillMode: 'both' }}>
                <p className="text-4xl font-black mb-2 text-neon-yellow text-stroke animate-neonGlow" style={{ animationDelay: '6.5s', animationFillMode: 'both' }}>{state.leaderboard[0].nickname}</p>
                <div className="w-44 h-60 bg-gradient-to-t from-yellow-500/30 to-yellow-900/10 rounded-t-xl flex items-center justify-center text-7xl border-2 border-neon-yellow shadow-lg shadow-neon-yellow/30">👑</div>
                <p className="text-3xl font-black mt-2 text-neon-yellow">{state.leaderboard[0].score.toLocaleString()}</p>
              </div>
            )}
            {/* 2nd place — reveals at 4s */}
            {state.leaderboard[1] && (
              <div className="flex flex-col items-center animate-slideUp" style={{ animationDelay: '4s', animationFillMode: 'both' }}>
                <p className="text-2xl font-bold mb-2">{state.leaderboard[1].nickname}</p>
                <div className="w-36 h-44 bg-gradient-to-t from-zinc-500/30 to-zinc-800 rounded-t-xl flex items-center justify-center text-5xl border-2 border-zinc-500/50">🥈</div>
                <p className="text-xl mt-2 text-zinc-300">{state.leaderboard[1].score.toLocaleString()}</p>
              </div>
            )}
          </div>
          {/* Screen shake on #1 reveal */}
          <PodiumShake />
          {/* Restart button — appears after podium reveals */}
          <button
            onClick={() => { send({ type: 'host:restart' as never }); window.location.reload(); }}
            className="mt-8 px-10 py-4 bg-neon-pink rounded-xl font-black text-xl hover:scale-105 active:scale-95 transition-transform animate-slideUp"
            style={{ animationDelay: '12s', animationFillMode: 'both' }}
          >
            PLAY AGAIN 🔄
          </button>
        </div>
      )}
    </div>
  );
}

const CONFETTI_COLORS = ['#F6287D', '#00CAFF', '#2CFF05', '#FFD500', '#FF3C00', '#B915CC', '#FBBF24'];
const CONFETTI_PIECES = Array.from({ length: 50 }, (_, i) => ({
  left: `${(i * 17 + 7) % 100}%`,
  delay: `${(i * 0.13) % 3}s`,
  duration: `${2 + (i % 3)}s`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: 6 + (i % 8),
}));

function Confetti() {
  return (
    <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
      {CONFETTI_PIECES.map((p, i) => (
        <div
          key={i}
          className="absolute top-0 animate-confetti"
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            width: p.size,
            height: p.size * 1.5,
            backgroundColor: p.color,
            borderRadius: '2px',
            transform: `rotate(${(i * 37) % 360}deg)`,
          }}
        />
      ))}
    </div>
  );
}

function PodiumJumpscare() {
  const [visible, setVisible] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setVisible(false);
      // Start podium music after jumpscare ends
      const audio = new Audio('/audio/podium.mp3');
      audio.loop = true;
      audio.play().catch(() => {});
      audioRef.current = audio;
    }, 4000);
    return () => {
      clearTimeout(t);
      stopAudio(audioRef.current);
      audioRef.current = null;
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black">
      <video
        src="/videos/jumpscare.mp4"
        autoPlay
        playsInline
        className="w-full h-full object-cover"
        ref={(el) => {
          if (el) el.currentTime = 2; // start at 2s into the 8s clip = 1:04 of original
        }}
      />
    </div>
  );
}

function PodiumShake() {
  const [shake, setShake] = useState(false);

  useEffect(() => {
    // Screen shake when #1 reveals at 6s
    let resetTimeout: ReturnType<typeof setTimeout> | null = null;
    const t = setTimeout(() => {
      setShake(true);
      new Audio('/audio/vine-boom.mp3').play().catch(() => {});
      resetTimeout = setTimeout(() => setShake(false), 500);
    }, 6000);
    return () => {
      clearTimeout(t);
      if (resetTimeout) clearTimeout(resetTimeout);
    };
  }, []);

  if (!shake) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-10 animate-screenShake" />
  );
}

function RevealDelayOverlay({ question }: { question?: import('@/lib/types').ClientQuestion }) {
  const hasDelay = !!question?.revealDelayGif && !!question?.revealDelayMs;
  const [visible, setVisible] = useState(hasDelay);

  useEffect(() => {
    if (!question?.revealDelayGif || !question.revealDelayMs) {
      return;
    }

    // Play sounds at specified delays
    const timers: ReturnType<typeof setTimeout>[] = [];
    question.revealDelaySounds?.forEach(({ src, delayMs, startAt }) => {
      timers.push(setTimeout(() => {
        const a = new Audio(src);
        if (startAt) a.currentTime = startAt;
        a.play().catch(() => {});
      }, delayMs));
    });

    // Hide after delay
    timers.push(setTimeout(() => setVisible(false), question.revealDelayMs));

    return () => timers.forEach(clearTimeout);
  }, [question]);

  if (!visible || !question?.revealDelayGif) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center">
      <img
        src={question.revealDelayGif}
        alt=""
        className="max-h-[50vh] max-w-[70vw] object-contain rounded-2xl"
      />
      <p className="text-zinc-500 mt-6 text-lg animate-pulse">calculating results...</p>
    </div>
  );
}

const VINE_BOOM_GIFS = [
  'https://media3.giphy.com/media/18gEqArCQNlo5zowZn/giphy.gif',
  'https://media.giphy.com/media/eC9XEJUZHlD99uM7Tu/giphy.gif',
];

function RevealAudio({ sounds }: { sounds?: string[] }) {
  const [vineBoomGif, setVineBoomGif] = useState<string | null>(null);

  useEffect(() => {
    if (!sounds || sounds.length === 0) return;
    const timeouts: ReturnType<typeof setTimeout>[] = [];
    const schedule = (callback: () => void, delayMs: number) => {
      const timeout = setTimeout(callback, delayMs);
      timeouts.push(timeout);
      return timeout;
    };
    sounds.forEach((src, i) => {
      schedule(() => {
        const audio = new Audio(src);
        audio.play().catch(() => {});
        // Flash a GIF when vine boom plays
        if (src.includes('vine-boom')) {
          const gif = VINE_BOOM_GIFS[Math.floor(Math.random() * VINE_BOOM_GIFS.length)];
          setVineBoomGif(gif);
          schedule(() => setVineBoomGif(null), 600);
        }
      }, i * 1500);
    });
    return () => timeouts.forEach(clearTimeout);
  }, [sounds]);

  if (!vineBoomGif) return null;

  return (
    <div className="fixed top-0 left-0 w-[40vw] h-full z-40 pointer-events-none flex items-center justify-center" style={{ transform: 'rotate(3deg)' }}>
      <img src={vineBoomGif} alt="" className="max-h-[30vh] max-w-[30vw] object-contain animate-fadeIn" />
    </div>
  );
}

export default function HostPage() {
  const [roomId] = useState('brainrot-kahoot');

  return (
    <GameProvider roomId={roomId} role="host">
      <HostContent />
    </GameProvider>
  );
}
