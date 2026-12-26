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

export type PlayerRole = 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';

export interface LineupPlayer {
  id: number;
  name: string;
  role: PlayerRole;
  battingOrder: number;
}

export interface LineupTeam {
  name: string;
  code: string;
  players: LineupPlayer[];
}

export interface LineupsResponse {
  teams: LineupTeam[];
}

export interface ScorecardBattingRow {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  howOut: string | null;
}

export interface ScorecardBowlingRow {
  name: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface ScorecardInnings {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  card: {
    batting: ScorecardBattingRow[];
    bowling: ScorecardBowlingRow[];
    total: number;
    wickets: number;
    overs: string;
    extras: number;
  };
  yetToBat: string[];
}

export interface ScorecardResponse {
  innings: ScorecardInnings[];
}

export interface PlayerCardResponse {
  id: number;
  name: string;
  team: string;
  teamCode: string;
  role: PlayerRole;
  inXi: boolean;
  statsSource: string;
  batting: {
    balls: number;
    runs: number;
    fours: number;
    sixes: number;
    dismissals: number;
    strikeRate: number;
  };
  bowling: {
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  };
  favouriteVotes: number;
}
