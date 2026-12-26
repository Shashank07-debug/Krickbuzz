import type { LineupPlayer, LineupsResponse } from '../types/match';

export type PlayerLookupMap = Map<string, LineupPlayer>;

export function buildPlayerLookup(lineups: LineupsResponse | undefined): PlayerLookupMap {
  const map: PlayerLookupMap = new Map();
  if (!lineups?.teams) return map;
  for (const team of lineups.teams) {
    for (const player of team.players) {
      map.set(player.name.trim().toLowerCase(), player);
    }
  }
  return map;
}

export function resolvePlayerId(name: string, lookup: PlayerLookupMap | undefined): number | null {
  if (!lookup || !name) return null;
  const hit = lookup.get(name.trim().toLowerCase());
  return hit ? hit.id : null;
}

export function getPlayerFromLineups(
  lineups: LineupsResponse | undefined,
  playerId: number
): LineupPlayer | null {
  if (!lineups?.teams) return null;
  for (const team of lineups.teams) {
    const found = team.players.find((p) => p.id === playerId);
    if (found) return found;
  }
  return null;
}
