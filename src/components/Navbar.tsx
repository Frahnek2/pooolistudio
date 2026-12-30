import { useCallback, useEffect, useState } from 'react';
import {
  Bluetooth,
  Printer,
  Play,
  Bug,
  CheckCircle2,
  AlertCircle,
  Menu,
} from 'lucide-react';
import type { ConnStatus } from '../lib/bluetooth';
import { isWebBluetoothAvailable } from '../lib/bluetooth';
import { cn } from '../lib/utils';
import { getDeviceInfo, getBluetoothHint } from '../lib/device';

interface NavbarProps {
  status: ConnStatus;
  onConnect: () => void;
  onTestPrint: () => void;
  onToggleDebug: () => void;
  onToggleSidebar?: () => void;
  isMobile?: boolean;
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
  onToggleSidebar,
  isMobile = false,
}: NavbarProps) {
  const [btAvailable, setBtAvailable] = useState<boolean | null>(null);
  const [btHint, setBtHint] = useState<string | null>(null);

  useEffect(() => {
    const info = isWebBluetoothAvailable();
    setBtAvailable(info.available);
    const device = getDeviceInfo();
    setBtHint(getBluetoothHint(device));
  }, []);

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const handleConnect = useCallback(() => {
    onConnect();
  }, [onConnect]);

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-40 border-b border-slate-border bg-slate-deep/95 backdrop-blur-md text-slate-200',
        isMobile ? 'px-3 py-2.5' : 'px-4 py-3',
      )}
      aria-label="Main navigation"
    >
      <div className="flex items-center justify-between">
        {/* Left: brand + mobile menu toggle */}
        <div className="flex items-center gap-2">
          {isMobile && onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-panel/50 rounded"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <Printer className="h-5 w-5 text-slate-300" aria-hidden="true" />
          <span className={cn('font-bold tracking-tight text-white', isMobile ? 'text-lg' : 'text-xl')}>
            Poooli<span className="text-accent">Studio</span>
          </span>
        </div>

        {/* Right: status + actions */}
        <div className="flex items-center gap-2">
          <span className={cn('flex items-center gap-1.5 text-xs font-mono', isMobile ? 'hidden sm:flex' : '')}>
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
            <span className={cn(
              'flex items-center gap-1 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[10px] whitespace-nowrap',
              isMobile ? 'hidden sm:flex' : '',
            )}>
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              Web Bluetooth unavailable
            </span>
          )}

          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
              isMobile ? 'px-2.5 py-1.5' : 'px-3',
              isConnected
                ? 'bg-status-ok/10 text-status-ok border border-status-ok/20 hover:bg-status-ok/20 focus-visible:outline-2 focus-visible:outline-status-ok'
                : 'bg-slate-panel border border-slate-border text-slate-300 hover:bg-slate-panel/80 hover:text-white disabled:opacity-60 disabled:cursor-not-allowed',
            )}
            aria-pressed={isConnected}
          >
            {isConnected ? (
              <>
                <CheckCircle2 className={cn('h-4 w-4', isMobile ? 'h-3.5 w-3.5' : '')} aria-hidden="true" />
                <span className={cn(isMobile ? 'hidden sm:inline' : '')}>Disconnect</span>
              </>
            ) : (
              <>
                <Bluetooth className={cn('h-4 w-4', isMobile ? 'h-3.5 w-3.5' : '')} aria-hidden="true" />
                {isConnecting ? (
                  <span className={cn(isMobile ? 'hidden sm:inline' : '')}>Connecting…</span>
                ) : (
                  <>
                    <span className={cn(isMobile ? 'hidden sm:inline' : '')}>Connect Printer</span>
                    {isMobile && <span className="visible sm:hidden">•</span>}
                  </>
                )}
              </>
            )}
          </button>

          <button
            onClick={onTestPrint}
            disabled={!isConnected}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all',
              isMobile ? 'px-2 py-1.5' : 'px-3 py-2',
              'bg-slate-panel border border-slate-border text-slate-300 hover:bg-slate-panel/80 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            <Play className={cn('h-4 w-4', isMobile ? 'h-3.5 w-3.5' : '')} aria-hidden="true" />
            <span className={cn(isMobile ? 'hidden sm:inline' : '')}>Test Print</span>
            {isMobile && <span className="visible sm:hidden">•</span>}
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
            <span className={cn('ml-1.5', isMobile ? 'hidden sm:inline' : '', 'text-xs font-medium')}>
              Debug Console
            </span>
          </button>
        </div>
      </div>

      {/* Mobile hint bar for Bluetooth hints */}
      {btHint && (
        <div className="border-b border-slate-border bg-amber-500/10 px-3 py-1.5 flex items-center gap-1.5 text-xs text-amber-700">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{btHint}</span>
        </div>
      )}
    </nav>
  );
}
