import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BallView, MatchSummary } from '../types/match';
import { BallFeed, MAX_RENDERED_BALLS, NEW_BALLS_SCROLL_THRESHOLD } from './BallFeed';

function makeBall(seq: number, overrides: Partial<BallView> = {}): BallView {
  const over = Math.floor((seq - 1) / 6) + 1;
  const ballInOver = ((seq - 1) % 6) + 1;
  return {
    type: 'ball',
    seq,
    innings: 1,
    over,
    ballInOver,
    legal: true,
    runsBat: 1,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
    dismissed: null,
    batter: 'Arjun Rao',
    nonStriker: 'Vikram Sethi',
    bowler: 'Sourav Das',
    commentary: `Ball ${seq} commentary`,
    score: { runs: seq, wickets: 0, overs: `${over - 1}.${ballInOver}`, runRate: 6 },
    ...overrides,
  };
}

function setScrollY(y: number) {
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: y,
  });
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
}

describe('BallFeed freeze, apply, and 150-ball cap', () => {
  const originalScrollTo = window.scrollTo;

  beforeEach(() => {
    setScrollY(0);
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    window.scrollTo = originalScrollTo;
    vi.restoreAllMocks();
  });

  it('shows live balls immediately when at the top', () => {
    const { rerender } = render(<BallFeed balls={[makeBall(1), makeBall(2)]} summary={null} />);
    expect(screen.getByText('Ball 2 commentary')).toBeInTheDocument();

    rerender(<BallFeed balls={[makeBall(1), makeBall(2), makeBall(3)]} summary={null} />);
    expect(screen.getByText('Ball 3 commentary')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new ball/i })).toBeNull();
  });

  it('freezes visible balls and commentary while scrolled away and counts new balls', () => {
    const initial = [makeBall(1, { commentary: null }), makeBall(2)];
    const { rerender } = render(<BallFeed balls={initial} summary={null} />);

    // Scroll past threshold -> freeze snapshot
    setScrollY(NEW_BALLS_SCROLL_THRESHOLD + 60);

    // Incoming new balls + commentary replacement for ball 1 (already in frozen list)
    const updated = [
      makeBall(1, { commentary: 'Updated much longer commentary for ball 1' }),
      makeBall(2),
      makeBall(3),
      makeBall(4),
    ];
    rerender(<BallFeed balls={updated} summary={null} />);

    // Frozen list must NOT prepend balls 3 & 4 or mutate ball 1's text while reading
    expect(screen.queryByText('Ball 3 commentary')).toBeNull();
    expect(screen.queryByText('Ball 4 commentary')).toBeNull();
    expect(screen.queryByText('Updated much longer commentary for ball 1')).toBeNull();
    expect(screen.getByText(/awaiting commentary/i)).toBeInTheDocument();

    // Pill reports exact count of new balls waiting
    expect(screen.getByRole('button', { name: /2 new balls/i })).toBeInTheDocument();
  });

  it('uses singular wording for 1 new ball and freezes summary changes too', () => {
    const s1: MatchSummary = {
      type: 'summary',
      innings: 1,
      summary: 'Old summary text',
      highlights: ['H1'],
    };
    const s2: MatchSummary = {
      type: 'summary',
      innings: 1,
      summary: 'New summary text',
      highlights: ['H2'],
    };
    const { rerender } = render(<BallFeed balls={[makeBall(1)]} summary={s1} />);
    setScrollY(300);

    rerender(<BallFeed balls={[makeBall(1), makeBall(2)]} summary={s2} />);
    expect(screen.getByText('Old summary text')).toBeInTheDocument();
    expect(screen.queryByText('New summary text')).toBeNull();
    expect(screen.getByRole('button', { name: /1 new ball$/i })).toBeInTheDocument();
  });

  it('applies queued balls and updated commentary when tapping "N new balls" pill', () => {
    const { rerender } = render(
      <BallFeed balls={[makeBall(1, { commentary: null }), makeBall(2)]} summary={null} />
    );
    setScrollY(400);

    rerender(
      <BallFeed
        balls={[
          makeBall(1, { commentary: 'Ball 1 updated commentary' }),
          makeBall(2),
          makeBall(3),
          makeBall(4),
          makeBall(5),
        ]}
        summary={null}
      />
    );

    const pill = screen.getByRole('button', { name: /3 new balls/i });
    fireEvent.click(pill);

    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    expect(screen.getByText('Ball 5 commentary')).toBeInTheDocument();
    expect(screen.getByText('Ball 1 updated commentary')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new ball/i })).toBeNull();
  });

  it('applies queued balls when fan scrolls back to top', () => {
    const { rerender } = render(<BallFeed balls={[makeBall(1), makeBall(2)]} summary={null} />);
    setScrollY(320);

    rerender(<BallFeed balls={[makeBall(1), makeBall(2), makeBall(3)]} summary={null} />);
    expect(screen.queryByText('Ball 3 commentary')).toBeNull();

    setScrollY(40);
    expect(screen.getByText('Ball 3 commentary')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /new ball/i })).toBeNull();
  });

  it('clears frozen snapshot if simulator seq goes backwards (DB reset)', () => {
    const { rerender } = render(<BallFeed balls={[makeBall(50), makeBall(51)]} summary={null} />);
    setScrollY(280);

    rerender(<BallFeed balls={[makeBall(1), makeBall(2)]} summary={null} />);
    expect(screen.getByText('Ball 2 commentary')).toBeInTheDocument();
    expect(screen.queryByText('Ball 51 commentary')).toBeNull();
    expect(screen.queryByRole('button', { name: /new ball/i })).toBeNull();
  });

  it('caps rendered feed items at the latest 150 balls', () => {
    const many = Array.from({ length: MAX_RENDERED_BALLS + 30 }, (_, i) => makeBall(i + 1));
    const { container } = render(<BallFeed balls={many} summary={null} />);
    const rendered = container.querySelectorAll('article[data-seq]');
    expect(rendered).toHaveLength(MAX_RENDERED_BALLS);
    expect(rendered[0]?.getAttribute('data-seq')).toBe(String(MAX_RENDERED_BALLS + 30));
    expect(rendered[rendered.length - 1]?.getAttribute('data-seq')).toBe('31');
  });

  it('handles zero-ball empty state', () => {
    render(<BallFeed balls={[]} summary={null} />);
    expect(screen.getByText(/no deliveries yet/i)).toBeInTheDocument();
  });
});
