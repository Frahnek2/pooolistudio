import { useState } from 'react';
import { Download, Zap } from 'lucide-react';
import { thermalCanvas, BYTES_PER_ROW } from '../../lib/printerCanvas';
import { bluetooth } from '../../lib/bluetooth';

export function TabAutomationExport() {
  const [info, setInfo] = useState<string | null>(null);

  const handleExport = () => {
    const bytes = thermalCanvas.pack();
    const rows = Math.ceil(bytes.length / BYTES_PER_ROW);
    const head = Array.from(bytes.slice(0, 16))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
    setInfo(
      `${bytes.length} bytes · ${rows} rows · ${BYTES_PER_ROW} bytes/row · head: ${head}`,
    );
  };

  const handleSend = async () => {
    try {
      const bytes = thermalCanvas.pack();
      if (bluetooth.getStatus() !== 'connected') {
        setInfo('Printer not connected — click "Connect Printer" in the top bar.');
        return;
      }
      await bluetooth.sendBytes(bytes);
      setInfo(`Sent ${bytes.length} bytes to the printer over BLE.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setInfo(`Send failed: ${message}`);
    }
  };

  return (
    <div className="p-8 space-y-4">
      <div className="flex items-center gap-2">
        <Zap className="h-5 w-5 text-yellow-500" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-ink">Automation Export</h2>
      </div>
      <p className="text-muted">
        Export the current receipt canvas as printer-ready byte streams
        (1-bit packed, 48 bytes per row).
      </p>

      <div className="border border-slate-200 rounded-lg p-4 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-3 py-2 rounded border border-slate-300 bg-white text-sm hover:bg-slate-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Preview as Printer Bytes
          </button>
          <button
            onClick={handleSend}
            className="flex items-center gap-2 px-3 py-2 rounded border border-accent bg-accent text-white text-sm hover:bg-accent-hover disabled:opacity-60 disabled:cursor-not-allowed"
            disabled={bluetooth.getStatus() !== 'connected'}
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            Send to Printer
          </button>
        </div>

        {info && (
          <div className="mt-3 p-3 rounded bg-amber-50 border border-amber-100 text-sm font-mono text-amber-800">
            {info}
          </div>
        )}
      </div>

      <p className="text-xs text-muted">
        PoooliPrint L1 driver wrapper and scheduled exports wired up in a later
        prompt.
      </p>
    </div>
  );
}
