import type * as Party from 'partykit/server';
import { questions } from '../lib/questions';
import {
  CHAOS_CONFIGS,
  GET_READY_DURATION,
  GRACE_PERIOD_MS,
  LEADERBOARD_TOP_N,
  MAX_PLAYERS,
  PIN_LENGTH,
  PODIUM_TOP_N,
} from '../lib/constants';
import { getEffectiveTimeLimit } from '../lib/chaos';
import {
  calculateBasePoints,
  calculateReversePoints,
  calculateSliderPoints,
  calculateTotalPoints,
  calculateVotePoints,
} from '../lib/scoring';
import type {
  ClientGameState,
  ClientMessage,
  ClientQuestion,
  GamePhase,
  LeaderboardEntry,
  Player,
  PlayerMessage,
  Question,
  RevealData,
  ServerMessage,
} from '../lib/types';

const SABOTAGE_VOTE_MS = 20_000;
const SABOTAGE_RESULT_MS = 4_000;
// Players who drop out of the lobby and don't come back are removed after this long.
const LOBBY_DISCONNECT_GRACE_MS = 60_000;

type PlayerResult = NonNullable<ClientGameState['lastPlayerResult']>;

interface RecordedAnswer {
  answer: string | number;
  elapsedMs: number;
}

function generatePin() {
  return Array.from({ length: PIN_LENGTH }, () => Math.floor(Math.random() * 10)).join('');
}

function toClientQuestion(q: Question): ClientQuestion {
  return {
    id: q.id,
    variant: q.variant,
    answerMode: q.answerMode,
    prompt: q.prompt,
    timeLimit: getEffectiveTimeLimit(q.timeLimit, q.chaos),
    options: 'options' in q ? [...q.options] : undefined,
    optionImages: q.optionImages,
    mediaUrl: q.mediaUrl,
    mediaType: q.mediaType,
    min: q.answerMode === 'slider' ? q.min : undefined,
    max: q.answerMode === 'slider' ? q.max : undefined,
    unit: q.answerMode === 'slider' ? q.unit : undefined,
    chaos: q.chaos,
    multiSelect: q.answerMode === 'multiple-choice' ? q.multiSelect : undefined,
    audioUrl: q.audioUrl,
    audioStartAt: q.audioStartAt,
    revealAudio: q.revealAudio,
    revealDelayGif: q.revealDelayGif,
    revealDelayMs: q.revealDelayMs,
    revealDelaySounds: q.revealDelaySounds,
  };
}

export default class GameServer implements Party.Server {
  pin = generatePin();
  phase: GamePhase = 'lobby';
  players = new Map<string, Player>();
  playerByConn = new Map<string, string>();
  hostConns = new Set<string>();

  questionIndex = -1;
  questionStartTime?: number;
  answers = new Map<string, RecordedAnswer>();
  revealData?: RevealData;
  leaderboard: LeaderboardEntry[] = [];
  lastResults = new Map<string, PlayerResult>();
  previousRanks = new Map<string, number>();

  sabotageVotes = new Map<string, string>();
  sabotagedPlayerId?: string;
  sabotageResultNickname?: string;

  timer?: ReturnType<typeof setTimeout>;
  lobbyRemovalTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(readonly room: Party.Room) {}

  // ---- Connection lifecycle ----

  onConnect(conn: Party.Connection) {
    this.sendTo(conn, { type: 'server:full-state', state: this.buildState() });
  }

  onClose(conn: Party.Connection) {
    if (this.hostConns.delete(conn.id)) return;

    const playerId = this.playerByConn.get(conn.id);
    this.playerByConn.delete(conn.id);
    if (!playerId) return;

    // Another tab of the same player may still be connected.
    if ([...this.playerByConn.values()].includes(playerId)) return;

    const player = this.players.get(playerId);
    if (!player) return;
    player.connected = false;

    if (this.phase === 'lobby') {
      this.lobbyRemovalTimers.set(playerId, setTimeout(() => {
        this.lobbyRemovalTimers.delete(playerId);
        if (this.phase === 'lobby' && !this.players.get(playerId)?.connected) {
          this.players.delete(playerId);
          this.broadcastLobby();
        }
      }, LOBBY_DISCONNECT_GRACE_MS));
    }

    this.broadcastLobby();
    this.maybeFinishAnswering();
    this.maybeFinishSabotage();
  }

