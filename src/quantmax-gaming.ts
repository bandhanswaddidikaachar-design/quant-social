import { createHmac, randomInt, randomUUID } from 'node:crypto';

export class QuantMaxGamingError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'QuantMaxGamingError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type GameType = 'ludo' | 'werewolf';
export type LobbyStatus = 'waiting' | 'in_progress' | 'finished';

export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export interface LudoPlayerState {
  playerId: string;
  displayName: string;
  color: LudoColor;
  startOffset: number;
  /** -1 = yard, 0..50 = shared outer track, 51..55 = private home stretch, 56 = home finished */
  tokens: number[];
}

export interface LudoCaptureRecord {
  capturedPlayerId: string;
  capturedTokenIndex: number;
  globalTile: number;
}

export interface LudoMatchState {
  gameType: 'ludo';
  phase: 'ROLL' | 'MOVE' | 'FINISHED';
  turnNumber: number;
  currentTurnIndex: number;
  currentTurnPlayerId: string;
  pendingRoll: number | null;
  legalTokenIndices: number[];
  consecutiveSixes: number;
  tokensPerPlayer: number;
  players: LudoPlayerState[];
  lastEvent: {
    playerId: string;
    action: string;
    roll?: number;
    tokenIndex?: number;
    fromProgress?: number;
    toProgress?: number;
    captures?: LudoCaptureRecord[];
    bonusTurn?: boolean;
    skipped?: boolean;
    forfeitedThreeSixes?: boolean;
  } | null;
  winnerPlayerId: string | null;
}

export type WerewolfRole = 'werewolf' | 'seer' | 'doctor' | 'villager';
export type WerewolfFaction = 'werewolves' | 'village';

export interface WerewolfPlayerState {
  playerId: string;
  displayName: string;
  role: WerewolfRole;
  alive: boolean;
}

export interface WerewolfElimination {
  round: number;
  phase: 'NIGHT' | 'DAY_VOTE';
  playerId: string;
  role: WerewolfRole;
}

export interface WerewolfMatchState {
  gameType: 'werewolf';
  phase: 'NIGHT' | 'DAY_VOTE' | 'FINISHED';
  round: number;
  players: WerewolfPlayerState[];
  nightActions: {
    killTarget: string | null;
    protectTarget: string | null;
    inspectTarget: string | null;
    actedPlayerIds: string[];
  };
  dayVotes: Record<string, string>;
  eliminatedHistory: WerewolfElimination[];
  lastResolution: {
    round: number;
    phase: 'NIGHT' | 'DAY_VOTE';
    eliminatedPlayerId: string | null;
    savedByDoctor?: boolean;
    voteTally?: Record<string, number>;
    tie?: boolean;
  } | null;
  winnerFaction: WerewolfFaction | null;
}

export type GameMatchState = LudoMatchState | WerewolfMatchState;

export interface LiveKitVoiceRoom {
  roomName: string;
  livekitUrl: string;
  audioOnly: boolean;
  maxSpeakers: number;
  participantTokens: Record<string, string>;
}

export interface LobbyPlayer {
  playerId: string;
  displayName: string;
  joinedAt: string;
}

