'use client';

export function SubwaySurfers() {
  return (
    <div className="fixed bottom-0 right-0 z-20 rounded-tl-xl overflow-hidden shadow-lg shadow-neon-pink/20 border-l border-t border-zinc-800 opacity-100">
      <iframe
        width="320"
        height="570"
        src="https://www.youtube.com/embed/zZ7AimPACzc?autoplay=1&mute=1&loop=1&controls=0&playlist=zZ7AimPACzc"
        title="Subway Surfers"
        allow="autoplay; encrypted-media"
        className="block"
      />
    </div>
  );
}
