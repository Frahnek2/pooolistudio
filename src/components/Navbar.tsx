import { useCallback, useEffect, useState } from 'react';
import {
  Bluetooth,
  Printer,
  Play,
  Bug,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { ConnStatus } from '../lib/bluetooth';
import { isWebBluetoothAvailable } from '../lib/bluetooth';
import { cn } from '../lib/utils';

interface NavbarProps {
  status: ConnStatus;
  onConnect: () => void;
  onTestPrint: () => void;
  onToggleDebug: () => void;
}

const STATUS_LABEL: Record<ConnStatus, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting…',
  connected: 'Connected',
};

export function Navbar({
  status,
  onConnect,
  onTestPrint,
  onToggleDebug,
}: NavbarProps) {
  const [btAvailable, setBtAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    const info = isWebBluetoothAvailable();
    setBtAvailable(info.available);
  }, []);

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const handleConnect = useCallback(() => {
    onConnect();
  }, [onConnect]);

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-40 border-b border-slate-border bg-slate-deep/95 backdrop-blur-md text-slate-200"
      aria-label="Main navigation"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Printer className="h-5 w-5 text-slate-300" aria-hidden="true" />
          <span className="font-bold text-xl tracking-tight text-white">
            Poooli<span className="text-accent">Studio</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1.5 text-xs font-mono">
            <span
              className="relative inline-block h-1.5 w-1.5 rounded-full"
              aria-hidden="true"
            >
              <span
                className={cn(
                  'absolute inset-0 rounded-full bg-current',
                  status === 'connected'
                    ? 'bg-status-ok'
                    : status === 'connecting'
                      ? 'bg-status-warn animate-pulse'
                      : 'bg-slate-500',
                )}
              ></span>
            </span>
            {STATUS_LABEL[status]}
          </span>

          {btAvailable === false && (
            <span className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] whitespace-nowrap">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              Web Bluetooth unavailable
            </span>
          )}

          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
              isConnected
                ? 'bg-status-ok/10 text-status-ok border border-status-ok/20 hover:bg-status-ok/20 focus-visible:outline-2 focus-visible:outline-status-ok'
                : 'bg-slate-panel border border-slate-border text-slate-300 hover:bg-slate-panel/80 hover:text-white disabled:opacity-60 disabled:cursor-not-allowed',
            )}
            aria-pressed={isConnected}
          >
            {isConnected ? (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Disconnect
              </>
            ) : (
              <>
                <Bluetooth className="h-4 w-4" aria-hidden="true" />
                {isConnecting ? 'Connecting…' : 'Connect Printer'}
              </>
            )}
          </button>

          <button
            onClick={onTestPrint}
            disabled={!isConnected}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
              'bg-slate-panel border border-slate-border text-slate-300 hover:bg-slate-panel/80 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Test Print
          </button>

          <button
            onClick={onToggleDebug}
            className={cn(
              'text-slate-400 hover:text-white transition-colors',
              'p-1.5 rounded hover:bg-slate-panel/50',
            )}
            aria-label="Toggle BLE debug console"
          >
            <Bug className="h-4 w-4" aria-hidden="true" />
            <span className="ml-1.5 hidden sm:inline text-xs font-medium">
              Debug Console
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
}
