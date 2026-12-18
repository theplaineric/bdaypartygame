'use client';

import { createContext, useContext, useReducer, useCallback, useEffect, useState, type ReactNode } from 'react';
import type {
  ClientGameState,
  ServerMessage,
  PlayerMessage,
  ClientMessage,
  Player,
  LeaderboardEntry,
  RevealData,
  ClientQuestion,
  ChaosType,
  ChaosConfig,
} from '@/lib/types';
import { usePartySocket } from '@/hooks/usePartySocket';

interface GameContextValue {
  state: ClientGameState;
  send: (msg: ClientMessage) => void;
  status: 'connecting' | 'connected' | 'disconnected';
  playerId: string | null;
  playerNickname: string | null;
  rejectionReason: string | null;
  clearRejection: () => void;
}

const defaultState: ClientGameState = {
  pin: '',
  phase: 'lobby',
  players: [],
  hostConnected: false,
  currentQuestionIndex: -1,
  totalQuestions: 0,
  leaderboard: [],
};

const GameContext = createContext<GameContextValue>({
  state: defaultState,
  send: () => {},
  status: 'disconnected',
  playerId: null,
  playerNickname: null,
  rejectionReason: null,
  clearRejection: () => {},
});

export function useGame() {
  return useContext(GameContext);
}

type GameAction =
  | { type: 'FULL_STATE'; state: ClientGameState }
  | { type: 'LOBBY_UPDATE'; players: Player[] }
  | { type: 'GAME_START'; totalQuestions: number }
  | { type: 'GET_READY'; questionIndex: number; totalQuestions: number; chaos?: ChaosType }
  | { type: 'QUESTION_SHOW'; question: ClientQuestion }
  | { type: 'QUESTION_START'; startTime: number; timeLimit: number }
  | { type: 'ANSWER_COUNT'; count: number; total: number }
  | { type: 'REVEAL_SHOW'; data: RevealData }
  | { type: 'LEADERBOARD_SHOW'; entries: LeaderboardEntry[] }
  | { type: 'PODIUM_SHOW'; top3: LeaderboardEntry[] }
  | { type: 'CHAOS_ACTIVATE'; chaos: ChaosConfig }
  | { type: 'SABOTAGE_START'; players: Pick<Player, 'id' | 'nickname'>[] }
  | { type: 'SABOTAGE_RESULT'; targetNickname: string }
  | { type: 'PLAYER_RESULT'; correct: boolean; points: number; streak: number; rank: number; totalPlayers: number };

function gameReducer(state: ClientGameState, action: GameAction): ClientGameState {
  switch (action.type) {
    case 'FULL_STATE':
      return action.state;
    case 'LOBBY_UPDATE':
      return { ...state, players: action.players };
    case 'GAME_START':
      return { ...state, phase: 'get-ready', totalQuestions: action.totalQuestions };
    case 'GET_READY':
      return {
        ...state,
        phase: 'get-ready',
        currentQuestionIndex: action.questionIndex,
        totalQuestions: action.totalQuestions,
        activeChaos: action.chaos,
        currentQuestion: undefined,
        lastPlayerResult: undefined,
        sabotageResultNickname: undefined,
      };
    case 'QUESTION_SHOW':
      return { ...state, phase: 'question', currentQuestion: action.question };
    case 'QUESTION_START':
      return {
        ...state,
        phase: 'answering',
        questionStartTime: action.startTime,
        timeRemaining: action.timeLimit,
      };
    case 'ANSWER_COUNT':
      return { ...state, answeredCount: action.count };
    case 'REVEAL_SHOW':
      return { ...state, phase: 'reveal', revealData: action.data };
    case 'LEADERBOARD_SHOW':
      return { ...state, phase: 'leaderboard', leaderboard: action.entries };
    case 'PODIUM_SHOW':
      return { ...state, phase: 'podium', leaderboard: action.top3 };
    case 'CHAOS_ACTIVATE':
      return { ...state, activeChaos: action.chaos.type };
    case 'SABOTAGE_START':
      return { ...state, phase: 'sabotage-vote' };
    case 'SABOTAGE_RESULT':
      return { ...state, sabotageResultNickname: action.targetNickname };
    case 'PLAYER_RESULT':
      return { ...state, lastPlayerResult: { correct: action.correct, points: action.points, streak: action.streak, rank: action.rank, totalPlayers: action.totalPlayers } };
    default:
      return state;
  }
}

