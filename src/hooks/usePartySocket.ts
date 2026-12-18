'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { resolvePartyKitHost } from '@/lib/network';
import type { ClientMessage, ServerMessage, PlayerMessage } from '@/lib/types';

type MessageHandler = (msg: ServerMessage | PlayerMessage) => void;

interface UsePartySocketOptions {
  roomId: string;
  onMessage: MessageHandler;
  enabled?: boolean;
}

const RECONNECT_DELAY_MS = 1500;

function buildPartySocketUrl(roomId: string, locationLike: Pick<Location, 'origin' | 'host' | 'hostname'>) {
  const host = resolvePartyKitHost(locationLike);
  const protocol = host.startsWith('localhost:') || host.startsWith('127.0.0.1:') || host.startsWith('10.') || host.startsWith('192.168.')
    ? 'ws'
    : 'wss';
  const clientId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return `${protocol}://${host}/parties/main/${roomId}?_pk=${encodeURIComponent(clientId)}`;
}

export function usePartySocket({ roomId, onMessage, enabled = true }: UsePartySocketOptions) {
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  });

  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>(
    enabled && roomId ? 'connecting' : 'disconnected',
  );

  useEffect(() => {
    if (!enabled || !roomId) return;

    let cancelled = false;

    const clearReconnectTimer = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };

    const connect = () => {
      clearReconnectTimer();
      setSocketStatus('connecting');

      const socketUrl = buildPartySocketUrl(roomId, window.location);
      const socket = new WebSocket(socketUrl);
      socketRef.current = socket;

      socket.addEventListener('open', () => {
        if (cancelled) return;
        setSocketStatus('connected');
      });

      socket.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(event.data);
          onMessageRef.current(msg);
        } catch {
          // Ignore malformed payloads.
        }
      });

      socket.addEventListener('error', () => {
        if (cancelled) return;
        setSocketStatus('disconnected');
      });

      socket.addEventListener('close', () => {
        if (cancelled) return;
        setSocketStatus('disconnected');
        reconnectTimeoutRef.current = setTimeout(connect, RECONNECT_DELAY_MS);
      });
    };

    connect();

    return () => {
      cancelled = true;
      clearReconnectTimer();
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      } else if (socket && socket.readyState === WebSocket.CONNECTING) {
        socket.close();
      }
    };
  }, [roomId, enabled]);

  const send = useCallback((msg: ClientMessage) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(msg));
  }, []);

  return { send, status: enabled && roomId ? socketStatus : 'disconnected' };
}