  onMessage(raw: string | ArrayBuffer | ArrayBufferView, sender: Party.Connection) {
    if (typeof raw !== 'string') return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      case 'host:create':
        this.attachHost(sender);
        return;
      case 'client:rejoin':
        if (msg.role === 'host') this.attachHost(sender);
        else if (msg.playerId) this.rejoinPlayer(sender, msg.playerId);
        return;
      case 'player:join':
        this.joinPlayer(sender, msg.nickname, msg.pin);
        return;
      case 'player:answer':
        this.recordAnswer(sender, msg.questionId, msg.answer);
        return;
      case 'sabotage:vote':
        this.recordSabotageVote(sender, msg.targetId);
        return;
    }

    if (!this.hostConns.has(sender.id)) return;

    switch (msg.type) {
      case 'host:start-game':
        if (this.phase === 'lobby' && this.connectedPlayers().length > 0) this.startGame();
        return;
      case 'host:show-reveal':
        if (this.phase === 'question' || this.phase === 'answering') this.reveal();
        return;
      case 'host:show-leaderboard':
        if (this.phase === 'reveal') this.showLeaderboard();
        return;
      case 'host:next':
        if (this.phase === 'reveal' || this.phase === 'leaderboard') this.advance();
        return;
      case 'host:show-podium':
        if (this.phase === 'reveal' || this.phase === 'leaderboard') this.showPodium();
        return;
      case 'host:restart':
        this.restart();
        return;
    }
  }

  // ---- Joining ----

  attachHost(conn: Party.Connection) {
    this.hostConns.add(conn.id);
    this.sendTo(conn, { type: 'server:full-state', state: this.buildState() });
  }

  joinPlayer(conn: Party.Connection, rawNickname: string, pin: string) {
    const nickname = rawNickname.trim().slice(0, 20);
    const reject = (reason: string) => this.sendTo(conn, { type: 'player:rejected', reason });

    if (pin.trim() !== this.pin) return reject('wrong PIN bestie 💀 check the big screen');
    if (!nickname) return reject('you need a name 💀');

    const sameName = [...this.players.values()].find(
      (p) => p.nickname.toLowerCase() === nickname.toLowerCase(),
    );
    if (sameName?.connected) return reject('that name is taken, be original 🗿');
    // A player who dropped off can take their spot back by joining with the same name.
    if (sameName) return this.rejoinPlayer(conn, sameName.id);

    if (this.phase !== 'lobby') return reject('game already started, wait for the next one ⏳');
    if (this.players.size >= MAX_PLAYERS) return reject('lobby is full 💀');

    const player: Player = { id: crypto.randomUUID(), nickname, score: 0, streak: 0, connected: true };
    this.players.set(player.id, player);
    this.playerByConn.set(conn.id, player.id);
    this.sendTo(conn, { type: 'player:joined', playerId: player.id, nickname });
    this.sendTo(conn, { type: 'server:full-state', state: this.buildState(player.id) });
    this.broadcastLobby();
  }

  rejoinPlayer(conn: Party.Connection, playerId: string) {
    const player = this.players.get(playerId);
    if (!player) {
      this.sendTo(conn, { type: 'player:rejected', reason: 'your session expired, close this tab and join again 💀' });
      return;
    }

    clearTimeout(this.lobbyRemovalTimers.get(playerId));
    this.lobbyRemovalTimers.delete(playerId);
    player.connected = true;
    this.playerByConn.set(conn.id, playerId);
    this.sendTo(conn, { type: 'player:joined', playerId, nickname: player.nickname });
    this.sendTo(conn, { type: 'server:full-state', state: this.buildState(playerId) });
    this.broadcastLobby();
  }

  // ---- Game flow ----

  startGame() {
    for (const [id, player] of this.players) {
      if (!player.connected) this.players.delete(id);
      player.score = 0;
      player.streak = 0;
    }
    this.previousRanks.clear();
    this.broadcast({ type: 'game:start', totalQuestions: questions.length });
    this.goToQuestion(0);
  }

  goToQuestion(index: number) {
    this.clearTimer();
    this.questionIndex = index;
    this.phase = 'get-ready';
    this.answers.clear();
    this.lastResults.clear();
    this.revealData = undefined;
    this.questionStartTime = undefined;
    this.sabotageVotes.clear();
    this.sabotagedPlayerId = undefined;
    this.sabotageResultNickname = undefined;

    const question = questions[index];
    this.broadcast({ type: 'get-ready', questionIndex: index, totalQuestions: questions.length, chaos: question.chaos });
    if (question.chaos) this.broadcast({ type: 'chaos:activate', chaos: CHAOS_CONFIGS[question.chaos] });

    this.timer = setTimeout(() => {
      if (question.chaos === 'sabotage-vote' && this.connectedPlayers().length > 1) this.startSabotage();
      else this.showQuestion();
    }, GET_READY_DURATION);
  }

  startSabotage() {
    this.phase = 'sabotage-vote';
    this.broadcast({
      type: 'sabotage:start',
      players: this.connectedPlayers().map(({ id, nickname }) => ({ id, nickname })),
    });
    this.timer = setTimeout(() => this.finishSabotage(), SABOTAGE_VOTE_MS);
  }

  recordSabotageVote(conn: Party.Connection, targetId: string) {
    const voterId = this.playerByConn.get(conn.id);
    if (this.phase !== 'sabotage-vote' || this.sabotageResultNickname) return;
    if (!voterId || voterId === targetId || !this.players.has(targetId)) return;
    this.sabotageVotes.set(voterId, targetId);
    this.maybeFinishSabotage();
  }

  maybeFinishSabotage() {
    if (this.phase !== 'sabotage-vote' || this.sabotageResultNickname) return;
    const voters = this.connectedPlayers();
    if (voters.length > 0 && voters.every((p) => this.sabotageVotes.has(p.id))) this.finishSabotage();
  }

  finishSabotage() {
    this.clearTimer();
    const tally = new Map<string, number>();
    for (const targetId of this.sabotageVotes.values()) tally.set(targetId, (tally.get(targetId) ?? 0) + 1);

    const top = Math.max(0, ...tally.values());
    const leaders = [...tally].filter(([, votes]) => votes === top).map(([id]) => id);
    const target = leaders.length ? this.players.get(leaders[Math.floor(Math.random() * leaders.length)]) : undefined;

    if (!target) return this.showQuestion();

    this.sabotagedPlayerId = target.id;
    this.sabotageResultNickname = target.nickname;
    this.broadcast({ type: 'sabotage:result', targetNickname: target.nickname });
    this.timer = setTimeout(() => this.showQuestion(), SABOTAGE_RESULT_MS);
  }

  showQuestion() {
    this.clearTimer();
    const question = questions[this.questionIndex];
    const clientQuestion = toClientQuestion(question);

    this.phase = 'question';
    this.broadcast({ type: 'question:show', question: clientQuestion });

    this.phase = 'answering';
    this.questionStartTime = Date.now();
    this.broadcast({ type: 'question:start', startTime: this.questionStartTime, timeLimit: clientQuestion.timeLimit });
    this.broadcastAnswerCount();
    this.timer = setTimeout(() => this.reveal(), clientQuestion.timeLimit * 1000 + GRACE_PERIOD_MS);
  }

  recordAnswer(conn: Party.Connection, questionId: string, answer: string | number) {
    const playerId = this.playerByConn.get(conn.id);
    const question = questions[this.questionIndex];
    if (!playerId || this.phase !== 'answering' || question?.id !== questionId) return;
    if (this.answers.has(playerId)) return;

    this.answers.set(playerId, { answer, elapsedMs: Date.now() - (this.questionStartTime ?? Date.now()) });
    this.broadcastAnswerCount();
    this.maybeFinishAnswering();
  }

  maybeFinishAnswering() {
    if (this.phase !== 'answering') return;
    const connected = this.connectedPlayers();
    if (connected.length > 0 && connected.every((p) => this.answers.has(p.id))) this.reveal();
  }

  reveal() {
    this.clearTimer();
    const question = questions[this.questionIndex];
    const voteMajority = question.answerMode === 'vote' ? this.majorityVote() : undefined;
    const distribution: Record<string, number> = {};
    let fastest: { nickname: string; elapsedMs: number } | undefined;

    const outcomes = new Map<string, { correct: boolean; points: number }>();
    for (const player of this.players.values()) {
      const recorded = this.answers.get(player.id);
      if (!recorded) {
        player.streak = 0;
        outcomes.set(player.id, { correct: false, points: 0 });
        continue;
      }

      const key = String(recorded.answer);
      distribution[key] = (distribution[key] ?? 0) + 1;

      const result = this.scoreAnswer(question, recorded, player.streak, voteMajority);
      let points = result.points;
      if (player.id === this.sabotagedPlayerId) points = Math.floor(points * 0.5);

      player.score += points;
      player.streak = result.nextStreak;
      outcomes.set(player.id, { correct: result.correct, points });

      if (result.correct && question.answerMode !== 'vote' && (!fastest || recorded.elapsedMs < fastest.elapsedMs)) {
        fastest = { nickname: player.nickname, elapsedMs: recorded.elapsedMs };
      }
    }

    this.phase = 'reveal';
    this.revealData = {
      correctAnswer: this.correctAnswer(question, voteMajority),
      answerDistribution: distribution,
      fastestCorrect: fastest?.nickname,
      totalAnswered: this.answers.size,
      totalPlayers: this.players.size,
    };
    this.broadcast({ type: 'reveal:show', data: this.revealData });

    const ranked = this.rankedPlayers();
    ranked.forEach((player, i) => {
      const outcome = outcomes.get(player.id)!;
      const result: PlayerResult = {
        correct: outcome.correct,
        points: outcome.points,
        streak: player.streak,
        rank: i + 1,
        totalPlayers: ranked.length,
      };
      this.lastResults.set(player.id, result);
      this.sendToPlayer(player.id, { type: 'player:result', ...result });
    });
  }

  scoreAnswer(question: Question, recorded: RecordedAnswer, streak: number, voteMajority?: number) {
    const timeLimitMs = getEffectiveTimeLimit(question.timeLimit, question.chaos) * 1000;
    const { elapsedMs } = recorded;

    if (question.answerMode === 'vote') {
      const votedForMajority = voteMajority !== undefined && Number(recorded.answer) === voteMajority;
      return { correct: votedForMajority, points: calculateVotePoints(votedForMajority), nextStreak: streak };
    }

    if (question.answerMode === 'slider') {
      const value = Number(recorded.answer);
      const range = question.max - question.min;
      const correct = Math.abs(value - question.correctValue) <= range * 0.1;
      return {
        correct,
        points: calculateSliderPoints(value, question.correctValue, question.min, question.max),
        nextStreak: correct ? streak + 1 : 0,
      };
    }

    if (question.answerMode === 'multiple-choice' && question.correctIndices?.length) {
      // Multi-select answers arrive as "0,2,3".
      const selected = String(recorded.answer).split(',').map(Number).filter(Number.isInteger);
      const expected = question.correctIndices;
      const correctCount = selected.filter((v) => expected.includes(v)).length;
      const wrongCount = selected.filter((v) => !expected.includes(v)).length;
      const ratio = Math.max(0, correctCount - wrongCount) / expected.length;
      const correct = ratio > 0;
      const base = correct ? Math.round(calculateBasePoints(elapsedMs, timeLimitMs) * ratio) : 0;
      return {
        correct,
        points: correct ? calculateTotalPoints(base, streak + 1, question.chaos) : 0,
        nextStreak: correct ? streak + 1 : 0,
      };
    }

    const correct = Number(recorded.answer) === question.correctIndex;
    if (question.chaos === 'reverse-scoring') {
      return {
        correct: !correct,
        points: calculateReversePoints(correct, elapsedMs, timeLimitMs),
        nextStreak: correct ? 0 : streak + 1,
      };
    }
    return {
      correct,
      points: correct ? calculateTotalPoints(calculateBasePoints(elapsedMs, timeLimitMs), streak + 1, question.chaos) : 0,
      nextStreak: correct ? streak + 1 : 0,
    };
  }

  majorityVote(): number | undefined {
    const tally = new Map<number, number>();
    for (const { answer } of this.answers.values()) {
      const option = Number(answer);
      tally.set(option, (tally.get(option) ?? 0) + 1);
    }
    let best: number | undefined;
    for (const [option, votes] of tally) {
      if (best === undefined || votes > tally.get(best)!) best = option;
    }
    return best;
  }

  correctAnswer(question: Question, voteMajority?: number): string | number {
    switch (question.answerMode) {
      case 'vote':
        return voteMajority === undefined ? 'nobody voted 💀' : question.options[voteMajority];
      case 'slider':
        return `${question.correctValue}${question.unit ?? ''}`;
      case 'multiple-choice':
        if (question.correctIndices?.length) {
          return question.correctIndices.map((i) => question.options[i]).join(', ');
        }
        return question.correctIndex;
      case 'binary':
        return question.correctIndex;
    }
  }

  showLeaderboard() {
    this.phase = 'leaderboard';
    this.leaderboard = this.buildLeaderboard().slice(0, LEADERBOARD_TOP_N);
    this.broadcast({ type: 'leaderboard:show', entries: this.leaderboard });
  }

  advance() {
    if (this.questionIndex < questions.length - 1) this.goToQuestion(this.questionIndex + 1);
    else this.showPodium();
  }

  showPodium() {
    this.clearTimer();
    this.phase = 'podium';
    this.leaderboard = this.buildLeaderboard().slice(0, PODIUM_TOP_N);
    this.broadcast({ type: 'podium:show', top3: this.leaderboard });
  }

  restart() {
    this.clearTimer();
    this.phase = 'lobby';
    this.questionIndex = -1;
    this.answers.clear();
    this.lastResults.clear();
    this.previousRanks.clear();
    this.revealData = undefined;
    this.leaderboard = [];
    this.questionStartTime = undefined;
    for (const [id, player] of this.players) {
      if (!player.connected) this.players.delete(id);
      player.score = 0;
      player.streak = 0;
    }
    for (const conn of this.room.getConnections()) {
      this.sendTo(conn, { type: 'server:full-state', state: this.buildState(this.playerByConn.get(conn.id)) });
    }
  }

  // ---- State helpers ----

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected);
  }

  rankedPlayers() {
    return [...this.players.values()].sort((a, b) => b.score - a.score);
  }

  buildLeaderboard(): LeaderboardEntry[] {
    const entries = this.rankedPlayers().map((p, i) => {
      const previous = this.previousRanks.get(p.id);
      return {
        playerId: p.id,
        nickname: p.nickname,
        score: p.score,
        rank: i + 1,
        streak: p.streak,
        rankChange: previous === undefined ? undefined : previous - (i + 1),
      };
    });
    this.previousRanks = new Map(entries.map((e) => [e.playerId, e.rank]));
    return entries;
  }

  buildState(playerId?: string): ClientGameState {
    const question = questions[this.questionIndex];
    const showsQuestion = this.phase !== 'lobby' && this.phase !== 'get-ready' && this.phase !== 'sabotage-vote';
    return {
      pin: this.pin,
      phase: this.phase,
      players: [...this.players.values()],
      hostConnected: this.hostConns.size > 0,
      currentQuestionIndex: this.questionIndex,
      totalQuestions: questions.length,
      currentQuestion: question && showsQuestion ? toClientQuestion(question) : undefined,
      activeChaos: this.phase === 'lobby' ? undefined : question?.chaos,
      questionStartTime: this.questionStartTime,
      revealData: this.revealData,
      leaderboard: this.leaderboard,
      answeredCount: this.answers.size,
      sabotageResultNickname: this.sabotageResultNickname,
      lastPlayerResult: playerId ? this.lastResults.get(playerId) : undefined,
    };
  }

  // ---- Messaging ----

  sendTo(conn: Party.Connection, msg: ServerMessage | PlayerMessage) {
    conn.send(JSON.stringify(msg));
  }

  sendToPlayer(playerId: string, msg: PlayerMessage) {
    for (const [connId, id] of this.playerByConn) {
      if (id !== playerId) continue;
      const conn = this.room.getConnection(connId);
      if (conn) this.sendTo(conn, msg);
    }
  }

  broadcast(msg: ServerMessage) {
    this.room.broadcast(JSON.stringify(msg));
  }

  broadcastLobby() {
    this.broadcast({ type: 'lobby:update', players: [...this.players.values()] });
  }

  broadcastAnswerCount() {
    this.broadcast({ type: 'answer:count', count: this.answers.size, total: this.connectedPlayers().length });
  }

  clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
