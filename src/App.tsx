import { useCallback, useEffect, useState } from 'react';
import { bluetooth } from './lib/bluetooth';
import { thermalCanvas } from './lib/printerCanvas';
import type { ConnStatus } from './lib/bluetooth';
import type { JSX } from 'react';
import { cn } from './lib/utils';
import { getDeviceInfo } from './lib/device';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { ReceiptPreview } from './components/ReceiptPreview';
import { DebugConsole } from './components/DebugConsole';
import { TabNav } from './components/TabNav';
import { TabPuzzles } from './components/views/TabPuzzles';
import { TabFilesImages } from './components/views/TabFilesImages';
import { TabMorningBriefing } from './components/views/TabMorningBriefing';
import { TabAutomationExport } from './components/views/TabAutomationExport';

const VIEWS: Record<string, () => JSX.Element> = {
  puzzles: TabPuzzles,
  files: TabFilesImages,
  briefing: TabMorningBriefing,
  automation: TabAutomationExport,
};

export default function App() {
  const [status, setStatus] = useState<ConnStatus>(bluetooth.getStatus());
  const [debugOpen, setDebugOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState('puzzles');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    kind: 'info' | 'success' | 'error';
  } | null>(null);

  const device = getDeviceInfo();
  const isMobile = device.isMobile;

  // Keep React status in sync with the Bluetooth manager.
  useEffect(() => {
    const unsubscribe = bluetooth.onStatusChange(setStatus);
    return unsubscribe;
  }, []);

  // Prevent body scroll when mobile sidebar is open
  useEffect(() => {
    if (sidebarOpen && isMobile) {
      document.body.classList.add('no-scroll');
    } else {
      document.body.classList.remove('no-scroll');
    }
    return () => document.body.classList.remove('no-scroll');
  }, [sidebarOpen, isMobile]);

  const showToast = useCallback(
    (message: string, kind: 'info' | 'success' | 'error' = 'info') => {
      setToast({ message, kind });
    },
    [],
  );

  const handleConnect = useCallback(async () => {
    try {
      if (status === 'connected') {
        await bluetooth.disconnect();
        return;
      }
      await bluetooth.connect();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Connection failed: ${message}`, 'error');
    }
  }, [status, showToast]);

  const handleTestPrint = useCallback(async () => {
    try {
      const bytes = thermalCanvas.pack();
      showToast(`Test print: ${bytes.length} bytes ready`, 'info');

      if (status === 'connected') {
        await bluetooth.sendBytes(bytes);
        showToast(`Sent ${bytes.length} bytes to printer`, 'success');
      } else {
        showToast('Not connected — bytes prepared but not sent', 'error');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(`Test print failed: ${message}`, 'error');
    }
  }, [status, showToast]);

  const View = VIEWS[selectedTab];

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="flex flex-col h-full">
      <Navbar
        status={status}
        onConnect={handleConnect}
        onTestPrint={handleTestPrint}
        onToggleDebug={() => setDebugOpen((open) => !open)}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        isMobile={isMobile}
      />

      <div className="flex-1 flex overflow-hidden pt-[5rem]">
        <Sidebar
          selected={selectedTab}
          onSelect={setSelectedTab}
          isMobile={isMobile}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="flex-1 overflow-y-auto bg-bg">
          <div className="flex flex-col items-center pt-6">
            <ReceiptPreview />
            <TabNav selected={selectedTab} onSelect={setSelectedTab} />
          </div>

          <div className="px-6 pb-16">
            <View />
          </div>
        </main>
      </div>

      {toast && (
        <div
          className={cn(
            'fixed bottom-4 right-4 z-50 flex w-64 flex-col items-end gap-1 px-4 py-3 rounded-lg shadow-xl text-sm border',
            toast.kind === 'success'
              ? 'bg-status-ok/90 text-white border-status-ok/40'
              : toast.kind === 'error'
                ? 'bg-status-err/90 text-white border-status-err/40'
                : 'bg-slate-panel border-slate-border text-slate-100',
          )}
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
        </div>
      )}

      <DebugConsole open={debugOpen} onClose={() => setDebugOpen(false)} isMobile={isMobile} />
    </div>
  );
}
