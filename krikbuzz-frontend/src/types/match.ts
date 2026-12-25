export type MatchStatus = 'LIVE' | 'PAUSED';
export type ExtraType = 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE';
export type WicketType = 'BOWLED' | 'CAUGHT' | 'LBW' | 'RUN_OUT' | 'STUMPED';
export type BucketLabel = '0-5' | '6-10' | '11+';
export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline' | 'preview';

export interface Score {
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
}

export interface Batters {
  striker: string;
  nonStriker: string;
}

export interface OverRef {
  innings: number;
  over: number;
}

export interface MatchView {
  id: string;
  teamA: string;
  teamB: string;
  status: MatchStatus;
  innings: number;
  over: number;
  lastSeq: number;
  score: Score;
  batters: Batters;
  bowler: string;
  nextPredictableOver: OverRef;
}

export interface BallView {
  type: 'ball';
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  legal: boolean;
  runsBat: number;
  extras: number;
  extraType: ExtraType | null;
  wicket: boolean;
  wicketType: WicketType | null;
  dismissed: string | null;
  batter: string;
  nonStriker: string;
  bowler: string;
  commentary: string | null;
  score: Score;
}

export interface MatchSummary {
  type: 'summary';
  innings: number;
  summary: string;
  highlights: string[];
}

export type MatchTab = 'feed' | 'predict' | 'chat' | 'ask' | 'stats';
