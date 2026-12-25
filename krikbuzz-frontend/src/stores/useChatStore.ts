import { create } from 'zustand';
import type { ChatMessage } from '../types/live';

export interface DisplayChatMessage {
  key: string;
  id: number | null;
  tempId?: string;
  name: string;
  text: string;
  createdAt: string;
  status: 'confirmed' | 'sending';
}

export interface ChatStoreState {
  matchId: string | null;
  messages: DisplayChatMessage[];
  loaded: boolean;
  loading: boolean;
  error: string | null;

  resetForMatch: (matchId: string) => void;
  setHistory: (matchId: string, messages: ChatMessage[]) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  ingestLiveMessage: (msg: ChatMessage) => void;
  addOptimistic: (tempId: string, name: string, text: string) => void;
  confirmOptimistic: (tempId: string, serverMsg: ChatMessage) => void;
  rollbackOptimistic: (tempId: string) => void;
}

const MAX_MESSAGES = 100;

function toDisplay(m: ChatMessage): DisplayChatMessage {
  return {
    key: `srv-${m.id}`,
    id: m.id,
    name: m.name,
    text: m.text,
    createdAt: m.createdAt,
    status: 'confirmed',
  };
}

export const useChatStore = create<ChatStoreState>((set, get) => ({
  matchId: null,
  messages: [],
  loaded: false,
  loading: false,
  error: null,

  resetForMatch: (matchId) =>
    set({
      matchId,
      messages: [],
      loaded: false,
      loading: false,
      error: null,
    }),

  setHistory: (matchId, incoming) => {
    const state = get();
    if (state.matchId && state.matchId !== matchId) return;
    const byId = new Map<number, DisplayChatMessage>();
    for (const m of incoming) {
      byId.set(m.id, toDisplay(m));
    }
    // Keep any live messages or optimistic messages that arrived during history fetch
    const extras: DisplayChatMessage[] = [];
    for (const existing of state.messages) {
      if (existing.id !== null) {
        if (!byId.has(existing.id)) byId.set(existing.id, existing);
      } else {
        extras.push(existing);
      }
    }
    const merged = [...Array.from(byId.values()).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)), ...extras].slice(
      -MAX_MESSAGES
    );
    set({ matchId, messages: merged, loaded: true, loading: false, error: null });
  },

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error, loading: false }),

  ingestLiveMessage: (msg) => {
    const state = get();
    if (state.messages.some((m) => m.id === msg.id)) return;
    set({
      messages: [...state.messages, toDisplay(msg)].slice(-MAX_MESSAGES),
    });
  },

  addOptimistic: (tempId, name, text) => {
    const item: DisplayChatMessage = {
      key: tempId,
      id: null,
      tempId,
      name,
      text,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    set((s) => ({
      messages: [...s.messages, item].slice(-MAX_MESSAGES),
    }));
  },

  confirmOptimistic: (tempId, serverMsg) => {
    set((s) => {
      const alreadyHasServer = s.messages.some((m) => m.id === serverMsg.id);
      if (alreadyHasServer) {
        // WS echo arrived first — drop the temporary row
        return {
          messages: s.messages.filter((m) => m.tempId !== tempId),
        };
      }
      return {
        messages: s.messages.map((m) =>
          m.tempId === tempId ? toDisplay(serverMsg) : m
        ),
      };
    });
  },

  rollbackOptimistic: (tempId) => {
    set((s) => ({
      messages: s.messages.filter((m) => m.tempId !== tempId),
    }));
  },
}));
