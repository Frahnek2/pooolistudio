import {
  useCallback,
  useEffect,
  useState,
} from 'react';
import {
  Image,
  ImageOff,
  FileText,
  RotateCw,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  Type,
  AlignLeft,
  AlignCenter,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { bluetooth } from '../../lib/bluetooth';
import {
  thermalCanvas,
  toMonochrome,
  packBitmapToBytes,
  type MonoMode,
} from '../../lib/printerCanvas';
import {
  scaleToFitWidth,
  applyBrightnessContrast,
  measureMonospaceCharWidth,
} from '../../lib/imageProcessing';
import { ReceiptPreview } from '../ReceiptPreview';
import { cn } from '../../lib/utils';

// ---------------------------------------------------------------------------
// PDF worker setup (runs once when the PDF tab is first used)
// ---------------------------------------------------------------------------

let pdfWorkerReady = false;
function ensurePdfWorker(): void {
  if (pdfWorkerReady || typeof pdfjsLib.GlobalWorkerOptions === 'undefined') {
    return;
  }
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.mjs',
      import.meta.url,
    ).toString();
    pdfWorkerReady = true;
  } catch {
    /* worker will fall back to default */
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type TabMode = 'image' | 'pdf' | 'note';

interface CommonControls {
  brightness: number; // -100 .. 100
  contrast: number;   // -100 .. 100
  monoMode: MonoMode;
}

const MODES: { key: TabMode; label: string; icon: React.ElementType }[] = [
  { key: 'image', label: 'Image / Sticker', icon: Image },
  { key: 'pdf', label: 'PDF Printer', icon: FileText },
  { key: 'note', label: 'Quick Note', icon: Type },
];

const FONT_SIZE_PX: Record<string, number> = { small: 14, medium: 18, large: 24 };

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TabFilesImages() {
  const [mode, setMode] = useState<TabMode>('image');
  const [controls, setControls] = useState<CommonControls>({
    brightness: 0,
    contrast: 0,
    monoMode: 'dither',
  });

  // ---- Image mode state ----
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // ---- PDF mode state ----
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfLoading, setPdfLoading] = useState(false);

  // ---- Note mode state ----
  const [noteText, setNoteText] = useState(
    'PoooliPrint L1 · Quick Note\n\nYour custom text here.\nPrints crisp on thermal paper.',
  );
  const [noteFontSize, setNoteFontSize] = useState<'small' | 'medium' | 'large'>(
    'medium',
  );
  const [noteAlign, setNoteAlign] = useState<'left' | 'center'>('center');
  const [noteBoldHeader, setNoteBoldHeader] = useState(false);
  const [noteBorder, setNoteBorder] = useState(false);
  const [noteTimestamp, setNoteTimestamp] = useState(false);

  // ---- Preview state ----
  const [previewHeight, setPreviewHeight] = useState(0);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [isPrinting, setIsPrinting] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    kind: 'info' | 'success' | 'error';
  } | null>(null);

  const showToast = useCallback(
    (msg: string, kind: 'info' | 'success' | 'error' = 'info') => {
      setToast({ message: msg, kind });
      setTimeout(() => setToast(null), 3000);
    },
    [],
  );

  // -------------------------------------------------------------------------
  // Core render pipeline: source canvas -> brightness/contrast -> thermal
  // canvas -> monochrome -> preview
  // -------------------------------------------------------------------------

  const processSourceCanvas = useCallback(
    (sourceCanvas: HTMLCanvasElement) => {
      // Apply brightness/contrast to the source.
      const sctx =
        sourceCanvas.getContext('2d', { willReadFrequently: true })!;
      const idata = sctx.getImageData(
        0,
        0,
        sourceCanvas.width,
        sourceCanvas.height,
      );
      applyBrightnessContrast(idata, controls.brightness, controls.contrast);
      sctx.putImageData(idata, 0, 0);

      // Draw onto the 384px thermal canvas, centered horizontally.
      thermalCanvas.resize(sourceCanvas.height);
      const tctx =
        thermalCanvas.element.getContext('2d', {
          willReadFrequently: true,
        })!;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, thermalCanvas.width, sourceCanvas.height);
      const offsetX = Math.floor(
        (thermalCanvas.width - sourceCanvas.width) / 2,
      );
      tctx.drawImage(sourceCanvas, offsetX, 0);

      // Convert to monochrome.
      const tdata = tctx.getImageData(
        0,
        0,
        thermalCanvas.width,
        sourceCanvas.height,
      );
      const mono = toMonochrome(tdata, controls.monoMode);
      tctx.putImageData(mono, 0, 0);

      setPreviewHeight(thermalCanvas.element.height);
      setPreviewVersion((v) => v + 1);
    },
    [controls],
  );

  // ---- Image rendering ----
  const renderImage = useCallback(
    (dataUrl: string) => {
      const img = document.createElement('img') as HTMLImageElement;
      img.src = dataUrl;
      img.onload = () => {
        const { width, height } = scaleToFitWidth(
          img.naturalWidth,
          img.naturalHeight,
          384,
        );
        const off = document.createElement('canvas');
        off.width = width;
        off.height = height;
        const ctx = off.getContext('2d')!;
        ctx.drawImage(img, 0, 0, width, height);
        processSourceCanvas(off);
      };
    },
    [processSourceCanvas],
  );

  // ---- PDF rendering ----
  const renderPdfPage = useCallback(
    async (file: File, pageNum: number) => {
      setPdfLoading(true);
      try {
        ensurePdfWorker();
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        setPdfTotalPages(pdf.numPages);
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1, 384 / viewport.width);
        const scaledViewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(scaledViewport.width / 8) * 8 || 8;
        canvas.height = Math.floor(scaledViewport.height);
        const renderTask = page.render({
          canvasContext: canvas.getContext('2d')!,
          viewport: scaledViewport,
        } as unknown as Parameters<typeof page.render>[0]);
        await renderTask.promise;
        processSourceCanvas(canvas);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to render PDF';
        showToast(msg, 'error');
      } finally {
        setPdfLoading(false);
      }
    },
    [processSourceCanvas, showToast],
  );

  // ---- Note rendering (two-pass: measure on offscreen, then draw exact) ----
  const drawNoteContent = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      fontSize: number,
      lineHeight: number,
      marginX: number,
    ): number => {
      const cx = width / 2;
      const maxTextWidth = width - marginX * 2;

      ctx.textBaseline = 'middle';
      let y = 30;

      // Optional timestamp.
      if (noteTimestamp) {
        const ts = new Date().toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        ctx.font = 'bold 11px ui-monospace';
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.fillText(ts, cx, y);
        y += 22;
      }

      // Optional dashed border top.
      if (noteBorder) {
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = marginX; x < width - marginX; x += 10) {
          if ((x / 10) % 2 === 0) {
            ctx.moveTo(x, y);
            ctx.lineTo(Math.min(x + 6, width - marginX), y);
          }
        }
        ctx.stroke();
        y += 16;
      }

      // Body paragraphs.
      const paragraphs = noteText.split('\n');
      let paraIndex = 0;
      for (const para of paragraphs) {
        const isHeader =
          noteBoldHeader && paraIndex === 0 && para.trim() !== '';
        ctx.font = isHeader
          ? `bold ${fontSize}px ui-monospace`
          : `${fontSize}px ui-monospace`;
        ctx.fillStyle = '#000000';
        ctx.textAlign = noteAlign === 'center' ? 'center' : 'start';

        const lines = wrapText(ctx, para, maxTextWidth, fontSize);
        for (const line of lines) {
          const x = noteAlign === 'center' ? cx : marginX;
          ctx.fillText(line, x, y);
          y += lineHeight;
        }
        y += lineHeight * 0.5; // paragraph gap
        paraIndex++;
      }

      // Optional dashed border bottom.
      if (noteBorder) {
        y += 8;
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = marginX; x < width - marginX; x += 10) {
          if ((x / 10) % 2 === 0) {
            ctx.moveTo(x, y);
            ctx.lineTo(Math.min(x + 6, width - marginX), y);
          }
        }
        ctx.stroke();
        y += 16;
      }

      return Math.max(120, Math.floor(y) + 30);
    },
    [noteText, noteAlign, noteBoldHeader, noteBorder, noteTimestamp],
  );

  const renderNote = useCallback(() => {
    const fontSize = FONT_SIZE_PX[noteFontSize];
    const lineHeight = fontSize * 1.5;
    const marginX = 34;

    // Pass 1: measure on a tall offscreen canvas.
    const off = document.createElement('canvas');
    off.width = thermalCanvas.width;
    off.height = 3000;
    const ctx = off.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, thermalCanvas.width, 3000);
    const usedHeight = drawNoteContent(
      ctx,
      thermalCanvas.width,
      fontSize,
      lineHeight,
      marginX,
    );

    // Pass 2: resize offscreen to exact height and redraw.
    off.height = usedHeight;
    const ctx2 = off.getContext('2d', { willReadFrequently: true })!;
    ctx2.fillStyle = '#ffffff';
    ctx2.fillRect(0, 0, thermalCanvas.width, usedHeight);
    drawNoteContent(
      ctx2,
      thermalCanvas.width,
      fontSize,
      lineHeight,
      marginX,
    );

    processSourceCanvas(off);
  }, [drawNoteContent, noteFontSize, processSourceCanvas]);

  // ---- Auto-render when inputs change ----
  useEffect(() => {
    if (mode === 'image' && imageDataUrl) {
      renderImage(imageDataUrl);
    } else if (mode === 'pdf' && pdfFile) {
      renderPdfPage(pdfFile, pdfPage);
    } else if (mode === 'note') {
      renderNote();
    }
  }, [mode, imageDataUrl, pdfFile, pdfPage, renderImage, renderPdfPage, renderNote]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const handlePrint = useCallback(async () => {
    const bytes = packBitmapToBytes(thermalCanvas.element);
    if (bluetooth.getStatus() !== 'connected') {
      showToast('Printer not connected — connect in the top bar', 'error');
      return;
    }
    setIsPrinting(true);
    try {
      await bluetooth.sendBytes(bytes);
      showToast(`Sent ${bytes.length} bytes to PoooliPrint L1`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Print failed: ${msg}`, 'error');
    } finally {
      setIsPrinting(false);
    }
  }, [showToast]);

  const handleDownload = useCallback(() => {
    thermalCanvas.element.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `poooli-${mode}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded poooli-${mode}.png`, 'success');
    });
  }, [mode, showToast]);

  const setCtrl = useCallback(
    (key: 'brightness' | 'contrast' | 'monoMode', value: string | number) => {
      setControls((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  // -------------------------------------------------------------------------
  // Text wrapping helper (monospace-aware)
  // -------------------------------------------------------------------------

  function wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    fontSize: number,
  ): string[] {
    if (text.trim() === '') return [''];
    const charWidth = measureMonospaceCharWidth(ctx, fontSize);
    const charsPerLine = Math.max(1, Math.floor(maxWidth / charWidth));
    const lines: string[] = [];
    for (const hardLine of text.split('\n')) {
      if (hardLine.length <= charsPerLine) {
        lines.push(hardLine);
      } else {
        const words = hardLine.split(' ');
        let current = '';
        for (const word of words) {
          const test = current ? `${current} ${word}` : word;
          if (test.length > charsPerLine) {
            if (current) lines.push(current);
            current = word;
          } else {
            current = test;
          }
        }
        if (current) lines.push(current);
      }
    }
    return lines;
  }

  // -------------------------------------------------------------------------
  // UI
  // -------------------------------------------------------------------------

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex items-center gap-3">
        <Image className="h-6 w-6 text-slate-400" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-ink">Files & Images</h2>
      </div>
      <p className="text-muted">
        Upload images or PDFs, or write a quick note — all rendered to the
        384 px thermal canvas.
      </p>

      {/* Mode selector */}
      <div className="flex gap-1 border border-slate-200 rounded-lg bg-white p-1">
        {MODES.map((m) => (
          <button
            key={m.key}
            onClick={() => {
              setMode(m.key);
              if (m.key === 'pdf') ensurePdfWorker();
            }}
            className={cn(
              'flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-all',
              mode === m.key
                ? 'bg-accent text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )}
          >
            <m.icon className="h-4 w-4" aria-hidden="true" />
            {m.label}
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="border border-slate-200 rounded-lg bg-white p-5 grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Left: mode-specific controls */}
        <div className="space-y-4 lg:col-span-3">
          {mode === 'image' && (
            <>
              <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center relative">
                <div
                  className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none opacity-50"
                >
                  <ImageOff className="h-10 w-10 text-slate-400 mb-2" aria-hidden="true" />
                  <p className="text-sm text-slate-500 font-medium">
                    Drag & drop an image here
                  </p>
                  <p className="text-xs text-slate-400">
                    PNG · JPG · WebP · max 384 px wide
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  id="image-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setImageFile(file);
                      setImageDataUrl(URL.createObjectURL(file));
                    }
                  }}
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file && file.type.startsWith('image/')) {
                      setImageFile(file);
                      setImageDataUrl(URL.createObjectURL(file));
                    }
                  }}
                  className={cn(
                    'relative flex flex-col items-center justify-center h-56 rounded-lg border border-slate-300 bg-white transition-all duration-200',
                    dragActive ? 'bg-accent/10 border-accent' : '',
                  )}
                >
                  {dragActive ? (
                    <div className="text-accent font-semibold">Drop to upload</div>
                  ) : (
                    <>
                      <ImageOff className="h-8 w-8 text-slate-400 mb-2" aria-hidden="true" />
                      <p className="text-sm text-slate-600">Drag & drop an image</p>
                      <p className="text-xs text-slate-400">or click to browse</p>
                    </>
                  )}
                </div>
                {imageFile && (
                  <div className="mt-3 flex items-center gap-3 px-3 py-2 rounded bg-amber-50 border border-amber-100 text-sm font-mono text-amber-800">
                    {imageFile.name} · {(imageFile.size / 1024).toFixed(1)} KB
                    <button
                      onClick={() => {
                        setImageFile(null);
                        setImageDataUrl(null);
                        if (imageDataUrl) URL.revokeObjectURL(imageDataUrl);
                      }}
                      className="ml-auto text-xs text-amber-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          {mode === 'pdf' && (
            <>
              <div className="space-y-3">
                <label className="flex items-center gap-2 block">
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    id="pdf-input"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setPdfFile(file);
                        setPdfPage(1);
                        renderPdfPage(file, 1);
                      }
                    }}
                  />
                  <span className="text-slate-400">Select PDF file:</span>
                  <button
                    onClick={() => document.getElementById('pdf-input')?.click()}
                    className="px-3 py-1.5 rounded border border-slate-300 bg-white text-sm text-slate-600 hover:bg-slate-50"
                  >
                    Choose PDF
                  </button>
                </label>
                {pdfFile && (
                  <div className="px-3 py-2 rounded bg-slate-50 border border-slate-200 text-sm font-mono text-slate-700">
                    {pdfFile.name} · Page {pdfPage} of {pdfTotalPages}
                    {pdfLoading ? ' · rendering…' : ''}
                  </div>
                )}
                {pdfTotalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                      disabled={pdfPage <= 1 || pdfLoading}
                      className={cn(
                        'px-2 py-1.5 rounded border border-slate-300 bg-white text-sm disabled:opacity-50',
                      )}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))}
                      disabled={pdfPage >= pdfTotalPages || pdfLoading}
                      className={cn(
                        'px-2 py-1.5 rounded border border-slate-300 bg-white text-sm disabled:opacity-50',
                      )}
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          {mode === 'note' && (
            <>
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Note text
                </label>
                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={6}
                  className="w-full text-sm border border-slate-300 rounded p-3 font-mono focus:ring-2 focus:ring-accent"
                  placeholder="Type your note here…"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Font size
                  </label>
                  <div className="flex gap-2">
                    {(['small', 'medium', 'large'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setNoteFontSize(s)}
                        className={cn(
                          'flex-1 py-2 rounded border text-xs font-medium transition-all',
                          noteFontSize === s
                            ? 'bg-accent text-white border-accent'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                        )}
                      >
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Alignment
                  </label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setNoteAlign('left')}
                      className={cn(
                        'flex-1 py-2 rounded border text-xs font-medium transition-all flex items-center justify-center gap-2',
                        noteAlign === 'left'
                          ? 'bg-accent text-white border-accent'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      <AlignLeft className="h-3 w-3" aria-hidden="true" />
                      Left
                    </button>
                    <button
                      onClick={() => setNoteAlign('center')}
                      className={cn(
                        'flex-1 py-2 rounded border text-xs font-medium transition-all flex items-center justify-center gap-2',
                        noteAlign === 'center'
                          ? 'bg-accent text-white border-accent'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      <AlignCenter className="h-3 w-3" aria-hidden="true" />
                      Center
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input
                  id="note-bold"
                  type="checkbox"
                  checked={noteBoldHeader}
                  onChange={(e) => setNoteBoldHeader(e.target.checked)}
                  className="accent-ink"
                />
                <label htmlFor="note-bold" className="text-sm text-slate-600">
                  Bold header (first line)
                </label>
                <input
                  id="note-border"
                  type="checkbox"
                  checked={noteBorder}
                  onChange={(e) => setNoteBorder(e.target.checked)}
                  className="accent-ink"
                />
                <label htmlFor="note-border" className="text-sm text-slate-600">
                  Dashed border
                </label>
                <input
                  id="note-timestamp"
                  type="checkbox"
                  checked={noteTimestamp}
                  onChange={(e) => setNoteTimestamp(e.target.checked)}
                  className="accent-ink"
                />
                <label htmlFor="note-timestamp" className="text-sm text-slate-600">
                  Timestamp
                </label>
              </div>
            </>
          )}
        </div>

        {/* Right: image adjustment controls */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Brightness
              </span>
              <span className="text-xs font-mono text-ink">{controls.brightness}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={controls.brightness}
              onChange={(e) => setCtrl('brightness', Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-accent"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Contrast
              </span>
              <span className="text-xs font-mono text-ink">{controls.contrast}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={controls.contrast}
              onChange={(e) => setCtrl('contrast', Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-accent"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
              Mode
            </label>
            <div className="flex gap-1">
              <label className="flex items-center gap-2 border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white cursor-pointer">
                <input
                  type="radio"
                  name="mono-mode-files"
                  value="dither"
                  checked={controls.monoMode === 'dither'}
                  onChange={() => setCtrl('monoMode', 'dither')}
                  className="accent-ink"
                />
                Dithered (Photo)
              </label>
              <label className="flex items-center gap-2 border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white cursor-pointer">
                <input
                  type="radio"
                  name="mono-mode-files"
                  value="threshold"
                  checked={controls.monoMode === 'threshold'}
                  onChange={() => setCtrl('monoMode', 'threshold')}
                  className="accent-ink"
                />
                Threshold (Text)
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button
          onClick={handlePrint}
          disabled={isPrinting}
          className={cn(
            'flex-1 px-4 py-3 rounded-lg bg-accent text-white text-sm font-medium shadow-lg hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all',
            isPrinting && 'animate-pulse',
          )}
        >
          {isPrinting ? (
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
          disabled={isPrinting}
          className={cn(
            'px-4 py-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60',
            isPrinting && 'opacity-60 cursor-not-allowed',
          )}
        >
          <Download className="h-4 w-4 mr-2" aria-hidden="true" />
          Download PNG
        </button>
      </div>

      {/* Preview */}
      <ReceiptPreview
        sourceCanvas={thermalCanvas.element}
        height={previewHeight}
        version={previewVersion}
      />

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
