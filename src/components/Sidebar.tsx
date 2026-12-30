import { Gamepad2, Image, Sunrise, Zap, Printer, X } from 'lucide-react';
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

interface SidebarProps {
  selected: string;
  onSelect: (key: string) => void;
  isMobile?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({
  selected,
  onSelect,
  isMobile = false,
  isOpen = false,
  onClose,
}: SidebarProps) {
  return (
    <>
      {/* Mobile overlay backdrop */}
      {isMobile && isOpen && (
        <div
          className={cn('mobile-sidebar-overlay', isOpen && 'open')}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'border-r border-slate-border bg-slate-deep z-20 flex-shrink-0 flex flex-col',
          isMobile
            ? 'sidebar-mobile fixed h-screen w-72 shadow-2xl'
            : 'hidden md:flex',
          isMobile && !isOpen ? 'translate-x-full' : '',
        )}
        aria-label="Navigation"
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-border">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <span className="font-bold text-sm text-slate-200 tracking-tight">
              PoooliStudio
            </span>
          </div>
          {isMobile && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-panel/50 rounded"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="mt-1 ml-4 text-xs text-slate-500">Control Center</p>

        <nav className="flex-1 p-3 space-y-0.5" aria-label="Navigation tabs">
          {TABS.map((tab) => {
            const active = selected === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  onSelect(tab.key);
                  if (isMobile && onClose) onClose();
                }}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-all',
                  active
                    ? 'bg-accent/10 text-accent border border-accent/20 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-panel/50 hover:text-slate-200',
                )}
                aria-pressed={active}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-border">
          <div
            className="flex items-center gap-2.5 px-3 py-3 rounded-lg border border-slate-border bg-slate-panel/50"
          >
            <span className="h-2 w-2 rounded-full bg-status-ok" aria-hidden="true" />
            <span className="text-xs font-medium text-slate-300">
              Printer: Standby
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
