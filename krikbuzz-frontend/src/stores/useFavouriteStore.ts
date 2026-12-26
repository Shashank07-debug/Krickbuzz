import { create } from 'zustand';
import type { FavouriteRow } from '../types/live';

export interface FavouriteStoreState {
  matchId: string | null;
  rows: FavouriteRow[];
  myPlayerId: number | null;
  loaded: boolean;

  resetForMatch: (matchId: string) => void;
  setFavourites: (matchId: string, rows: FavouriteRow[]) => void;
  setMyPlayerId: (matchId: string, playerId: number | null) => void;
  ingestLiveFavourites: (matchId: string, rows: FavouriteRow[]) => void;
  clearMyVote: () => void;
}

export const useFavouriteStore = create<FavouriteStoreState>((set, get) => ({
  matchId: null,
  rows: [],
  myPlayerId: null,
  loaded: false,

  resetForMatch: (matchId) =>
    set({
      matchId,
      rows: [],
      myPlayerId: null,
      loaded: false,
    }),

  setFavourites: (matchId, rows) => {
    if (get().matchId && get().matchId !== matchId) return;
    set({ matchId, rows, loaded: true });
  },

  setMyPlayerId: (matchId, myPlayerId) => {
    if (get().matchId && get().matchId !== matchId) return;
    set({ matchId, myPlayerId });
  },

  ingestLiveFavourites: (matchId, rows) => {
    if (get().matchId !== matchId) return;
    set({ rows, loaded: true });
  },

  clearMyVote: () => set({ myPlayerId: null }),
}));
