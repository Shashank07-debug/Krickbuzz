import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  REAL_DEMO_BALLS,
  REAL_DEMO_MATCH,
  REAL_DEMO_SUMMARY,
  STRESS_TEST_BALLS,
  STRESS_TEST_MATCH,
} from '../fixtures/demoMatch';
import { groupBallsByOverNewestFirst } from '../lib/ballFormat';
import type { MatchTab } from '../types/match';
import { Scoreboard } from '../components/Scoreboard';
import { BallFeed } from '../components/BallFeed';
import { BottomNav } from '../components/BottomNav';

type FixtureMode = 'real' | 'stress';

export function MatchPage() {
  const { id = 'demo' } = useParams();
  const [activeTab, setActiveTab] = useState<MatchTab>('feed');
  const [fixtureMode, setFixtureMode] = useState<FixtureMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('fixture') === 'stress' ? 'stress' : 'real';
  });
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 96);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const match = fixtureMode === 'real' ? REAL_DEMO_MATCH : STRESS_TEST_MATCH;
  const balls = fixtureMode === 'real' ? REAL_DEMO_BALLS : STRESS_TEST_BALLS;
  const summary = fixtureMode === 'real' ? REAL_DEMO_SUMMARY : null;

  const overGroups = groupBallsByOverNewestFirst(balls);
  const currentOverBalls =
    overGroups.find((g) => g.innings === match.innings && g.over === match.over)?.balls ?? [];

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Compact brand & Phase 2 static fixture switcher */}
      <div className="border-b border-line/80 bg-pitch px-4 py-1.5">
        <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2">
          <span className="font-display text-[18px] leading-none font-black tracking-wide text-chalk uppercase">
            Krikbuzz <span className="text-signal">Live</span>
          </span>

          <div
            className="flex items-center gap-1 rounded-sm border border-line bg-surface p-0.5"
            role="group"
            aria-label="Static fixture view"
          >
            <button
              type="button"
              onClick={() => setFixtureMode('real')}
              aria-pressed={fixtureMode === 'real'}
              className={[
                'min-h-[28px] rounded-[2px] px-2 font-mono text-[10px] font-semibold uppercase transition-colors',
                fixtureMode === 'real'
                  ? 'bg-chalk text-pitch'
                  : 'text-muted hover:text-chalk',
              ].join(' ')}
            >
              Real
            </button>
            <button
              type="button"
              onClick={() => setFixtureMode('stress')}
              aria-pressed={fixtureMode === 'stress'}
              className={[
                'min-h-[28px] rounded-[2px] px-2 font-mono text-[10px] font-semibold uppercase transition-colors',
                fixtureMode === 'stress'
                  ? 'bg-chalk text-pitch'
                  : 'text-muted hover:text-chalk',
              ].join(' ')}
            >
              Edge
            </button>
          </div>
        </div>
      </div>

      {fixtureMode === 'stress' && (
        <div className="border-b border-info/40 bg-info/10 px-4 py-1.5">
          <p className="mx-auto w-full max-w-[768px] font-mono text-[10px] text-info">
            Edge-case fixture: wide + no-ball + wicket + six + long player names ({id}).
          </p>
        </div>
      )}

      <Scoreboard
        match={match}
        currentOverBalls={currentOverBalls}
        connectionState="preview"
        collapsed={scrolled}
      />

      <main className="flex-1">
        {activeTab === 'feed' ? (
          <BallFeed balls={balls} summary={summary} />
        ) : (
          <div className="mx-auto w-full max-w-[768px] px-4 py-10 pb-28">
            <div className="border border-line bg-surface p-5">
              <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
                {activeTab} · upcoming phase
              </p>
              <h2 className="mt-1 font-display text-[32px] leading-none font-extrabold text-chalk uppercase">
                {TAB_STUB_COPY[activeTab].title}
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-muted">
                {TAB_STUB_COPY[activeTab].body}
              </p>
            </div>
          </div>
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
    </div>
  );
}

const TAB_STUB_COPY: Record<Exclude<MatchTab, 'feed'>, { title: string; body: string }> = {
  predict: {
    title: 'Next-over predictions',
    body: 'Predict 0-5, 6-10, or 11+ runs for the next open over. Live submission, local pick tracking, and leaderboard land in Phase 5.',
  },
  chat: {
    title: 'Match chat',
    body: 'Real-time fan chat with optimistic sends, moderation, and rate-limit feedback lands in Phase 5.',
  },
  ask: {
    title: 'Ask the match',
    body: 'Ask questions grounded strictly in this innings. Voice input and answer cards land in Phase 5.',
  },
  stats: {
    title: 'Innings stats',
    body: 'Run worm, over bars, partnership, and last-wicket breakdowns computed from real ball data land in Phase 6.',
  },
};
