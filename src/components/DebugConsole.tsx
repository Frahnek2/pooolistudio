import { useCallback, useEffect, useRef } from 'react';
import { Bug, RotateCw, X, Copy } from 'lucide-react';
import { bluetooth } from '../lib/bluetooth';
import { cn } from '../lib/utils';

interface DebugConsoleProps {
  open: boolean;
  onClose: () => void;
  isMobile?: boolean;
}

const LEVEL_STYLE: Record<string, string> = {
  info: 'text-slate-300',
  success: 'text-status-ok',
  warn: 'text-status-warn',
  error: 'text-status-err',
};

export function DebugConsole({ open, onClose, isMobile = false }: DebugConsoleProps) {
  const logs = bluetooth.getLogs();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const onClear = useCallback(() => {
    bluetooth.clearLogs();
  }, []);

  const onCopy = useCallback(() => {
    const text = logs
      .map((l) => `[${l.time}] [${l.level}] ${l.message}`)
      .join('\n');
    navigator.clipboard.writeText(text);
  }, [logs]);

  if (!open) {
    return null;
  }

  return (
    <div
      className={cn(
        'fixed bottom-0 left-0 right-0 z-50 border-t border-slate-border bg-slate-deep/95 backdrop-blur-md flex flex-col',
        isMobile ? 'debug-console-mobile' : 'h-[220px]',
      )}
      role="region"
      aria-label="BLE Debug Console"
    >
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-border">
        <div className="flex items-center gap-2">
          <Bug className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span className={cn('text-xs font-mono font-medium text-slate-300', isMobile ? 'hidden sm:inline' : '')}>
            BLE Debug Console
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {logs.length > 0 && (
            <button
              onClick={onCopy}
              className="p-1.5 text-slate-400 hover:text-white transition-colors"
              title="Copy logs"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            onClick={onClear}
            className="p-1.5 text-slate-400 hover:text-status-err transition-colors"
            title="Clear logs"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white transition-colors"
            title="Close console"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={logRef}
        className="overflow-y-auto p-2 font-mono text-[10px] space-y-1"
      >
        {logs.length === 0 ? (
          <div className="text-slate-600 italic">
            No events yet. Connect a printer to see GATT discovery logs here.
          </div>
        ) : (
          logs.map((entry, i) => (
            <div
              key={i}
              className={cn(
                'flex gap-1 break-all leading-relaxed',
                LEVEL_STYLE[entry.level],
              )}
            >
              <span className="text-slate-600 select-none">[{entry.time}]</span>
              <span className="font-bold select-none w-[38px]">[{entry.level}]</span>
              <span className="text-slate-200 select-all">{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
