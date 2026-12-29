import { useCallback, useEffect, useState } from 'react';
import { Download, Printer, RotateCw, Scissors, Type, Mail, Save } from 'lucide-react';
import { bluetooth } from '../../lib/bluetooth';
import { thermalCanvas, toMonochrome, packBitmapToBytes, RECEIPT_WIDTH_PX } from '../../lib/printerCanvas';
import { cn } from '../../lib/utils';
import { ReceiptPreview } from '../ReceiptPreview';
import { renderPuzzle } from '../../lib/puzzles/drawHelpers';
import { drawSudoku, type SudokuControls } from '../../lib/puzzles/sudoku';
import { drawWordSearch, type WordSearchControls } from '../../lib/puzzles/wordSearch';
import { drawMaze, type MazeControls } from '../../lib/puzzles/maze';
import { drawTrackers, type TrackerControls } from '../../lib/puzzles/trackers';

const WIDTH = RECEIPT_WIDTH_PX; // 384 px

type PuzzleType = 'sudoku' | 'wordsearch' | 'maze' | 'trackers';

interface Controls {
  difficulty: 'easy' | 'medium' | 'hard';
  printSolutionUpsideDown: boolean;
  words: string;
  gridSize: 10 | 12;
  mazeSize: 'small' | 'medium' | 'large';
  template: 'todo' | 'habits' | 'dividers';
  todoLines: number;
  habitCount: number;
}

const DEFAULT_CONTROLS: Controls = {
  difficulty: 'medium',
  printSolutionUpsideDown: false,
  words:
    'POOOLI,THERMAL,PRINTER,RECEIPT,BLUETOOTH,PUZZLE,GRID,LETTER,FIND,SEARCH,INK,PAPER,CANVAS,PIXEL,BYTE',
  gridSize: 10,
  mazeSize: 'medium',
  template: 'todo',
  todoLines: 6,
  habitCount: 5,
};

const TYPE_LABEL: Record<PuzzleType, string> = {
  sudoku: 'Sudoku',
  wordsearch: 'Word Search',
  maze: 'Maze',
  trackers: 'Trackers & Assets',
};

const TYPE_ICON: Record<PuzzleType, React.ElementType> = {
  sudoku: Scissors,
  wordsearch: Type,
  maze: Mail,
  trackers: Save,
};

