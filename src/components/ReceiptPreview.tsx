import { useEffect, useRef, useState } from 'react';

interface ReceiptPreviewProps {
  /** When provided (e.g. the thermal canvas from the Puzzles tab), this is mirrored onto the receipt sheet. */
  sourceCanvas?: HTMLCanvasElement;
  height?: number;
  version?: number;
}

/**
 * Renders a realistic thermal paper receipt locked to exactly 384 px wide
 * (48 mm @ 200 DPI) with a subtle paper shadow and a jagged CSS tear edge.
 *
 * On mobile screens the receipt is CSS-scaled down to fit within the viewport
 * while keeping the internal 384 px canvas resolution intact.
 */
export function ReceiptPreview({ sourceCanvas, height, version }: ReceiptPreviewProps) {
  const preview = useRef<HTMLCanvasElement>(null);
  const [internalHeight, setInternalHeight] = useState(1);
  const useInternal = !sourceCanvas;

  useEffect(() => {
    if (useInternal && preview.current) {
      const c = preview.current;
      c.width = 384;
      c.height = 1100;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 384, 1100);
      const cx = 192;

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = 'bold 26px ui-sans-serif';
      ctx.fillText('POOOLISTUDIO', cx, 46);
      ctx.font = '11px ui-monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText('PoooliPrint L1 · Thermal Receipt Designer', cx, 66);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(24, 82);
      ctx.lineTo(360, 82);
      ctx.stroke();

      const lines = [
        'Item 001 .................... 12.00',
        'Item 002 ..................... 8.50',
        'Subtotal ................... 20.50',
        'Tax ........................  1.64',
        'Total ...................... 22.14',
        '',
        'Thank you!',
        '',
      ];
      let ly = 106;
      ctx.font = '12px ui-monospace';
      ctx.fillStyle = '#0f172a';
      for (const line of lines) {
        ctx.fillText(line, cx, ly);
        ly += 20;
      }

      const block = 48;
      const bx = (384 - block) / 2;
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if ((i + j) % 3 === 0) {
            ctx.fillRect(bx + j * 6, ly, 4, 4);
          }
        }
      }
      ly += block + 16;
      c.height = ly + 44;
      setInternalHeight(ly + 44);
    }
  }, [useInternal]);

  const dispH = height ?? (useInternal ? internalHeight : sourceCanvas!.height);

  useEffect(() => {
    if (!useInternal && preview.current && sourceCanvas) {
      const c = preview.current;
      const ctx = c.getContext('2d')!;
      c.width = 384;
      c.height = dispH;
      ctx.drawImage(sourceCanvas, 0, 0);
    }
  }, [sourceCanvas, dispH, version, useInternal]);

  return (
    <div className="flex flex-col items-center pt-6 pb-10 gap-2">
      <div className="receipt-wrap relative w-full max-w-[384px]">
        <canvas
          ref={preview}
          width={384}
          height={dispH}
          className="receipt-sheet"
          aria-label="Thermal receipt preview"
          style={{ width: '100%', height: 'auto' }}
        />
        <div className="receipt-tear" aria-hidden="true" />
        <div className="receipt-curl" aria-hidden="true" />
      </div>
      <p className="text-[11px] text-muted tracking-wider uppercase leading-none text-center">
        384 px × {dispH} px · 48 mm @ 200 DPI
      </p>
    </div>
  );
}
