import { Gamepad2, Image, Sunrise, Zap } from 'lucide-react';
import { cn } from '../lib/utils';

interface TabItem {
  key: string;
  label: string;
  icon: React.ElementType;
}

const TABS: TabItem[] = [
  { key: 'puzzles', label: 'Puzzles', icon: Gamepad2 },
  { key: 'files', label: 'Files & Images', icon: Image },
  { key: 'briefing', label: 'Morning Briefing', icon: Sunrise },
  { key: 'automation', label: 'Automation Export', icon: Zap },
];

interface TabNavProps {
  selected: string;
  onSelect: (key: string) => void;
}

export function TabNav({ selected, onSelect }: TabNavProps) {
  return (
    <div className="border-b border-slate-200 bg-bg/60 backdrop-blur-sm">
      <div className="flex items-center gap-0.5 px-3 py-2.5 overflow-x-auto scrollbar-none">
        {TABS.map((tab) => {
          const active = selected === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => onSelect(tab.key)}
              className={cn(
                'flex items-center gap-2 shrink-0 min-w-[110px] px-3 py-2.5 text-xs font-medium rounded-md border-b-2 transition-all',
                active
                  ? 'border-accent text-accent bg-accent/5'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100',
              )}
              aria-pressed={active}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className={cn('whitespace-nowrap', active ? 'font-semibold' : 'font-normal')}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