export interface VoicePartyLobby {
  lobbyId: string;
  title: string;
  gameType: GameType;
  hostPlayerId: string;
  status: LobbyStatus;
  minPlayers: number;
  maxPlayers: number;
  players: LobbyPlayer[];
  voiceRoom: LiveKitVoiceRoom;
  state: GameMatchState | null;
  winnerIds: string[];
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface CreateLobbyInput {
  hostPlayerId: string;
  hostDisplayName?: string;
  gameType: GameType;
  title?: string;
  maxPlayers?: number;
  tokensPerPlayer?: number;
  players?: Array<{ playerId: string; displayName?: string }>;
  autoStart?: boolean;
  deterministicRolls?: number[];
  deterministicRoleOrder?: WerewolfRole[];
}

export interface JoinLobbyInput {
  lobbyId: string;
  playerId: string;
  displayName?: string;
}

export type LudoActionInput =
  | { playerId: string; type: 'roll_dice' }
  | { playerId: string; type: 'move_token'; tokenIndex: number };

export type WerewolfActionInput =
  | { playerId: string; type: 'night_kill'; targetPlayerId: string }
  | { playerId: string; type: 'night_protect'; targetPlayerId: string }
  | { playerId: string; type: 'night_inspect'; targetPlayerId: string }
  | { playerId: string; type: 'resolve_night' }
  | { playerId: string; type: 'day_vote'; targetPlayerId: string }
  | { playerId: string; type: 'resolve_day' };

export type GameActionInput = LudoActionInput | WerewolfActionInput;

export interface ActionExecutionResult {
  lobbyId: string;
  gameType: GameType;
  status: LobbyStatus;
  state: GameMatchState;
  privateResult?: Record<string, unknown>;
  eloDeltas?: Record<string, number>;
}

export interface EloLeaderboardEntry {
  playerId: string;
  rating: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  updatedAt: string;
}

export interface QuantChatMiniProgramDescriptor {
  protocol: 'quantchat.miniapp.v1';
  appId: 'mp.quantmax.party';
  runtime: 'quickjs-sandbox';
  version: '3.0.0';
  lobbyId: string;
  gameType: GameType;
  title: string;
  status: LobbyStatus;
  deepLink: string;
  entryUrl: string;
  livekit: {
    roomName: string;
    url: string;
  };
  permissions: string[];
  playersCount: number;
  maxPlayers: number;
  issuedAt: string;
  signature: string;
}

const LUDO_COLORS: LudoColor[] = ['red', 'green', 'yellow', 'blue'];
const LUDO_START_OFFSETS = [0, 13, 26, 39] as const;
const LUDO_SAFE_TILES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
const LUDO_FINISH_PROGRESS = 56;
const DEFAULT_ELO = 1200;
const ELO_K_FACTOR = 32;

function base64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function buildLiveKitToken(
  roomName: string,
  playerId: string,
  apiKey: string,
  apiSecret: string,
  nowMs: number,
): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const payload = base64Url(
    JSON.stringify({
      iss: apiKey,
      sub: playerId,
      nbf: iat,
      iat,
      exp,
      video: {
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canPublishData: true,
        canSubscribe: true,
      },
    }),
  );
  const sig = createHmac('sha256', apiSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function computeWerewolfRolePool(playerCount: number): WerewolfRole[] {
  const werewolfCount = playerCount >= 10 ? 3 : playerCount >= 6 ? 2 : 1;
  const roles: WerewolfRole[] = [];
  for (let i = 0; i < werewolfCount; i++) roles.push('werewolf');
  roles.push('seer');
  if (playerCount >= 5) {
    roles.push('doctor');
  }
  while (roles.length < playerCount) {
    roles.push('villager');
  }
  return roles;
}

/**
 * QuantMax Voice Party Gaming Engine modeled on Nakama (Apache-2.0), Colyseus (MIT),
 * and LiveKit (Apache-2.0). Hosts authoritative server-side Ludo & Werewolf state machines,
 * binds LiveKit audio rooms, updates Elo leaderboards, and exports QuantChat Mini-Program descriptors.
 */
export class QuantMaxGamingEngine {
  private readonly now: () => number;
  private readonly livekitUrl: string;
  private readonly livekitApiKey: string;
  private readonly livekitApiSecret: string;
  private readonly miniAppSigningSecret: string;
  private readonly defaultDiceRoller: () => number;

  private readonly lobbies = new Map<string, VoicePartyLobby>();
  private readonly lobbyTokensPerPlayer = new Map<string, number>();
  private readonly lobbyRollQueues = new Map<string, number[]>();
  private readonly lobbyRoleOverrides = new Map<string, WerewolfRole[]>();
  private readonly leaderboard = new Map<string, EloLeaderboardEntry>();

  constructor(
    options: {
      now?: () => number;
      livekitUrl?: string;
      livekitApiKey?: string;
      livekitApiSecret?: string;
      miniAppSigningSecret?: string;
      diceRoller?: () => number;
    } = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.livekitUrl = options.livekitUrl ?? 'wss://livekit.max.quantrinity.in';
    this.livekitApiKey = options.livekitApiKey ?? 'quantmax_lk_key';
    this.livekitApiSecret = options.livekitApiSecret ?? 'quantmax_lk_secret_v3';
    this.miniAppSigningSecret = options.miniAppSigningSecret ?? 'quantmax_miniapp_hmac_v3';
    this.defaultDiceRoller = options.diceRoller ?? (() => randomInt(1, 7));
  }

  createLobby(input: CreateLobbyInput): VoicePartyLobby {
    const hostPlayerId = input.hostPlayerId?.trim();
    if (!hostPlayerId) {
      throw new QuantMaxGamingError('INVALID_HOST', 'hostPlayerId is required', 400);
    }
    if (input.gameType !== 'ludo' && input.gameType !== 'werewolf') {
      throw new QuantMaxGamingError(
        'UNSUPPORTED_GAME_TYPE',
        `Unsupported gameType "${String(input.gameType)}". Allowed: ludo, werewolf`,
        400,
      );
    }

    const minPlayers = input.gameType === 'ludo' ? 2 : 4;
    const defaultMax = input.gameType === 'ludo' ? 4 : 12;
    const maxAllowed = input.gameType === 'ludo' ? 4 : 16;
    const maxPlayers = Math.max(minPlayers, Math.min(input.maxPlayers ?? defaultMax, maxAllowed));
    const tokensPerPlayer = Math.max(1, Math.min(input.tokensPerPlayer ?? 4, 4));

    const lobbyId = `lobby_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const roomName = `quantmax-${input.gameType}-${lobbyId}`;
    const nowMs = this.now();
    const createdAt = new Date(nowMs).toISOString();

    const lobby: VoicePartyLobby = {
      lobbyId,
      title: input.title?.trim() || `${input.gameType === 'ludo' ? 'Ludo' : 'Werewolf'} Voice Party`,
      gameType: input.gameType,
      hostPlayerId,
      status: 'waiting',
      minPlayers,
      maxPlayers,
      players: [
        {
          playerId: hostPlayerId,
          displayName: input.hostDisplayName?.trim() || hostPlayerId,
          joinedAt: createdAt,
        },
      ],
      voiceRoom: {
        roomName,
        livekitUrl: this.livekitUrl,
        audioOnly: true,
        maxSpeakers: maxPlayers,
        participantTokens: {
          [hostPlayerId]: buildLiveKitToken(
            roomName,
            hostPlayerId,
            this.livekitApiKey,
            this.livekitApiSecret,
            nowMs,
          ),
        },
      },
      state: null,
      winnerIds: [],
      createdAt,
      startedAt: null,
      finishedAt: null,
    };

    this.lobbies.set(lobbyId, lobby);
    this.lobbyTokensPerPlayer.set(lobbyId, tokensPerPlayer);
    this.ensureLeaderboardEntry(hostPlayerId);

    if (input.deterministicRolls && input.deterministicRolls.length > 0) {
      for (const r of input.deterministicRolls) {
        if (!Number.isInteger(r) || r < 1 || r > 6) {
          throw new QuantMaxGamingError('INVALID_ROLL_SEED', 'deterministicRolls values must be integers 1..6', 400);
        }
      }
      this.lobbyRollQueues.set(lobbyId, [...input.deterministicRolls]);
    }

    if (input.deterministicRoleOrder && input.deterministicRoleOrder.length > 0) {
      this.lobbyRoleOverrides.set(lobbyId, [...input.deterministicRoleOrder]);
    }

    if (input.players) {
      for (const p of input.players) {
        if (p.playerId.trim() !== hostPlayerId) {
          this.joinLobby({
            lobbyId,
            playerId: p.playerId,
            ...(p.displayName ? { displayName: p.displayName } : {}),
          });
        }
      }
    }

    if (input.autoStart) {
      return this.startMatch(lobbyId);
    }

    return this.cloneLobby(lobby);
  }

  joinLobby(input: JoinLobbyInput): VoicePartyLobby {
    const lobby = this.lobbies.get(input.lobbyId);
    if (!lobby) {
      throw new QuantMaxGamingError('LOBBY_NOT_FOUND', `Lobby "${input.lobbyId}" not found`, 404);
    }
    if (lobby.status !== 'waiting') {
      throw new QuantMaxGamingError('MATCH_ALREADY_STARTED', 'Cannot join a lobby after match has started', 409);
    }
    const playerId = input.playerId?.trim();
    if (!playerId) {
      throw new QuantMaxGamingError('INVALID_PLAYER_ID', 'playerId is required', 400);
    }
    if (lobby.players.some((p) => p.playerId === playerId)) {
      return this.cloneLobby(lobby);
    }
    if (lobby.players.length >= lobby.maxPlayers) {
      throw new QuantMaxGamingError('LOBBY_FULL', `Lobby "${lobby.lobbyId}" has reached maxPlayers (${lobby.maxPlayers})`, 409);
    }

    const nowMs = this.now();
    lobby.players.push({
      playerId,
      displayName: input.displayName?.trim() || playerId,
      joinedAt: new Date(nowMs).toISOString(),
    });
    lobby.voiceRoom.participantTokens[playerId] = buildLiveKitToken(
      lobby.voiceRoom.roomName,
      playerId,
      this.livekitApiKey,
      this.livekitApiSecret,
      nowMs,
    );
    this.ensureLeaderboardEntry(playerId);

    return this.cloneLobby(lobby);
  }

  startMatch(lobbyId: string): VoicePartyLobby {
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) {
      throw new QuantMaxGamingError('LOBBY_NOT_FOUND', `Lobby "${lobbyId}" not found`, 404);
    }
    if (lobby.status !== 'waiting') {
      throw new QuantMaxGamingError('MATCH_ALREADY_STARTED', `Lobby "${lobbyId}" is already ${lobby.status}`, 409);
    }
    if (lobby.players.length < lobby.minPlayers) {
      throw new QuantMaxGamingError(
        'NOT_ENOUGH_PLAYERS',
        `${lobby.gameType} requires at least ${lobby.minPlayers} players (currently ${lobby.players.length})`,
        400,
      );
    }

    const startedAt = new Date(this.now()).toISOString();
    lobby.status = 'in_progress';
    lobby.startedAt = startedAt;

    if (lobby.gameType === 'ludo') {
      const tokensPerPlayer = this.lobbyTokensPerPlayer.get(lobbyId) ?? 4;
      const ludoPlayers: LudoPlayerState[] = lobby.players.map((p, idx) => ({
        playerId: p.playerId,
        displayName: p.displayName,
        color: LUDO_COLORS[idx]!,
        startOffset: LUDO_START_OFFSETS[idx]!,
        tokens: Array.from({ length: tokensPerPlayer }, () => -1),
      }));

      lobby.state = {
        gameType: 'ludo',
        phase: 'ROLL',
        turnNumber: 1,
        currentTurnIndex: 0,
        currentTurnPlayerId: ludoPlayers[0]!.playerId,
        pendingRoll: null,
        legalTokenIndices: [],
        consecutiveSixes: 0,
        tokensPerPlayer,
        players: ludoPlayers,
        lastEvent: null,
        winnerPlayerId: null,
      };
    } else {
      const roleOverride = this.lobbyRoleOverrides.get(lobbyId);
      let roles: WerewolfRole[];
      if (roleOverride && roleOverride.length === lobby.players.length) {
        roles = [...roleOverride];
      } else {
        roles = computeWerewolfRolePool(lobby.players.length);
        // Fisher-Yates shuffle with cryptographic randomInt
        for (let i = roles.length - 1; i > 0; i--) {
          const j = randomInt(0, i + 1);
          const tmp = roles[i]!;
          roles[i] = roles[j]!;
          roles[j] = tmp;
        }
      }

      const wwPlayers: WerewolfPlayerState[] = lobby.players.map((p, idx) => ({
        playerId: p.playerId,
        displayName: p.displayName,
        role: roles[idx]!,
        alive: true,
      }));

      lobby.state = {
        gameType: 'werewolf',
        phase: 'NIGHT',
        round: 1,
        players: wwPlayers,
        nightActions: {
          killTarget: null,
          protectTarget: null,
          inspectTarget: null,
          actedPlayerIds: [],
        },
        dayVotes: {},
        eliminatedHistory: [],
        lastResolution: null,
        winnerFaction: null,
      };
    }

    return this.cloneLobby(lobby);
  }

  submitAction(lobbyId: string, action: GameActionInput): ActionExecutionResult {
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) {
      throw new QuantMaxGamingError('LOBBY_NOT_FOUND', `Lobby "${lobbyId}" not found`, 404);
    }
    if (lobby.status !== 'in_progress' || !lobby.state) {
      throw new QuantMaxGamingError(
        'MATCH_NOT_ACTIVE',
        `Lobby "${lobbyId}" is currently "${lobby.status}" and cannot accept moves`,
        409,
      );
    }
    if (!lobby.players.some((p) => p.playerId === action.playerId)) {
      throw new QuantMaxGamingError(
        'PLAYER_NOT_IN_LOBBY',
        `Player "${action.playerId}" is not seated in lobby "${lobbyId}"`,
        403,
      );
    }

    if (lobby.state.gameType === 'ludo') {
      return this.handleLudoAction(lobby, lobby.state, action);
    }
    return this.handleWerewolfAction(lobby, lobby.state, action);
  }

  getLobby(lobbyId: string): VoicePartyLobby {
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) {
      throw new QuantMaxGamingError('LOBBY_NOT_FOUND', `Lobby "${lobbyId}" not found`, 404);
    }
    return this.cloneLobby(lobby);
  }

  getLeaderboard(limit = 50): EloLeaderboardEntry[] {
    return [...this.leaderboard.values()]
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins || a.playerId.localeCompare(b.playerId))
      .slice(0, Math.max(1, limit))
      .map((entry) => ({ ...entry }));
  }

  exportMiniProgramDescriptor(lobbyId: string): QuantChatMiniProgramDescriptor {
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) {
      throw new QuantMaxGamingError('LOBBY_NOT_FOUND', `Lobby "${lobbyId}" not found`, 404);
    }
    const issuedAt = new Date(this.now()).toISOString();
    const deepLink = `quantchat://miniapp/mp.quantmax.party?lobby=${encodeURIComponent(lobby.lobbyId)}&game=${lobby.gameType}`;
    const entryUrl = `https://max.quantrinity.in/miniapp/${encodeURIComponent(lobby.lobbyId)}`;
    const permissions = ['audio.livekit', 'identity.quant_profile', 'quantpay.room_gifts'];

    const signingPayload = [
      'quantchat.miniapp.v1',
      'mp.quantmax.party',
      lobby.lobbyId,
      lobby.gameType,
      lobby.voiceRoom.roomName,
      issuedAt,
    ].join('|');
    const signature = createHmac('sha256', this.miniAppSigningSecret)
      .update(signingPayload, 'utf8')
      .digest('hex');

    return {
      protocol: 'quantchat.miniapp.v1',
      appId: 'mp.quantmax.party',
      runtime: 'quickjs-sandbox',
      version: '3.0.0',
      lobbyId: lobby.lobbyId,
      gameType: lobby.gameType,
      title: lobby.title,
      status: lobby.status,
      deepLink,
      entryUrl,
      livekit: {
        roomName: lobby.voiceRoom.roomName,
        url: lobby.voiceRoom.livekitUrl,
      },
      permissions,
      playersCount: lobby.players.length,
      maxPlayers: lobby.maxPlayers,
      issuedAt,
      signature,
    };
  }

  getStats(): { lobbies: number; activeMatches: number; finishedMatches: number; rankedPlayers: number } {
    let activeMatches = 0;
    let finishedMatches = 0;
    for (const l of this.lobbies.values()) {
      if (l.status === 'in_progress') activeMatches++;
      if (l.status === 'finished') finishedMatches++;
    }
    return {
      lobbies: this.lobbies.size,
      activeMatches,
      finishedMatches,
      rankedPlayers: this.leaderboard.size,
    };
  }

  private handleLudoAction(
    lobby: VoicePartyLobby,
    state: LudoMatchState,
    action: GameActionInput,
  ): ActionExecutionResult {
    if (action.type !== 'roll_dice' && action.type !== 'move_token') {
      throw new QuantMaxGamingError(
        'INVALID_ACTION_FOR_GAME',
        `Action "${action.type}" is not valid for Ludo`,
        400,
      );
    }

    if (action.playerId !== state.currentTurnPlayerId) {
      throw new QuantMaxGamingError(
        'OUT_OF_TURN',
        `It is currently "${state.currentTurnPlayerId}"'s turn, not "${action.playerId}"'s`,
        409,
      );
    }

    const currentPlayer = state.players[state.currentTurnIndex]!;

    if (action.type === 'roll_dice') {
      if (state.phase !== 'ROLL') {
        throw new QuantMaxGamingError(
          'INVALID_PHASE',
          `Cannot roll_dice during phase "${state.phase}" (must move_token first)`,
          400,
        );
      }

      const roll = this.rollDiceForLobby(lobby.lobbyId);

      // Standard three-consecutive-sixes forfeit rule
      if (roll === 6 && state.consecutiveSixes >= 2) {
        state.consecutiveSixes = 0;
        state.pendingRoll = null;
        state.legalTokenIndices = [];
        state.lastEvent = {
          playerId: currentPlayer.playerId,
          action: 'roll_dice',
          roll,
          skipped: true,
          forfeitedThreeSixes: true,
        };
        this.advanceLudoTurn(state);
        return {
          lobbyId: lobby.lobbyId,
          gameType: 'ludo',
          status: lobby.status,
          state: this.cloneGameState(state),
        };
      }

      const legal = this.computeLegalLudoMoves(currentPlayer, roll);
      if (legal.length === 0) {
        state.consecutiveSixes = 0;
        state.pendingRoll = null;
        state.legalTokenIndices = [];
        state.lastEvent = {
          playerId: currentPlayer.playerId,
          action: 'roll_dice',
          roll,
          skipped: true,
        };
        this.advanceLudoTurn(state);
        return {
          lobbyId: lobby.lobbyId,
          gameType: 'ludo',
          status: lobby.status,
          state: this.cloneGameState(state),
        };
      }

      state.pendingRoll = roll;
      state.legalTokenIndices = legal;
      state.phase = 'MOVE';
      state.lastEvent = {
        playerId: currentPlayer.playerId,
        action: 'roll_dice',
        roll,
      };

      return {
        lobbyId: lobby.lobbyId,
        gameType: 'ludo',
        status: lobby.status,
        state: this.cloneGameState(state),
      };
    }

    // move_token
    if (state.phase !== 'MOVE' || state.pendingRoll === null) {
      throw new QuantMaxGamingError(
        'INVALID_PHASE',
        `Cannot move_token during phase "${state.phase}" (must roll_dice first)`,
        400,
      );
    }

    const tokenIndex = action.tokenIndex;
    if (!Number.isInteger(tokenIndex) || !state.legalTokenIndices.includes(tokenIndex)) {
      throw new QuantMaxGamingError(
        'ILLEGAL_MOVE',
        `Token index ${String(tokenIndex)} is not a legal move for roll ${state.pendingRoll}. Legal indices: [${state.legalTokenIndices.join(', ')}]`,
        400,
      );
    }

    const roll = state.pendingRoll;
    const fromProgress = currentPlayer.tokens[tokenIndex]!;
    const toProgress = fromProgress === -1 ? 0 : fromProgress + roll;
    currentPlayer.tokens[tokenIndex] = toProgress;

    // Detect captures on shared outer track (0..50) excluding safe star tiles
    const captures: LudoCaptureRecord[] = [];
    if (toProgress >= 0 && toProgress <= 50) {
      const globalTile = (currentPlayer.startOffset + toProgress) % 52;
      if (!LUDO_SAFE_TILES.has(globalTile)) {
        for (const opponent of state.players) {
          if (opponent.playerId === currentPlayer.playerId) continue;
          for (let oppIdx = 0; oppIdx < opponent.tokens.length; oppIdx++) {
            const oppProgress = opponent.tokens[oppIdx]!;
            if (oppProgress >= 0 && oppProgress <= 50) {
              const oppTile = (opponent.startOffset + oppProgress) % 52;
              if (oppTile === globalTile) {
                opponent.tokens[oppIdx] = -1;
                captures.push({
                  capturedPlayerId: opponent.playerId,
                  capturedTokenIndex: oppIdx,
                  globalTile,
                });
              }
            }
          }
        }
      }
    }

    state.pendingRoll = null;
    state.legalTokenIndices = [];

    // Check win condition: all player tokens reached Home Triangle (56)
    const hasWon = currentPlayer.tokens.every((pos) => pos === LUDO_FINISH_PROGRESS);
    if (hasWon) {
      state.phase = 'FINISHED';
      state.winnerPlayerId = currentPlayer.playerId;
      state.lastEvent = {
        playerId: currentPlayer.playerId,
        action: 'move_token',
        roll,
        tokenIndex,
        fromProgress,
        toProgress,
        captures,
      };
      lobby.status = 'finished';
      lobby.finishedAt = new Date(this.now()).toISOString();
      lobby.winnerIds = [currentPlayer.playerId];
      const loserIds = state.players
        .filter((p) => p.playerId !== currentPlayer.playerId)
        .map((p) => p.playerId);
      const eloDeltas = this.applyEloOutcome([currentPlayer.playerId], loserIds);

      return {
        lobbyId: lobby.lobbyId,
        gameType: 'ludo',
        status: lobby.status,
        state: this.cloneGameState(state),
        eloDeltas,
      };
    }

    const bonusTurn = roll === 6 || toProgress === LUDO_FINISH_PROGRESS || captures.length > 0;
    state.lastEvent = {
      playerId: currentPlayer.playerId,
      action: 'move_token',
      roll,
      tokenIndex,
      fromProgress,
      toProgress,
      captures,
      bonusTurn,
    };

    if (bonusTurn) {
      state.consecutiveSixes = roll === 6 ? state.consecutiveSixes + 1 : 0;
      state.phase = 'ROLL';
      state.turnNumber += 1;
    } else {
      state.consecutiveSixes = 0;
      this.advanceLudoTurn(state);
    }

    return {
      lobbyId: lobby.lobbyId,
      gameType: 'ludo',
      status: lobby.status,
      state: this.cloneGameState(state),
    };
  }

  private handleWerewolfAction(
    lobby: VoicePartyLobby,
    state: WerewolfMatchState,
    action: GameActionInput,
  ): ActionExecutionResult {
    if (action.type === 'roll_dice' || action.type === 'move_token') {
      throw new QuantMaxGamingError(
        'INVALID_ACTION_FOR_GAME',
        `Action "${action.type}" is not valid for Werewolf`,
        400,
      );
    }

    const actor = state.players.find((p) => p.playerId === action.playerId)!;
    if (!actor.alive && action.type !== 'resolve_night' && action.type !== 'resolve_day') {
      throw new QuantMaxGamingError(
        'PLAYER_ELIMINATED',
        `Eliminated player "${actor.playerId}" cannot perform "${action.type}"`,
        409,
      );
    }

    if (state.phase === 'NIGHT') {
      if (action.type === 'day_vote' || action.type === 'resolve_day') {
        throw new QuantMaxGamingError(
          'INVALID_PHASE',
          `Action "${action.type}" cannot be performed during NIGHT phase`,
          400,
        );
      }

      let privateResult: Record<string, unknown> | undefined;

      if (action.type === 'night_kill') {
        if (actor.role !== 'werewolf') {
          throw new QuantMaxGamingError('FORBIDDEN_ACTION', 'Only alive werewolves may submit night_kill', 403);
        }
        const target = this.requireAliveWerewolfPlayer(state, action.targetPlayerId);
        if (target.role === 'werewolf') {
          throw new QuantMaxGamingError('ILLEGAL_TARGET', 'Werewolves cannot target a fellow werewolf', 400);
        }
        state.nightActions.killTarget = target.playerId;
        if (!state.nightActions.actedPlayerIds.includes(actor.playerId)) {
          state.nightActions.actedPlayerIds.push(actor.playerId);
        }
      } else if (action.type === 'night_protect') {
        if (actor.role !== 'doctor') {
          throw new QuantMaxGamingError('FORBIDDEN_ACTION', 'Only the alive doctor may submit night_protect', 403);
        }
        const target = this.requireAliveWerewolfPlayer(state, action.targetPlayerId);
        state.nightActions.protectTarget = target.playerId;
        if (!state.nightActions.actedPlayerIds.includes(actor.playerId)) {
          state.nightActions.actedPlayerIds.push(actor.playerId);
        }
      } else if (action.type === 'night_inspect') {
        if (actor.role !== 'seer') {
          throw new QuantMaxGamingError('FORBIDDEN_ACTION', 'Only the alive seer may submit night_inspect', 403);
        }
        const target = this.requireAliveWerewolfPlayer(state, action.targetPlayerId);
        if (target.playerId === actor.playerId) {
          throw new QuantMaxGamingError('ILLEGAL_TARGET', 'Seer cannot inspect themselves', 400);
        }
        state.nightActions.inspectTarget = target.playerId;
        if (!state.nightActions.actedPlayerIds.includes(actor.playerId)) {
          state.nightActions.actedPlayerIds.push(actor.playerId);
        }
        privateResult = {
          inspectedPlayerId: target.playerId,
          alignment: target.role === 'werewolf' ? 'werewolf' : 'village',
        };
      } else if (action.type === 'resolve_night') {
        if (!state.nightActions.killTarget) {
          throw new QuantMaxGamingError(
            'NIGHT_INCOMPLETE',
            'Werewolves must choose a night_kill target before resolving the night',
            400,
          );
        }
        const eloDeltas = this.resolveWerewolfNight(lobby, state);
        return {
          lobbyId: lobby.lobbyId,
          gameType: 'werewolf',
          status: lobby.status,
          state: this.cloneGameState(state),
          ...(eloDeltas ? { eloDeltas } : {}),
        };
      }

      // Auto-resolve night once werewolf kill + alive doctor (if any) + alive seer (if any) have acted
      const doctorAlive = state.players.some((p) => p.alive && p.role === 'doctor');
      const seerAlive = state.players.some((p) => p.alive && p.role === 'seer');
      const allNightRolesReady =
        state.nightActions.killTarget !== null &&
        (!doctorAlive || state.nightActions.protectTarget !== null) &&
        (!seerAlive || state.nightActions.inspectTarget !== null);

      let eloDeltas: Record<string, number> | undefined;
      if (allNightRolesReady) {
        eloDeltas = this.resolveWerewolfNight(lobby, state);
      }

      return {
        lobbyId: lobby.lobbyId,
        gameType: 'werewolf',
        status: lobby.status,
        state: this.cloneGameState(state),
        ...(privateResult ? { privateResult } : {}),
        ...(eloDeltas ? { eloDeltas } : {}),
      };
    }

    // DAY_VOTE phase
    if (
      action.type === 'night_kill' ||
      action.type === 'night_protect' ||
      action.type === 'night_inspect' ||
      action.type === 'resolve_night'
    ) {
      throw new QuantMaxGamingError(
        'INVALID_PHASE',
        `Action "${action.type}" cannot be performed during DAY_VOTE phase`,
        400,
      );
    }

    if (action.type === 'day_vote') {
      if (state.dayVotes[actor.playerId]) {
        throw new QuantMaxGamingError(
          'ALREADY_VOTED',
          `Player "${actor.playerId}" has already voted in round ${state.round}`,
          409,
        );
      }
      if (action.targetPlayerId !== 'abstain') {
        this.requireAliveWerewolfPlayer(state, action.targetPlayerId);
      }
      state.dayVotes[actor.playerId] = action.targetPlayerId;

      const aliveCount = state.players.filter((p) => p.alive).length;
      let eloDeltas: Record<string, number> | undefined;
      if (Object.keys(state.dayVotes).length >= aliveCount) {
        eloDeltas = this.resolveWerewolfDay(lobby, state);
      }

      return {
        lobbyId: lobby.lobbyId,
        gameType: 'werewolf',
        status: lobby.status,
        state: this.cloneGameState(state),
        ...(eloDeltas ? { eloDeltas } : {}),
      };
    }

    // resolve_day
    if (Object.keys(state.dayVotes).length === 0) {
      throw new QuantMaxGamingError('NO_VOTES_CAST', 'At least one day_vote is required before resolve_day', 400);
    }
    const eloDeltas = this.resolveWerewolfDay(lobby, state);
    return {
      lobbyId: lobby.lobbyId,
      gameType: 'werewolf',
      status: lobby.status,
      state: this.cloneGameState(state),
      ...(eloDeltas ? { eloDeltas } : {}),
    };
  }

  private resolveWerewolfNight(
    lobby: VoicePartyLobby,
    state: WerewolfMatchState,
  ): Record<string, number> | undefined {
    const killTarget = state.nightActions.killTarget;
    const protectTarget = state.nightActions.protectTarget;
    const savedByDoctor = Boolean(killTarget && killTarget === protectTarget);
    let eliminatedPlayerId: string | null = null;

    if (killTarget && !savedByDoctor) {
      const victim = state.players.find((p) => p.playerId === killTarget);
      if (victim && victim.alive) {
        victim.alive = false;
        eliminatedPlayerId = victim.playerId;
        state.eliminatedHistory.push({
          round: state.round,
          phase: 'NIGHT',
          playerId: victim.playerId,
          role: victim.role,
        });
      }
    }

    state.lastResolution = {
      round: state.round,
      phase: 'NIGHT',
      eliminatedPlayerId,
      savedByDoctor,
    };
    state.nightActions = {
      killTarget: null,
      protectTarget: null,
      inspectTarget: null,
      actedPlayerIds: [],
    };

    const winResult = this.checkWerewolfVictory(lobby, state);
    if (winResult) {
      return winResult;
    }

    state.phase = 'DAY_VOTE';
    state.dayVotes = {};
    return undefined;
  }

  private resolveWerewolfDay(
    lobby: VoicePartyLobby,
    state: WerewolfMatchState,
  ): Record<string, number> | undefined {
    const tally: Record<string, number> = {};
    for (const target of Object.values(state.dayVotes)) {
      if (target === 'abstain') continue;
      tally[target] = (tally[target] ?? 0) + 1;
    }

    let topCandidate: string | null = null;
    let topVotes = 0;
    let tie = false;

    for (const [candidate, votes] of Object.entries(tally)) {
      if (votes > topVotes) {
        topCandidate = candidate;
        topVotes = votes;
        tie = false;
      } else if (votes === topVotes && votes > 0) {
        tie = true;
      }
    }

    let eliminatedPlayerId: string | null = null;
    if (topCandidate && !tie) {
      const victim = state.players.find((p) => p.playerId === topCandidate);
      if (victim && victim.alive) {
        victim.alive = false;
        eliminatedPlayerId = victim.playerId;
        state.eliminatedHistory.push({
          round: state.round,
          phase: 'DAY_VOTE',
          playerId: victim.playerId,
          role: victim.role,
        });
      }
    }

    state.lastResolution = {
      round: state.round,
      phase: 'DAY_VOTE',
      eliminatedPlayerId,
      voteTally: tally,
      tie,
    };
    state.dayVotes = {};

    const winResult = this.checkWerewolfVictory(lobby, state);
    if (winResult) {
      return winResult;
    }

    state.round += 1;
    state.phase = 'NIGHT';
    return undefined;
  }

  private checkWerewolfVictory(
    lobby: VoicePartyLobby,
    state: WerewolfMatchState,
  ): Record<string, number> | undefined {
    const aliveWerewolves = state.players.filter((p) => p.alive && p.role === 'werewolf').length;
    const aliveVillage = state.players.filter((p) => p.alive && p.role !== 'werewolf').length;

    let winnerFaction: WerewolfFaction | null = null;
    if (aliveWerewolves === 0) {
      winnerFaction = 'village';
    } else if (aliveWerewolves >= aliveVillage) {
      winnerFaction = 'werewolves';
    }

    if (!winnerFaction) return undefined;

    state.winnerFaction = winnerFaction;
    state.phase = 'FINISHED';
    lobby.status = 'finished';
    lobby.finishedAt = new Date(this.now()).toISOString();

    const winners = state.players
      .filter((p) => (winnerFaction === 'werewolves' ? p.role === 'werewolf' : p.role !== 'werewolf'))
      .map((p) => p.playerId);
    const losers = state.players
      .filter((p) => !winners.includes(p.playerId))
      .map((p) => p.playerId);

    lobby.winnerIds = winners;
    return this.applyEloOutcome(winners, losers);
  }

  private requireAliveWerewolfPlayer(state: WerewolfMatchState, playerId: string): WerewolfPlayerState {
    const target = state.players.find((p) => p.playerId === playerId);
    if (!target) {
      throw new QuantMaxGamingError('ILLEGAL_TARGET', `Target player "${playerId}" not found in match`, 400);
    }
    if (!target.alive) {
      throw new QuantMaxGamingError('ILLEGAL_TARGET', `Target player "${playerId}" is already eliminated`, 400);
    }
    return target;
  }

  private computeLegalLudoMoves(player: LudoPlayerState, roll: number): number[] {
    const legal: number[] = [];
    for (let i = 0; i < player.tokens.length; i++) {
      const pos = player.tokens[i]!;
      if (pos === -1) {
        if (roll === 6) legal.push(i);
      } else if (pos < LUDO_FINISH_PROGRESS && pos + roll <= LUDO_FINISH_PROGRESS) {
        legal.push(i);
      }
    }
    return legal;
  }

  private advanceLudoTurn(state: LudoMatchState): void {
    state.currentTurnIndex = (state.currentTurnIndex + 1) % state.players.length;
    state.currentTurnPlayerId = state.players[state.currentTurnIndex]!.playerId;
    state.phase = 'ROLL';
    state.turnNumber += 1;
  }

  private rollDiceForLobby(lobbyId: string): number {
    const queue = this.lobbyRollQueues.get(lobbyId);
    if (queue && queue.length > 0) {
      return queue.shift()!;
    }
    const rolled = this.defaultDiceRoller();
    if (!Number.isInteger(rolled) || rolled < 1 || rolled > 6) {
      throw new QuantMaxGamingError('DICE_ENGINE_ERROR', 'Dice roller returned invalid value', 500);
    }
    return rolled;
  }

  private ensureLeaderboardEntry(playerId: string): EloLeaderboardEntry {
    let entry = this.leaderboard.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        rating: DEFAULT_ELO,
        wins: 0,
        losses: 0,
        matchesPlayed: 0,
        updatedAt: new Date(this.now()).toISOString(),
      };
      this.leaderboard.set(playerId, entry);
    }
    return entry;
  }

