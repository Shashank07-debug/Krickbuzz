import { create } from 'zustand';
import { ApiError, apiMe, type UserDto } from '../lib/api';
import { useFavouriteStore } from './useFavouriteStore';

const AUTH_STORAGE_KEY = 'krikbuzz:auth';

interface StoredAuth {
  token: string;
  user: UserDto;
}

export function isJwtExpired(token: string, nowMs: number = Date.now()): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= nowMs;
  } catch {
    return false;
  }
}

function readStoredAuth(): StoredAuth | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuth>;
    if (!parsed.token || !parsed.user || typeof parsed.user.id !== 'number') {
      return null;
    }
    if (isJwtExpired(parsed.token)) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return { token: parsed.token, user: parsed.user };
  } catch {
    return null;
  }
}

function writeStoredAuth(auth: StoredAuth | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!auth) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    }
  } catch {
    // ignore storage errors
  }
}

export interface AuthStoreState {
  token: string | null;
  user: UserDto | null;
  hydrated: boolean;
  notice: string | null;

  setSession: (token: string, user: UserDto) => void;
  logout: (notice?: string) => void;
  clearNotice: () => void;
  verifySession: () => Promise<void>;
}

const initial = readStoredAuth();

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  token: initial?.token ?? null,
  user: initial?.user ?? null,
  hydrated: true,
  notice: null,

  setSession: (token, user) => {
    writeStoredAuth({ token, user });
    set({ token, user, notice: null });
  },

  logout: (notice) => {
    writeStoredAuth(null);
    useFavouriteStore.getState().clearMyVote();
    set({ token: null, user: null, notice: notice ?? null });
  },

  clearNotice: () => set({ notice: null }),

  verifySession: async () => {
    const token = get().token;
    if (!token) return;
    if (isJwtExpired(token)) {
      get().logout('Your session expired. Sign in again to chat or predict.');
      return;
    }
    try {
      const user = await apiMe(token);
      writeStoredAuth({ token, user });
      set({ user });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        get().logout('Your session expired. Sign in again to chat or predict.');
      }
    }
  },
}));
