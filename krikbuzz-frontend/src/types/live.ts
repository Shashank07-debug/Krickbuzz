import type { BallView, BucketLabel, MatchSummary } from './match';

export interface CommentaryMessage {
  type: 'commentary';
  ballSeq: number;
  text: string;
}

export interface HeartbeatMessage {
  type: 'heartbeat';
  matchId: string;
  latestSeq: number;
  ts: string;
}

export interface ChatMessage {
  type: 'chat';
  id: number;
  name: string;
  text: string;
  createdAt: string;
}

export interface OverScoredMessage {
  type: 'over_scored';
  matchId: string;
  innings: number;
  over: number;
  runs: number;
  bucket: BucketLabel;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  points: number;
  correct: number;
}

export interface LeaderboardMessage {
  type: 'leaderboard';
  matchId: string;
  rows: LeaderboardRow[];
}

export interface FavouriteRow {
  rank: number;
  playerId: number;
  name: string;
  team: string;
  votes: number;
}

export interface FavouritesMessage {
  type: 'favourites';
  matchId: string;
  rows: FavouriteRow[];
}

export type WsServerMessage =
  | BallView
  | CommentaryMessage
  | HeartbeatMessage
  | ChatMessage
  | MatchSummary
  | OverScoredMessage
  | LeaderboardMessage
  | FavouritesMessage;

export function parseWsMessage(raw: string): WsServerMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    switch (obj.type) {
      case 'ball':
        if (typeof obj.seq !== 'number' || typeof obj.innings !== 'number' || typeof obj.over !== 'number') {
          return null;
        }
        return obj as unknown as BallView;
      case 'commentary':
        if (typeof obj.ballSeq !== 'number' || typeof obj.text !== 'string') {
          return null;
        }
        return obj as unknown as CommentaryMessage;
      case 'heartbeat':
        if (typeof obj.latestSeq !== 'number') {
          return null;
        }
        return obj as unknown as HeartbeatMessage;
      case 'chat':
        if (typeof obj.id !== 'number' || typeof obj.text !== 'string') {
          return null;
        }
        return obj as unknown as ChatMessage;
      case 'summary':
        if (typeof obj.innings !== 'number' || typeof obj.summary !== 'string') {
          return null;
        }
        return obj as unknown as MatchSummary;
      case 'over_scored':
        if (
          typeof obj.innings !== 'number' ||
          typeof obj.over !== 'number' ||
          typeof obj.runs !== 'number'
        ) {
          return null;
        }
        return obj as unknown as OverScoredMessage;
      case 'leaderboard':
        if (!Array.isArray(obj.rows)) {
          return null;
        }
        return obj as unknown as LeaderboardMessage;
      case 'favourites':
        if (!Array.isArray(obj.rows) || typeof obj.matchId !== 'string') {
          return null;
        }
        return obj as unknown as FavouritesMessage;
      default:
        return null;
    }
  } catch {
    return null;
  }
}