function mapServerMessage(msg: ServerMessage | PlayerMessage): GameAction | null {
  switch (msg.type) {
    case 'server:full-state': return { type: 'FULL_STATE', state: msg.state };
    case 'lobby:update': return { type: 'LOBBY_UPDATE', players: msg.players };
    case 'game:start': return { type: 'GAME_START', totalQuestions: msg.totalQuestions };
    case 'get-ready': return { type: 'GET_READY', questionIndex: msg.questionIndex, totalQuestions: msg.totalQuestions, chaos: msg.chaos };
    case 'question:show': return { type: 'QUESTION_SHOW', question: msg.question };
    case 'question:start': return { type: 'QUESTION_START', startTime: msg.startTime, timeLimit: msg.timeLimit };
    case 'answer:count': return { type: 'ANSWER_COUNT', count: msg.count, total: msg.total };
    case 'reveal:show': return { type: 'REVEAL_SHOW', data: msg.data };
    case 'leaderboard:show': return { type: 'LEADERBOARD_SHOW', entries: msg.entries };
    case 'podium:show': return { type: 'PODIUM_SHOW', top3: msg.top3 };
    case 'chaos:activate': return { type: 'CHAOS_ACTIVATE', chaos: msg.chaos };
    case 'sabotage:start': return { type: 'SABOTAGE_START', players: msg.players };
    case 'sabotage:result': return { type: 'SABOTAGE_RESULT', targetNickname: msg.targetNickname };
    case 'player:result': return { type: 'PLAYER_RESULT', correct: msg.correct, points: msg.points, streak: msg.streak, rank: msg.rank, totalPlayers: msg.totalPlayers };
    case 'player:joined': return null; // handled separately
    default: return null;
  }
}

interface GameProviderProps {
  roomId: string;
  role: 'host' | 'player';
  children: ReactNode;
  onPlayerJoined?: (playerId: string, nickname: string) => void;
  onPlayerResult?: (result: { correct: boolean; points: number; streak: number; rank: number; totalPlayers: number }) => void;
  onPlayerRejected?: (reason: string) => void;
}

const PLAYER_SESSION_PREFIX = 'brainrot-kahoot:player-session:';

function getPlayerSessionKey(roomId: string) {
  return `${PLAYER_SESSION_PREFIX}${roomId}`;
}

function readStoredPlayerSession(roomId: string) {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.sessionStorage.getItem(getPlayerSessionKey(roomId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as { playerId?: string; nickname?: string };
    if (!parsed.playerId) return null;

    return {
      playerId: parsed.playerId,
      nickname: parsed.nickname ?? null,
    };
  } catch {
    return null;
  }
}

function writeStoredPlayerSession(roomId: string, playerId: string, nickname: string) {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(
      getPlayerSessionKey(roomId),
      JSON.stringify({ playerId, nickname }),
    );
  } catch {
    // Ignore storage failures in private browsing / locked-down environments.
  }
}

export function GameProvider({ roomId, role, children, onPlayerJoined, onPlayerResult, onPlayerRejected }: GameProviderProps) {
  const [state, dispatch] = useReducer(gameReducer, defaultState);
  const storedSession = readStoredPlayerSession(roomId);
  const [playerId, setPlayerId] = useState<string | null>(storedSession?.playerId ?? null);
  const [playerNickname, setPlayerNickname] = useState<string | null>(storedSession?.nickname ?? null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);

  const clearRejection = useCallback(() => setRejectionReason(null), []);

  const handleMessage = useCallback((msg: ServerMessage | PlayerMessage) => {
    if (msg.type === 'player:joined') {
      setPlayerId(msg.playerId);
      setPlayerNickname(msg.nickname);
      setRejectionReason(null);
      writeStoredPlayerSession(roomId, msg.playerId, msg.nickname);
      onPlayerJoined?.(msg.playerId, msg.nickname);
      return;
    }
    if (msg.type === 'player:rejected') {
      setRejectionReason(msg.reason);
      onPlayerRejected?.(msg.reason);
      return;
    }
    if (msg.type === 'player:result') {
      onPlayerResult?.({ correct: msg.correct, points: msg.points, streak: msg.streak, rank: msg.rank, totalPlayers: msg.totalPlayers });
    }

    const action = mapServerMessage(msg);
    if (action) dispatch(action);
  }, [onPlayerJoined, onPlayerRejected, onPlayerResult, roomId]);

  const { send, status } = usePartySocket({
    roomId,
    onMessage: handleMessage,
  });

  useEffect(() => {
    if (status !== 'connected') return;

    if (role === 'host') {
      send({ type: 'client:rejoin', role: 'host' });
      return;
    }

    const session = readStoredPlayerSession(roomId);
    if (session?.playerId) {
      send({ type: 'client:rejoin', role: 'player', playerId: session.playerId });
    }
  }, [role, roomId, send, status]);

  return (
    <GameContext.Provider value={{ state, send, status, playerId, playerNickname, rejectionReason, clearRejection }}>
      {children}
    </GameContext.Provider>
  );
}
