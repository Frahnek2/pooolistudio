import { thermalCanvas } from '../printerCanvas';
import { RECEIPT_WIDTH_PX } from '../printerCanvas';

/** Shared drawing primitives for crisp thermal-canvas output (384 px wide). */

export const WIDTH = RECEIPT_WIDTH_PX; // 384 px = 48 mm @ 200 DPI
export const INK = '#000000';
export const PAPER = '#ffffff';

export function clear(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  o: { font?: string; align?: CanvasTextAlign; baseline?: CanvasTextBaseline } = {}
) {
  if (o.font) ctx.font = o.font;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  ctx.fillStyle = INK;
  ctx.fillText(text, Math.round(x), Math.round(y));
}

export function measureText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string
): number {
  const prev = ctx.font;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  ctx.font = prev;
  return w;
}

export function fillRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string = INK
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(Math.max(0, w)), Math.round(Math.max(0, h)));
}

export function drawVLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y0: number,
  y1: number,
  w: number = 1,
  color: string = INK
) {
  fillRect(ctx, x - w / 2, y0, w, y1 - y0, color);
}

export function drawHLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  w: number = 1,
  color: string = INK
) {
  fillRect(ctx, x0, y - w / 2, x1 - x0, w, color);
}

export function drawDashedHLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  opts: { dash?: number; gap?: number; w?: number; color?: string } = {}
) {
  const { dash = 8, gap = 6, w = 1, color = INK } = opts;
  ctx.fillStyle = color;
  let x = x0;
  while (x < x1) {
    const seg = Math.min(dash, x1 - x);
    fillRect(ctx, x, y - w / 2, seg, w, color);
    x += dash + gap;
  }
}

/**
 * Two-pass render onto the thermal canvas: measure on a tall buffer, then
 * resize to the exact used height and redraw cleanly. Returns final height.
 */
export function renderPuzzle(
  draw: (ctx: CanvasRenderingContext2D, width: number) => number
): number {
  const canvas = thermalCanvas.element;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  canvas.width = WIDTH;
  canvas.height = 1600;
  clear(ctx, WIDTH, 1600);
  const used = draw(ctx, WIDTH);
  const height = Math.max(60, Math.floor(used) + 44);
  thermalCanvas.resize(height);
  const ctx2 = canvas.getContext('2d', { willReadFrequently: true })!;
  clear(ctx2, WIDTH, height);
  draw(ctx2, WIDTH);
  return height;
}
