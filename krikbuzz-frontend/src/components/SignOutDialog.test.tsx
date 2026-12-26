import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignOutDialog } from './SignOutDialog';
import { HubPage } from '../pages/HubPage';
import { useAuthStore } from '../stores/useAuthStore';
import { useFavouriteStore } from '../stores/useFavouriteStore';
import * as apiModule from '../lib/api';

function makeValidJwt(): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${btoa(JSON.stringify({ alg: 'HS256' }))}.${btoa(
    JSON.stringify({ sub: '7', role: 'FAN', exp })
  )}.sig`;
}

function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open trigger
      </button>
      <SignOutDialog
        open={open}
        userName="Kabir"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          onConfirm();
        }}
      />
    </div>
  );
}

describe('SignOutDialog', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useFavouriteStore.getState().resetForMatch('demo');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('focuses "Stay signed in" by default, traps Tab, cancels on button/Escape/backdrop, and restores focus', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    const trigger = screen.getByRole('button', { name: 'Open trigger' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Sign out of Krikbuzz?');

    const stayBtn = screen.getByRole('button', { name: 'Stay signed in' });
    const confirmBtn = screen.getByRole('button', { name: 'Sign out' });
    expect(document.activeElement).toBe(stayBtn);

    // Focus trap forward/backward
    confirmBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(stayBtn);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(confirmBtn);

    // Cancel via "Stay signed in"
    fireEvent.click(stayBtn);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);

    // Cancel via Escape
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);

    // Cancel via backdrop click
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('alertdialog').parentElement!);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });

  it('confirms sign-out when clicking "Sign out"', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole('button', { name: 'Open trigger' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('requires confirmation on HubPage and stays on page after signing out', async () => {
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([]);
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 7,
      email: 'fan@example.com',
      name: 'Kabir',
      role: 'FAN',
    });
    useFavouriteStore.getState().setMyPlayerId('demo', 208);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/']}>
          <HubPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const signOutTrigger = await screen.findByRole('button', { name: 'Sign out Kabir' });
    fireEvent.click(signOutTrigger);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Sign out of Krikbuzz?');
    expect(useAuthStore.getState().token).not.toBeNull();

    // Cancel keeps user signed in
    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }));
    expect(useAuthStore.getState().token).not.toBeNull();

    // Reopen and confirm -> logs out, clears favourite pick, stays on HubPage
    fireEvent.click(signOutTrigger);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(useAuthStore.getState().token).toBeNull();
    expect(useFavouriteStore.getState().myPlayerId).toBeNull();
    expect(screen.getByRole('heading', { name: /live matches/i })).toBeInTheDocument();
  });

  it('automatic 401 session expiry logs out immediately without showing any confirmation dialog', async () => {
    vi.spyOn(apiModule, 'fetchMatches').mockResolvedValue([]);
    useAuthStore.getState().setSession(makeValidJwt(), {
      id: 7,
      email: 'fan@example.com',
      name: 'Kabir',
      role: 'FAN',
    });
    useFavouriteStore.getState().setMyPlayerId('demo', 208);
    globalThis.fetch = vi.fn(async () => new Response('', { status: 401 }));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/']}>
          <HubPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await act(async () => {
      await useAuthStore.getState().verifySession();
    });

    await waitFor(() => {
      expect(useAuthStore.getState().token).toBeNull();
    });
    expect(useFavouriteStore.getState().myPlayerId).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
