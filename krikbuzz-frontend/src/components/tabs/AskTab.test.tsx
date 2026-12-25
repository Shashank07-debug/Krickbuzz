import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AskTab } from './AskTab';

interface MockResultEvent {
  results: Array<{ isFinal: boolean; 0: { transcript: string } }>;
}

class MockSpeechRecognition {
  static lastInstance: MockSpeechRecognition | null = null;
  lang = '';
  interimResults = false;
  maxAlternatives = 1;
  started = false;
  stopped = false;
  onresult: ((e: MockResultEvent) => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    MockSpeechRecognition.lastInstance = this;
  }

  start(): void {
    this.started = true;
  }

  stop(): void {
    this.stopped = true;
  }
}

describe('AskTab voice requirements', () => {
  const originalFetch = globalThis.fetch;
  const originalSR = (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  const originalWebkitSR = (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  const originalTTS = (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
  const originalUtter = (window as unknown as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;

  beforeEach(() => {
    MockSpeechRecognition.lastInstance = null;
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = MockSpeechRecognition;
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = undefined;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalSR === undefined) {
      delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    } else {
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = originalSR;
    }
    if (originalWebkitSR === undefined) {
      delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    } else {
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = originalWebkitSR;
    }
    if (originalTTS === undefined) {
      delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
    } else {
      (window as unknown as { speechSynthesis?: unknown }).speechSynthesis = originalTTS;
    }
    if (originalUtter === undefined) {
      delete (window as unknown as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    } else {
      (window as unknown as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = originalUtter;
    }
    vi.restoreAllMocks();
  });

  it('shows interim text, uses en-IN, sends final transcript once (clamped to 200 chars)', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ answer: 'Score is 24/0 after 2.2 overs.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    globalThis.fetch = fetchMock;

    render(<AskTab matchId="demo" />);
    expect(screen.getByText(/browser's speech service/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ask with voice' }));
    const rec = MockSpeechRecognition.lastInstance;
    expect(rec).not.toBeNull();
    expect(rec?.lang).toBe('en-IN');
    expect(rec?.interimResults).toBe(true);
    expect(screen.getByText('Listening')).toBeInTheDocument();

    act(() => {
      rec?.onresult?.({ results: [{ isFinal: false, 0: { transcript: 'what is the' } }] });
    });
    expect(screen.getByText(/Heard: what is the/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    const longFinal = 'what is the score '.repeat(20);
    act(() => {
      rec?.onresult?.({ results: [{ isFinal: true, 0: { transcript: longFinal } }] });
      // Second duplicate final event & onend must NOT re-send
      rec?.onresult?.({ results: [{ isFinal: true, 0: { transcript: longFinal } }] });
      rec?.onend?.();
    });

    await waitFor(() => {
      expect(screen.getByText('Score is 24/0 after 2.2 overs.')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { question: string };
    expect(body.question.length).toBeLessThanOrEqual(200);
    expect(body.question.length).toBeGreaterThan(0);
  });

  it('shows plain permission denied message on not-allowed error', () => {
    render(<AskTab matchId="demo" />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask with voice' }));
    const rec = MockSpeechRecognition.lastInstance;

    act(() => {
      rec?.onerror?.({ error: 'not-allowed' });
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/permission denied/i);
    expect(screen.getByText('Error')).toBeInTheDocument();
  });

  it('hides mic button and speech notice when SpeechRecognition is unsupported', () => {
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = undefined;
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = undefined;

    render(<AskTab matchId="demo" />);
    expect(screen.queryByRole('button', { name: 'Ask with voice' })).toBeNull();
    expect(screen.queryByText(/browser's speech service/i)).toBeNull();
  });

  it('stops recognition and read-aloud on unmount and when page is hidden', () => {
    const cancelSpy = vi.fn();
    (window as unknown as { speechSynthesis?: unknown }).speechSynthesis = {
      cancel: cancelSpy,
      speak: vi.fn(),
    };

    const { unmount } = render(<AskTab matchId="demo" />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask with voice' }));
    const rec = MockSpeechRecognition.lastInstance;

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(cancelSpy).toHaveBeenCalled();
    expect(rec?.stopped).toBe(true);

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Ask with voice' }));
    const rec2 = MockSpeechRecognition.lastInstance;
    const cancelsBeforeUnmount = cancelSpy.mock.calls.length;

    unmount();
    expect(rec2?.stopped).toBe(true);
    expect(cancelSpy.mock.calls.length).toBeGreaterThan(cancelsBeforeUnmount);
  });
});
