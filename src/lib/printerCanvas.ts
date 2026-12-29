/**
 * Thermal canvas engine for the PoooliPrint L1.
 *
 * 48 mm printable width @ 200 DPI = strictly 384 px. The hidden canvas mirrors
 * the receipt preview bit-for-bit and can be packed into printer-ready bytes
 * (48 bytes per row, 1 bit per pixel, MSB first).
 */

export const RECEIPT_WIDTH_MM = 48;
export const RECEIPT_DPI = 200;
export const RECEIPT_WIDTH_PX = 384;
export const BYTES_PER_ROW = RECEIPT_WIDTH_PX / 8; // 48

export type MonoMode = 'threshold' | 'dither';

const DEFAULT_THRESHOLD = 128;

function toGray(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Convert an ImageData to pure monochrome ImageData (0 / 255 per channel).
 *
 * - 'threshold': crisp black & white — best for text, Sudoku grids, line art.
 * - 'dither': Floyd-Steinberg error diffusion — best for photos / images.
 */
export function toMonochrome(
  imageData: ImageData,
  mode: MonoMode,
  threshold = DEFAULT_THRESHOLD,
): ImageData {
  const { data, width, height } = imageData;
  const out = new ImageData(width, height);
  const outData = out.data;

  if (mode === 'threshold') {
    for (let i = 0; i < data.length; i += 4) {
      const v = toGray(data[i], data[i + 1], data[i + 2]) > threshold ? 255 : 0;
      outData[i] = v;
      outData[i + 1] = v;
      outData[i + 2] = v;
      outData[i + 3] = 255;
    }
    return out;
  }

  // Floyd-Steinberg dithering on a grayscale copy.
  const gray = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const base = y * width;
    const srcBase = base * 4;
    for (let x = 0; x < width; x++) {
      const i = srcBase + x * 4;
      gray[base + x] = toGray(data[i], data[i + 1], data[i + 2]);
    }
  }

  const distribute = (
    err: number,
    nx: number,
    ny: number,
    frac: number,
  ): void => {
    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
      gray[ny * width + nx] += err * frac;
    }
  };

  for (let y = 0; y < height; y++) {
    const base = y * width;
    const outBase = base * 4;
    for (let x = 0; x < width; x++) {
      const idx = base + x;
      const old = gray[idx];
      const newv = old > threshold ? 255 : 0;
      const err = old - newv;
      gray[idx] = newv;

      const o = outBase + x * 4;
      outData[o] = newv;
      outData[o + 1] = newv;
      outData[o + 2] = newv;
      outData[o + 3] = 255;

      distribute(err, x + 1, y, 7 / 16);
      distribute(err, x - 1, y + 1, 3 / 16);
      distribute(err, x, y + 1, 5 / 16);
      distribute(err, x + 1, y + 1, 1 / 16);
    }
  }

  return out;
}

/**
 * Pack a 1-bit monochrome canvas into bytes (MSB first).
 * Result: 48 bytes per row, leftmost pixel = bit 7 of the first byte.
 */
export function packBitmapToBytes(canvas: HTMLCanvasElement): Uint8Array {
  const { width, height } = canvas;
  if (width % 8 !== 0) {
    throw new Error(
      `canvas width (${width}) must be a multiple of 8 (384 px required)`,
    );
  }

  const ctx =
    canvas.getContext('2d', { willReadFrequently: true }) ??
    (() => {
      throw new Error('could not obtain canvas 2d context');
    })();

  const { data } = ctx.getImageData(0, 0, width, height);
  const cols = width / 8;
  const out = new Uint8Array(height * cols);
  let o = 0;

  for (let y = 0; y < height; y++) {
    for (let bx = 0; bx < cols; bx++) {
      let byte = 0;
      const rowBase = (y * width + bx * 8) * 4;
      for (let b = 0; b < 8; b++) {
        const i = rowBase + b * 4;
        if (data[i] < 128) {
          // Pixel is black → set bit. Leftmost pixel in the row = MSB.
          byte |= 1 << (7 - b);
        }
      }
      out[o++] = byte;
    }
  }

  return out;
}

/**
 * Hidden off-screen canvas mirroring the receipt preview: strictly 384 px
 * wide, variable height.
 */
export class ThermalCanvas {
  readonly width = RECEIPT_WIDTH_PX;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = 1;
    this.ctx = this.canvas.getContext('2d', {
      willReadFrequently: true,
    })!;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, 1);
  }

  get element(): HTMLCanvasElement {
    return this.canvas;
  }

  get height(): number {
    return this.canvas.height;
  }

  resize(height: number): void {
    const h = Math.max(1, Math.floor(height));
    if (h !== this.canvas.height) {
      this.canvas.height = h;
    }
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, this.canvas.height);
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.canvas.height);
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, this.canvas.height);
  }

  drawImageData(imageData: ImageData, x: number, y: number): void {
    this.ctx.putImageData(imageData, x, y);
  }

  fillRect(
    x: number,
    y: number,
    w: number,
    h: number,
    color = '#000000',
  ): void {
    const prev = this.ctx.fillStyle;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
    this.ctx.fillStyle = prev;
  }

  pack(): Uint8Array {
    return packBitmapToBytes(this.canvas);
  }

  toBlob(): Promise<Blob | null> {
    return new Promise((resolve) => {
      this.canvas.toBlob(resolve);
    });
  }
}

export const thermalCanvas = new ThermalCanvas();
