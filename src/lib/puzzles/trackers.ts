import {
  drawText,
  fillRect,
  drawVLine,
  drawHLine,
  drawDashedHLine,
} from './drawHelpers';

export interface TrackerControls {
  template: 'todo' | 'habits' | 'dividers';
  todoLines: number;
  habitCount: number;
}

const TEMPLATE_LABEL: Record<string, string> = {
  todo: 'Daily To-Do List',
  habits: 'Habit Tracker',
  dividers: 'Receipt Dividers',
};

export function drawTrackers(
  ctx: CanvasRenderingContext2D,
  width: number,
  controls: TrackerControls
): number {
  let y = 26;
  drawText(ctx, TEMPLATE_LABEL[controls.template], width / 2, y, {
    font: 'bold 22px ui-sans-serif',
  });
  y += 28;

  if (controls.template === 'todo') {
    const lines = Math.max(3, Math.min(8, controls.todoLines));
    drawText(ctx, 'TODAY', width / 2, y, { font: 'bold 13px ui-monospace' });
    y += 20;
    const itemH = 26;
    for (let i = 0; i < lines; i++) {
      const iy = y;
      fillRect(ctx, 34, iy - 5, 14, 14);
      drawHLine(ctx, 58, width - 34, iy, 1);
      y = iy + itemH;
    }
    y += 12;
  } else if (controls.template === 'habits') {
    const habits = Math.max(2, Math.min(6, controls.habitCount));
    const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    drawText(ctx, 'HABITS (check each day)', width / 2, y, {
      font: '11px ui-monospace',
    });
    y += 10;
    const cellW = Math.floor((width - 60) / 7);
    const rowH = 24;
    ctx.textAlign = 'center';
    for (let d = 0; d < 7; d++) {
      const x = 34 + d * cellW + cellW / 2;
      drawHLine(ctx, 34 + d * cellW, 34 + (d + 1) * cellW, y, 1);
      drawText(ctx, days[d], x, y + 12, { font: '10px ui-monospace' });
    }
    y += 26;
    for (let h = 0; h < habits; h++) {
      const ry = y;
      drawText(
        ctx,
        `Habit ${h + 1}`,
        18,
        ry + rowH / 2,
        { font: '11px ui-monospace', align: 'right' as const }
      );
      fillRect(ctx, 34, ry - 4, 14, 14);
      for (let d = 1; d < 7; d++) {
        const x = 34 + d * cellW;
        fillRect(ctx, x, ry - 4, 14, 14);
        drawVLine(ctx, x, ry - 4, ry + 10, 1);
      }
      drawHLine(ctx, 34, 34 + 7 * cellW, ry + rowH - 4, 1);
      y = ry + rowH;
    }
    y += 14;
  } else {
    drawText(ctx, 'SECTION DIVIDERS', width / 2, y, {
      font: '11px ui-monospace',
    });
    y += 14;
    drawDashedHLine(ctx, 30, width - 30, y);
    y += 10;
    drawText(ctx, '───────────────', width / 2, y, { font: '14px ui-monospace' });
    y += 20;
    drawDashedHLine(ctx, 30, width - 30, y);
    y += 10;
    drawText(ctx, '~~~~~~~~~~~~~~~', width / 2, y, { font: '14px ui-monospace' });
    y += 20;
    drawDashedHLine(ctx, 30, width - 30, y);
    y += 10;
  }
  return y + 10;
}
