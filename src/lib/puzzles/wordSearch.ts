import { drawText, drawVLine, drawHLine } from './drawHelpers';

export interface WordSearchControls {
  words: string;
  gridSize: 10 | 12;
}

const DIRECTIONS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
  [-1, 0],
  [0, -1],
  [-1, -1],
  [-1, 1],
];

function randLetter(): string {
  return String.fromCharCode(65 + Math.floor(Math.random() * 26));
}

export function generateWordSearch(
  words: string[],
  size: number
): { grid: string[][]; words: string[] } {
  const grid = Array.from({ length: size }, () => Array(size).fill('.'));
  const placed: string[] = [];
  for (const raw of words) {
    const word = raw.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (!word || word.length > size) continue;
    let placedOk = false;
    for (let attempt = 0; attempt < 2000 && !placedOk; attempt++) {
      const [dx, dy] = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const maxX = size - 1 - Math.max(0, dx * (word.length - 1));
      const maxY = size - 1 - Math.max(0, dy * (word.length - 1));
      const minX = Math.max(0, -dx * (word.length - 1));
      const minY = Math.max(0, -dy * (word.length - 1));
      if (maxX < minX || maxY < minY) continue;
      const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
      const y = minY + Math.floor(Math.random() * (maxY - minY + 1));
      let ok = true;
      for (let i = 0; i < word.length; i++) {
        const cell = grid[y + dy * i][x + dx * i];
        if (cell !== '.' && cell !== word[i]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (let i = 0; i < word.length; i++) {
        grid[y + dy * i][x + dx * i] = word[i];
      }
      placedOk = true;
      placed.push(word);
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === '.') grid[r][c] = randLetter();
    }
  }
  return { grid, words: placed };
}

export function drawWordSearch(
  ctx: CanvasRenderingContext2D,
  width: number,
  controls: WordSearchControls
): number {
  let y = 26;
  drawText(ctx, 'WORD SEARCH', width / 2, y, { font: 'bold 24px ui-sans-serif' });
  y += 10;
  drawText(ctx, `Grid ${controls.gridSize}×${controls.gridSize}`, width / 2, y, {
    font: '11px ui-monospace',
  });
  y += 22;

  const words = controls.words.split(',').filter((w) => w.trim());
  const { grid } = generateWordSearch(words, controls.gridSize);
  const size = controls.gridSize;
  const cellW = size === 10 ? 34 : 30;
  const gridW = size * cellW;
  const gridH = gridW;
  const x0 = (width - gridW) / 2;
  const y0 = y;

  for (let i = 0; i <= size; i++) {
    const x = x0 + i * cellW;
    drawVLine(ctx, x, y0, y0 + gridH, 1);
    drawHLine(ctx, x0, x0 + gridW, y0 + i * cellW, 1);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 15px ui-monospace';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      ctx.fillText(
        grid[r][c],
        Math.round(x0 + c * cellW + cellW / 2),
        Math.round(y0 + r * cellW + cellW / 2)
      );
    }
  }
  y = y0 + gridH + 30;

  drawText(ctx, 'WORDS TO FIND', width / 2, y, { font: 'bold 11px ui-monospace' });
  y += 18;
  const allWords = [...new Set(words)];
  const cols = 2;
  const colW = (width - 40) / cols;
  const rows = Math.ceil(allWords.length / cols);
  for (let r = 0; r < rows; r++) {
    const lineY = y + r * 18;
    for (let c = 0; c < cols; c++) {
      const i = r + c * rows;
      if (i < allWords.length) {
        const x = 24 + c * colW + colW / 2;
        drawText(ctx, allWords[i], x, lineY, { font: '12px ui-monospace' });
      }
    }
  }
  y += rows * 18 + 12;
  return y;
}
