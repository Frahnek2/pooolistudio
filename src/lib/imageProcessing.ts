/**
 * Image processing helpers for the Files & Images tab.
 *
 * - scaleToFitWidth: proportionally scale an image to fit 384 px width.
 * - applyBrightnessContrast: brightness (-100..100) and contrast (-100..100)
 *   adjustments applied directly to ImageData.
 * - measureMonospaceCharWidth: measure average glyph width for text wrapping.
 */

export interface ScaleResult {
  width: number;
  height: number;
  scale: number;
}

/**
 * Scale an image proportionally so its width fits maxWidth (capped at 384 px)
 * and dimensions are multiples of 8 for clean 1-bit packing.
 */
export function scaleToFitWidth(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight = 2400,
): ScaleResult {
  let scale = Math.min(1, maxWidth / naturalWidth, maxHeight / naturalHeight);
  if (scale < 0.05) scale = 0.05;

  let width = Math.floor(naturalWidth * scale);
  let height = Math.floor(naturalHeight * scale);

  // Snap width down to a multiple of 8 so packing is byte-aligned.
  width = Math.floor(width / 8) * 8;
  if (width < 8) width = 8;

  // Recompute height to preserve aspect after width snap.
  height = Math.floor((naturalHeight * (width / naturalWidth)) / 8) * 8;
  if (height < 8) height = 8;

  return { width, height, scale };
}

/**
 * Apply brightness and contrast to ImageData in place.
 * brightness: -100 (black) .. 0 (none) .. +100 (2x)
 * contrast:   -100 (flat)  .. 0 (none) .. +100 (high)
 */
export function applyBrightnessContrast(
  imageData: ImageData,
  brightness: number,
  contrast: number,
): ImageData {
  const { data } = imageData;
  const b = brightness / 100; // -1 .. 1
  // Standard contrast factor around midpoint 128.
  const c = (259 * (255 + contrast)) / (255 * (259 - contrast));

  for (let i = 0; i < data.length; i += 4) {
    for (let ch = 0; ch < 3; ch++) {
      let v = data[i + ch];
      v = v * (1 + b); // brightness
      v = 128 + (v - 128) * c; // contrast around mid-gray
      data[i + ch] = Math.min(255, Math.max(0, Math.round(v)));
    }
  }
  return imageData;
}

/**
 * Measure the average advance width of a monospace glyph at a given font size
 * so we can compute characters-per-line for text wrapping.
 */
export function measureMonospaceCharWidth(
  ctx: CanvasRenderingContext2D,
  fontSize: number,
): number {
  const prevFont = ctx.font;
  ctx.font = `${fontSize}px ui-monospace, monospace`;
  // Measure a representative sample of characters.
  const sample = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ';
  const total = ctx.measureText(sample).width;
  ctx.font = prevFont;
  return total / sample.length;
}
