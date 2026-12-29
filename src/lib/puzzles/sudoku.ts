import {
  INK,
  drawText,
  drawVLine,
  drawHLine,
  drawDashedHLine,
} from './drawHelpers';

export interface SudokuControls {
  difficulty: 'easy' | 'medium' | 'hard';
  printSolutionUpsideDown: boolean;
}

const GIVENS: Record<string, number> = { easy: 36, medium: 31, hard: 26 };

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isValid(grid: number[][], r: number, c: number, n: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (grid[r][i] === n || grid[i][c] === n) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (grid[br + i][bc + j] === n) return false;
    }
  }
  return true;
}

function solve(grid: number[][]): boolean {
  let found = false;
  let r = 0;
  let c = 0;
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 9; j++) {
      if (grid[i][j] === 0) {
        r = i;
        c = j;
        found = true;
        break;
      }
    }
    if (found) break;
  }
  if (!found) return true;
  for (const n of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (isValid(grid, r, c, n)) {
      grid[r][c] = n;
      if (solve(grid)) return true;
      grid[r][c] = 0;
    }
  }
  return false;
}

function empty9(): number[][] {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

function generateFull(): number[][] {
  const g = empty9();
  for (let b = 0; b < 9; b += 3) {
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let k = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        g[b + i][b + j] = nums[k++];
      }
    }
  }
  solve(g);
  return g;
}

export function generateSudoku(difficulty: string): {
  puzzle: number[][];
  solution: number[][];
} {
  const solution = generateFull();
  const puzzle = solution.map((row) => [...row]);
  const target = 81 - GIVENS[difficulty];
  let removed = 0;
  const cells = shuffle(Array.from({ length: 81 }, (_, i) => i));
  for (const i of cells) {
    if (removed >= target) break;
    const r = Math.floor(i / 9);
    const c = i % 9;
    if (puzzle[r][c] === 0) continue;
    puzzle[r][c] = 0;
    removed++;
  }
  return { puzzle, solution };
}

export function drawSudoku(
  ctx: CanvasRenderingContext2D,
  width: number,
  controls: SudokuControls
): number {
  let y = 26;
  drawText(ctx, 'SUDOKU', width / 2, y, { font: 'bold 24px ui-sans-serif' });
  y += 10;
  drawText(
    ctx,
    `Difficulty: ${controls.difficulty.charAt(0).toUpperCase() + controls.difficulty.slice(1)}`,
    width / 2,
    y,
    { font: '11px ui-monospace' }
  );
  y += 24;

  const { puzzle, solution } = generateSudoku(controls.difficulty);
  const cellW = 34;
  const gridW = 9 * cellW;
  const gridH = gridW;
  const x0 = (width - gridW) / 2;
  const y0 = y;

  // Cell borders (thin) with 3x3 box borders (thick) overlaid.
  for (let i = 0; i <= 9; i++) {
    const lw = i % 3 === 0 ? 3 : 1;
    const x = x0 + i * cellW;
    drawVLine(ctx, x, y0, y0 + gridH, lw);
    drawHLine(ctx, x0, x0 + gridW, y0 + i * cellW, lw);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const n = puzzle[r][c];
      if (n) {
        ctx.font = 'bold 18px ui-monospace';
        ctx.fillStyle = INK;
        ctx.fillText(
          String(n),
          Math.round(x0 + c * cellW + cellW / 2),
          Math.round(y0 + r * cellW + cellW / 2)
        );
      }
    }
  }
  y = y0 + gridH + 30;

  if (controls.printSolutionUpsideDown) {
    drawText(ctx, 'SOLUTION — TURN UPSIDE DOWN', width / 2, y, {
      font: 'bold 11px ui-monospace',
    });
    y += 10;
    drawDashedHLine(ctx, x0, x0 + gridW, y);
    y += 16;

    const sCellW = 22;
    const sGridW = 9 * sCellW;
    const sGridH = sGridW;
    const cx = width / 2;
    const oy = y + sGridH / 2 + 6; // sit below the cut line

    ctx.save();
    ctx.translate(cx, oy);
    ctx.rotate(Math.PI);
    for (let i = 0; i <= 9; i++) {
      const lw = i % 3 === 0 ? 2 : 1;
      const x = -sGridW / 2 + i * sCellW;
      drawVLine(ctx, x, -sGridH / 2, sGridH / 2, lw);
      drawHLine(ctx, -sGridW / 2, sGridW / 2, -sGridH / 2 + i * sCellW, lw);
    }
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const n = solution[r][c];
        ctx.font = 'bold 13px ui-monospace';
        ctx.fillStyle = INK;
        ctx.fillText(
          String(n),
          Math.round(-sGridW / 2 + c * sCellW + sCellW / 2),
          Math.round(-sGridH / 2 + r * sCellW + sCellW / 2)
        );
      }
    }
    ctx.restore();
    y = oy + sGridH / 2 + 16;
  }

  return y;
}