export function TabPuzzles() {
  const [type, setType] = useState<PuzzleType>('sudoku');
  const [controls, setControls] = useState<Controls>(DEFAULT_CONTROLS);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [version, setVersion] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    kind: 'info' | 'success' | 'error';
  } | null>(null);

  const redraw = useCallback(() => {
    if (type === 'sudoku') {
      setCanvasHeight(
        renderPuzzle((ctx) => drawSudoku(ctx, WIDTH, controls as SudokuControls))
      );
    } else if (type === 'wordsearch') {
      setCanvasHeight(
        renderPuzzle((ctx) => drawWordSearch(ctx, WIDTH, controls as WordSearchControls))
      );
    } else if (type === 'maze') {
      setCanvasHeight(
        renderPuzzle((ctx) => drawMaze(ctx, WIDTH, controls as MazeControls))
      );
    } else {
      setCanvasHeight(
        renderPuzzle((ctx) => drawTrackers(ctx, WIDTH, controls as TrackerControls))
      );
    }
    setVersion((v) => v + 1);
  }, [type, controls]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const setCtrl = useCallback((key: string, value: unknown) => {
    setControls((prev) => ({ ...prev, [key]: value }));
  }, []);

  const showToast = useCallback(
    (msg: string, kind: 'info' | 'success' | 'error' = 'info') => {
      setToast({ message: msg, kind });
      setTimeout(() => setToast(null), 3000);
    },
    []
  );

  const handleGenerate = useCallback(() => {
    redraw();
    showToast('Puzzle generated', 'info');
  }, [redraw, showToast]);

  const handlePrint = useCallback(async () => {
    const ctx = thermalCanvas.element.getContext('2d', {
      willReadFrequently: true,
    })!;
    const idata = ctx.getImageData(0, 0, WIDTH, thermalCanvas.element.height);
    const mono = toMonochrome(idata, 'threshold');
    ctx.putImageData(mono, 0, 0);
    setVersion((v) => v + 1);

    const bytes = packBitmapToBytes(thermalCanvas.element);

    if (bluetooth.getStatus() !== 'connected') {
      showToast('Printer not connected — connect in the top bar', 'error');
      return;
    }

    setPrinting(true);
    try {
      await bluetooth.sendBytes(bytes);
      showToast(`Printed ${bytes.length} bytes to PoooliPrint L1`, 'success');
    } catch (err: unknown) {
      const m = err instanceof Error ? err.message : String(err);
      showToast(`Print failed: ${m}`, 'error');
    } finally {
      setPrinting(false);
    }
  }, [showToast]);

  const handleDownload = useCallback(() => {
    thermalCanvas.element.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `poooli-${type}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded poooli-${type}.png`, 'success');
    });
  }, [type, showToast]);

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex items-center gap-3">
        <Scissors className="h-6 w-6 text-slate-400" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-ink">Puzzles</h2>
      </div>

      {/* Puzzle type selector */}
      <div className="flex gap-1 border border-slate-200 rounded-lg bg-white p-1">
        {(Object.keys(TYPE_LABEL) as PuzzleType[]).map((t) => {
          const Icon = TYPE_ICON[t];
          return (
            <button
              key={t}
              onClick={() => setType(t)}
              className={cn(
                'flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-all',
                type === t
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {TYPE_LABEL[t]}
            </button>
          );
        })}
      </div>

      {/* Controls */}
      <div className="border border-slate-200 rounded-lg bg-white p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
        {type === 'sudoku' && (
          <>
            <div className="md:col-span-2 space-y-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Difficulty
              </label>
              <div className="flex gap-2">
                {(['easy', 'medium', 'hard'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setCtrl('difficulty', d)}
                    className={cn(
                      'flex-1 py-2 rounded border text-xs font-medium transition-all',
                      controls.difficulty === d
                        ? 'bg-accent text-white border-accent'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                    )}
                  >
                    {d.charAt(0).toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="psud"
                type="checkbox"
                checked={controls.printSolutionUpsideDown}
                onChange={(e) => setCtrl('printSolutionUpsideDown', e.target.checked)}
                className="accent-ink"
              />
              <label htmlFor="psud" className="text-sm text-slate-600">
                Print solution upside down at bottom
              </label>
            </div>
          </>
        )}
        {type === 'wordsearch' && (
          <div className="md:col-span-4 space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Words (comma-separated)
            </label>
            <textarea
              value={controls.words}
              onChange={(e) => setCtrl('words', e.target.value)}
              rows={3}
              className="w-full text-xs border border-slate-300 rounded p-2 font-mono focus:ring-2 focus:ring-accent"
              placeholder="POOOLI, THERMAL, PRINTER, ..."
            />
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Grid size
              </label>
              <div className="flex gap-2">
                {([10, 12] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setCtrl('gridSize', s)}
                    className={cn(
                      'flex-1 py-2 rounded border text-xs font-medium transition-all',
                      controls.gridSize === s
                        ? 'bg-accent text-white border-accent'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                    )}
                  >
                    {s}×{s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {type === 'maze' && (
          <div className="md:col-span-2 space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Size
            </label>
            <div className="flex gap-2">
              {(['small', 'medium', 'large'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setCtrl('mazeSize', s)}
                  className={cn(
                    'flex-1 py-2 rounded border text-xs font-medium transition-all',
                    controls.mazeSize === s
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                  )}
                >
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>
        )}
        {type === 'trackers' && (
          <div className="md:col-span-4 space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Template
            </label>
            <div className="flex gap-2">
              {(['todo', 'habits', 'dividers'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setCtrl('template', t)}
                  className={cn(
                    'flex-1 py-2 rounded border text-xs font-medium transition-all',
                    controls.template === t
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                  )}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            {controls.template === 'todo' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Lines</span>
                <input
                  type="number"
                  min="3"
                  max="10"
                  value={controls.todoLines}
                  onChange={(e) =>
                    setCtrl('todoLines', Math.max(3, Math.min(10, Number(e.target.value) || 3)))
                  }
                  className="w-14 border border-slate-300 rounded px-2 py-1 text-xs"
                />
              </div>
            )}
            {controls.template === 'habits' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Habits</span>
                <input
                  type="number"
                  min="2"
                  max="6"
                  value={controls.habitCount}
                  onChange={(e) =>
                    setCtrl(
                      'habitCount',
                      Math.max(2, Math.min(6, Number(e.target.value) || 2))
                    )
                  }
                  className="w-14 border border-slate-300 rounded px-2 py-1 text-xs"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={handleGenerate}
          disabled={printing}
          className={cn(
            'flex-1 px-4 py-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60',
            printing ? 'opacity-60 cursor-not-allowed' : ''
          )}
        >
          <RotateCw className="h-4 w-4 mr-2" aria-hidden="true" />
          Generate New
        </button>
        <button
          onClick={handlePrint}
          disabled={printing}
          className={cn(
            'flex-1 px-4 py-3 rounded-lg bg-accent text-white text-sm font-medium shadow-lg hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all',
            printing && 'animate-pulse'
          )}
        >
          {printing ? (
            <span className="flex items-center gap-2">
              <RotateCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              Printing…
            </span>
          ) : (
            <>
              <Printer className="h-4 w-4 mr-2" aria-hidden="true" />
              Print This Receipt
            </>
          )}
        </button>
        <button
          onClick={handleDownload}
          disabled={printing}
          className={cn(
            'px-4 py-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60',
            printing && 'opacity-60 cursor-not-allowed'
          )}
          title="Download as PNG"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <ReceiptPreview sourceCanvas={thermalCanvas.element} height={canvasHeight} version={version} />

      {toast && (
        <div
          className={cn(
            'fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-xl text-sm border',
            toast.kind === 'success'
              ? 'bg-status-ok/90 text-white border-status-ok/40'
              : toast.kind === 'error'
                ? 'bg-status-err/90 text-white border-status-err/40'
                : 'bg-slate-panel border-slate-border text-slate-100',
          )}
          role="status"
          aria-live="polite"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