  private applyEloOutcome(winnerIds: string[], loserIds: string[]): Record<string, number> {
    if (winnerIds.length === 0 || loserIds.length === 0) return {};

    const winnerAvg =
      winnerIds.reduce((sum, id) => sum + this.ensureLeaderboardEntry(id).rating, 0) / winnerIds.length;
    const loserAvg =
      loserIds.reduce((sum, id) => sum + this.ensureLeaderboardEntry(id).rating, 0) / loserIds.length;

    const deltas: Record<string, number> = {};
    const updatedAt = new Date(this.now()).toISOString();

    for (const id of winnerIds) {
      const entry = this.ensureLeaderboardEntry(id);
      const expected = 1 / (1 + Math.pow(10, (loserAvg - entry.rating) / 400));
      const delta = Math.max(1, Math.round(ELO_K_FACTOR * (1 - expected)));
      entry.rating += delta;
      entry.wins += 1;
      entry.matchesPlayed += 1;
      entry.updatedAt = updatedAt;
      deltas[id] = delta;
    }

    for (const id of loserIds) {
      const entry = this.ensureLeaderboardEntry(id);
      const expected = 1 / (1 + Math.pow(10, (winnerAvg - entry.rating) / 400));
      const delta = -Math.max(1, Math.round(ELO_K_FACTOR * expected));
      entry.rating = Math.max(100, entry.rating + delta);
      entry.losses += 1;
      entry.matchesPlayed += 1;
      entry.updatedAt = updatedAt;
      deltas[id] = delta;
    }

    return deltas;
  }

  private cloneGameState<T extends GameMatchState>(state: T): T {
    return structuredClone(state);
  }

  private cloneLobby(lobby: VoicePartyLobby): VoicePartyLobby {
    return structuredClone(lobby);
  }
}
