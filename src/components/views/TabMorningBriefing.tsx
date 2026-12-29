import { Sunrise } from 'lucide-react';

export function TabMorningBriefing() {
  return (
    <div className="p-8 space-y-4">
      <div className="flex items-center gap-2">
        <Sunrise className="h-5 w-5 text-amber-500" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-ink">Morning Briefing</h2>
      </div>
      <p className="text-muted">
        Weather, headlines, and calendar printed each morning on thermal paper.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {['Weather', 'Headlines', 'Calendar'].map((title) => (
          <div
            key={title}
            className="border border-slate-200 rounded-lg p-4 bg-white"
          >
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              {title}
            </div>
            <div className="mt-2 text-sm text-muted">
              Placeholder content — data providers wired up in a later prompt.
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted">
        View stub — briefing aggregation wired up in a later prompt.
      </p>
    </div>
  );
}
