import { AdAnalyticsSummary, AdBoardSlot, Direction, KickOutcome, LeaderboardEntry, TurnRole } from '../types';

export interface ServerProfile {
  name: string;
  country?: string;
  elo: number;
  streak: number;
  wins: number;
  losses: number;
  motto: string;
  jerseyColor: string;
  jerseyNumber?: string;
  kickHistory: Direction[];
  keepHistory: Direction[];
}

export interface ServerOpponent {
  name: string;
  country?: string;
  elo: number;
  streak: number;
  motto: string;
  jerseyColor: string;
  jerseyNumber?: string;
  isBot: boolean;
  kickHistory: Direction[];
  keepHistory: Direction[];
}

export type ServerEvent =
  | {
      type: 'server_state';
      onlineCount: number;
      activeMatches: number;
      leaderboardAll: LeaderboardEntry[];
      leaderboardDaily: LeaderboardEntry[];
      champion: LeaderboardEntry;
      adBoards?: AdBoardSlot[];
      adSummary?: AdAnalyticsSummary;
    }
  | { type: 'profile_sync'; profile: ServerProfile }
  | { type: 'match_status'; status: string; message: string; opponentName?: string }
  | { type: 'room_created'; code: string }
  | { type: 'room_error'; message: string; errorCode?: string; roomCode?: string }
  | {
      type: 'match_start';
      matchId: string;
      isBot: boolean;
      roomCode: string | null;
      yourSeat: number;
      yourRole: TurnRole;
      turnIndex: number;
      roundNumber: number;
      timeLeft: number;
      yourProfile: ServerProfile;
      opponent: ServerOpponent;
    }
  | {
      type: 'turn_start';
      turnIndex: number;
      roundNumber: number;
      yourRole: TurnRole;
      timeLeft: number;
      yourKickHistory: Direction[];
      yourKeepHistory: Direction[];
      opponentKickHistory: Direction[];
      opponentKeepHistory: Direction[];
    }
  | { type: 'timer_tick'; timeLeft: number }
  | { type: 'opponent_locked' }
  | { type: 'opponent_taunt'; text: string }
  | {
      type: 'turn_result';
      turnIndex: number;
      roundNumber: number;
      kickerWorldDir: Direction;
      keeperWorldDir: Direction;
      outcome: KickOutcome;
      yourRole: TurnRole;
      yourShots: KickOutcome[];
      opponentShots: KickOutcome[];
      nextAction: 'next_turn' | 'match_over';
    }
  | {
      type: 'match_over';
      winner: 'you' | 'opponent';
      yourScore: number;
      opponentScore: number;
      eloDelta: number;
      newElo: number;
      newStreak: number;
      newWins: number;
      newLosses: number;
      reason?: string;
    };

type EventHandler = (ev: ServerEvent) => void;
type StatusHandler = (connected: boolean) => void;

export class PvpClient {
  private ws: WebSocket | null = null;
  private onEvent: EventHandler;
  private onStatus: StatusHandler;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private pendingQueue: string[] = [];

  constructor(onEvent: EventHandler, onStatus: StatusHandler) {
    this.onEvent = onEvent;
    this.onStatus = onStatus;
    this.connect();
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private connect() {
    if (this.disposed) return;
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.onStatus(true);
        while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
          ws.send(this.pendingQueue.shift()!);
        }
      };

      ws.onmessage = (e) => {
        try {
          const parsed = JSON.parse(String(e.data)) as ServerEvent;
          this.onEvent(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.onStatus(false);
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      this.onStatus(false);
      if (!this.disposed) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
      }
    }
  }

  private sendRaw(payload: Record<string, unknown>) {
    const serialized = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(serialized);
    } else {
      this.pendingQueue.push(serialized);
      if (this.pendingQueue.length > 20) this.pendingQueue.shift();
    }
  }

  public hello(
    name: string,
    motto: string,
    country: string,
    jerseyColor?: string,
    jerseyNumber?: string,
    lang?: string,
  ) {
    this.sendRaw({ type: 'hello', name, motto, country, jerseyColor, jerseyNumber, lang });
  }

  public quickMatch(
    name: string,
    motto: string,
    country: string,
    jerseyColor?: string,
    jerseyNumber?: string,
    lang?: string,
  ) {
    this.sendRaw({ type: 'quick_match', name, motto, country, jerseyColor, jerseyNumber, lang });
  }

  public cancelMatch() {
    this.sendRaw({ type: 'cancel_match' });
  }

  public createRoom(
    name: string,
    motto: string,
    country: string,
    jerseyColor?: string,
    jerseyNumber?: string,
    lang?: string,
  ) {
    this.sendRaw({ type: 'create_room', name, motto, country, jerseyColor, jerseyNumber, lang });
  }

  public joinRoom(
    code: string,
    name: string,
    motto: string,
    country: string,
    jerseyColor?: string,
    jerseyNumber?: string,
    lang?: string,
  ) {
    this.sendRaw({ type: 'join_room', code, name, motto, country, jerseyColor, jerseyNumber, lang });
  }

  public sendPick(direction: Direction, lock: boolean) {
    this.sendRaw({ type: 'pick', direction, lock });
  }

  public sendTaunt(text: string) {
    this.sendRaw({ type: 'taunt', text });
  }

  public leaveMatch() {
    this.sendRaw({ type: 'leave_match' });
  }

  public dispose() {
    this.disposed = true;
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
