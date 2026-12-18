'use client';

interface ConnectionStatusProps {
  status: 'connecting' | 'connected' | 'disconnected';
}

export function ConnectionStatus({ status }: ConnectionStatusProps) {
  if (status === 'connected') return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-50 p-2 text-center text-sm font-bold animate-slideDown">
      {status === 'connecting' && (
        <div className="bg-yellow-500/20 text-yellow-300 rounded-lg py-2">
          Connecting...
        </div>
      )}
      {status === 'disconnected' && (
        <div className="bg-red-500/20 text-red-300 rounded-lg py-2">
          Disconnected — Reconnecting...
        </div>
      )}
    </div>
  );
}
