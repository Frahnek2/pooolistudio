import { drawText, fillRect, INK } from './drawHelpers';

export interface MazeControls {
  mazeSize: 'small' | 'medium' | 'large';
}

const SPECS: Record<string, { n: number }> = {
  small: { n: 13 },
  medium: { n: 21 },
  large: { n: 31 },
};

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Wall = { N: boolean; S: boolean; E: boolean; W: boolean };

export function generateMaze(n: number): { walls: Wall[][] } {
  const walls = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => ({ N: true, S: true, E: true, W: true }))
  );
  const visited = Array.from({ length: n }, () => Array(n).fill(false));
  const dirs = [
    { dr: -1, dc: 0, a: 'N', b: 'S' },
    { dr: 1, dc: 0, a: 'S', b: 'N' },
    { dr: 0, dc: 1, a: 'E', b: 'W' },
    { dr: 0, dc: -1, a: 'W', b: 'E' },
  ];

  function carve(r: number, c: number) {
    visited[r][c] = true;
    for (const d of shuffle([...dirs])) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n || visited[nr][nc]) continue;
      walls[r][c][d.a as keyof Wall] = false;
      walls[nr][nc][d.b as keyof Wall] = false;
      carve(nr, nc);
    }
  }
  carve(0, 0);
  // Openings at top-left (Start) and bottom-right (Finish).
  walls[0][0].N = false;
  walls[n - 1][n - 1].S = false;
  return { walls };
}

export function drawMaze(
  ctx: CanvasRenderingContext2D,
  width: number,
  controls: MazeControls
): number {
  let y = 26;
  drawText(ctx, 'MAZE', width / 2, y, { font: 'bold 24px ui-sans-serif' });
  y += 10;
  drawText(
    ctx,
    `${controls.mazeSize.charAt(0).toUpperCase() + controls.mazeSize.slice(1)} · Recursive Backtracker`,
    width / 2,
    y,
    { font: '11px ui-monospace' }
  );
  y += 24;

  const spec = SPECS[controls.mazeSize];
  const n = spec.n;
  const { walls } = generateMaze(n);
  const cellW = Math.floor((width - 24) / n);
  const gridW = n * cellW;
  const gridH = gridW;
  const x0 = (width - gridW) / 2;
  const y0 = y;

  ctx.fillStyle = INK;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = x0 + c * cellW;
      const yy = y0 + r * cellW;
      if (walls[r][c].N) fillRect(ctx, x, yy - 1, cellW + 1, 2);
      if (walls[r][c].W) fillRect(ctx, x - 1, yy, 2, cellW + 1);
      if (walls[r][c].S) fillRect(ctx, x, yy + cellW - 1, cellW + 1, 2);
      if (walls[r][c].E) fillRect(ctx, x + cellW - 1, yy, 2, cellW + 1);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 14px ui-sans-serif';
  ctx.fillText('S', Math.round(x0 + cellW / 2), Math.round(y0 - 10));
  ctx.fillText(
    'F',
    Math.round(x0 + (n - 1) * cellW + cellW / 2),
    Math.round(y0 + gridH + 14)
  );

  y = y0 + gridH + 34;
  return y;
}
