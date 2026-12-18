'use client';

import { useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useGame } from '@/components/GameProvider';
import { buildJoinUrl, getRuntimeNetworkConfig } from '@/lib/network';

export function HostLobby() {
  const { state, send } = useGame();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const browserLocation = typeof window === 'undefined' ? undefined : window.location;

  useEffect(() => {
    const audio = new Audio('/audio/lobby.mp3');
    audio.loop = true;
    audio.volume = 0.7;
    audio.currentTime = 15; // skip the long intro
    audioRef.current = audio;

    // Auto-play (may need user interaction on some browsers)
    const playPromise = audio.play();
    if (playPromise) playPromise.catch(() => {});

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  const networkConfig = getRuntimeNetworkConfig(browserLocation);
  const joinHost = networkConfig.appHost;
  const joinUrl = buildJoinUrl(state.pin, browserLocation);

  return (
    <div className="flex flex-col items-center justify-between h-full p-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-5xl font-black tracking-tighter animate-neonGlow text-stroke">
          BRAINROT KAHOOT
        </h1>
        <p className="text-2xl mt-2 animate-float inline-block">open edition 🧠💀</p>
        {networkConfig?.hasLanWarning && (
          <div className="mt-4 max-w-3xl rounded-2xl border border-red-500/60 bg-red-500/15 px-5 py-4 text-left">
            <p className="text-sm font-black uppercase tracking-[0.2em] text-red-300">LAN setup warning</p>
            <ul className="mt-2 space-y-1 text-base text-red-100">
              {networkConfig.issues.map((issue) => (
                <li key={issue}>• {issue}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-red-100/80">
              Party-night fix: open this page with your laptop Wi‑Fi IP, or set{' '}
              <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_APP_URL</code>{' '}
              and{' '}
              <code className="rounded bg-black/30 px-1 py-0.5">NEXT_PUBLIC_PARTYKIT_HOST</code>.
            </p>
          </div>
        )}
      </div>

      {/* PIN + QR */}
      <div className="flex items-center gap-12">
        <div className="text-center">
          <p className="text-zinc-400 text-xl mb-2">JOIN AT</p>
          <p className="text-zinc-300 text-lg mb-2">{joinHost ? `${joinHost}/play` : 'waiting for host url...'}</p>
          {networkConfig?.partyHost && (
            <p className="text-zinc-500 text-sm mb-4">Realtime: {networkConfig.partyHost}</p>
          )}
          <p className="text-zinc-400 text-xl mb-2">GAME PIN:</p>
          <p className="text-8xl font-black tracking-[0.3em] text-neon-pink text-glow-pink">{state.pin}</p>
        </div>
        {joinUrl && (
          <div className="bg-white p-4 rounded-2xl animate-idleWobble">
            <QRCodeSVG value={joinUrl} size={200} />
          </div>
        )}
      </div>

      {/* Player list */}
      <div className="w-full max-w-4xl">
        <div className="flex flex-wrap justify-center gap-3">
          {state.players.map((player, i) => (
            <div
              key={player.id}
              className={`px-5 py-3 rounded-full ${['bg-neon-pink', 'bg-neon-blue', 'bg-neon-green', 'bg-neon-yellow', 'bg-neon-purple'][i % 5]} text-black text-lg font-bold animate-scaleIn`}
              style={{ animationDelay: `${i * 0.1}s`, animationFillMode: 'both' }}
            >
              {player.nickname}
            </div>
          ))}
        </div>
        <p className="text-center text-zinc-500 mt-4">
          {state.players.length} degens in the lobby
        </p>
      </div>

      {/* Start button + audio enable */}
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={() => audioRef.current?.play().catch(() => {})}
          className="px-6 py-2 bg-zinc-800 text-zinc-300 rounded-full text-sm font-bold hover:bg-zinc-700 transition-colors"
        >
          🔊 tap for music
        </button>
        {state.players.length >= 1 && (
          <button
            onClick={() => {
              audioRef.current?.pause();
              send({ type: 'host:start-game' });
            }}
            className="px-12 py-5 bg-neon-green text-black rounded-2xl font-black text-2xl tracking-wide hover:scale-105 active:scale-95 transition-transform animate-pulse"
          >
            LETS COOK 🧑‍🍳 ({state.players.length} degens)
          </button>
        )}
      </div>
    </div>
  );
}
