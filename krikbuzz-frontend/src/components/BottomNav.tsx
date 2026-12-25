import {
  Broadcast,
  ChartBar,
  ChatCircleText,
  Question,
  Target,
} from '@phosphor-icons/react';
import type { MatchTab } from '../types/match';

interface BottomNavProps {
  activeTab: MatchTab;
  onSelect: (tab: MatchTab) => void;
}

const TABS: { id: MatchTab; label: string; Icon: typeof Broadcast }[] = [
  { id: 'feed', label: 'Feed', Icon: Broadcast },
  { id: 'predict', label: 'Predict', Icon: Target },
  { id: 'chat', label: 'Chat', Icon: ChatCircleText },
  { id: 'ask', label: 'Ask', Icon: Question },
  { id: 'stats', label: 'Stats', Icon: ChartBar },
];

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Match sections"
      className="fixed right-0 bottom-0 left-0 z-40 border-t border-line bg-surface/98 backdrop-blur-sm"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div
        role="tablist"
        aria-label="Match centre tabs"
        className="mx-auto grid w-full max-w-[768px] grid-cols-5"
      >
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(id)}
              className={[
                'pressable relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors',
                active ? 'text-signal' : 'text-muted hover:text-chalk',
              ].join(' ')}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-3 left-3 h-[2px] bg-signal"
                />
              )}
              <Icon size={20} weight={active ? 'fill' : 'regular'} aria-hidden="true" />
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
