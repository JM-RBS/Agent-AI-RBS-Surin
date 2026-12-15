import { noteFit } from './report';
export const FF = 'Prompt, "Noto Sans Thai", sans-serif';
export const font = (weight: number, size: number) => `${weight} ${size}px ${FF}`;
/** ระยะจากกึ่งกลางแนวตั้งของตัวเลขถึง baseline (หน่วย em) ของ Prompt */
export const BASE = 0.35;

export function fitSize(ctx: CanvasRenderingContext2D, t: string, weight: number, size: number, maxW: number, min = 10, quiet = false) {
  let s = size;
  ctx.font = font(weight, s);
  let w = ctx.measureText(t).width;
  while (w > maxW && s > min) {
    s = Math.max(min, s - Math.max(0.5, s * 0.04));
    ctx.font = font(weight, s);
    w = ctx.measureText(t).width;
  }
  if (!quiet) noteFit(t, size, s, min, w > maxW + 0.5);
  return s;
}

export interface TextOpts {
  size: number;
  weight: number;
  color: string;
  align?: CanvasTextAlign;
  maxW?: number;
  min?: number;
}

/** วาดข้อความ 1 บรรทัด โดย cy = กึ่งกลางแนวตั้ง; คืนขนาด/ความกว้างที่ใช้จริง */
export function drawText(ctx: CanvasRenderingContext2D, t: string, x: number, cy: number, o: TextOpts) {
  const size = o.maxW ? fitSize(ctx, t, o.weight, o.size, o.maxW, o.min ?? 10) : o.size;
  ctx.font = font(o.weight, size);
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(t, x, cy + size * BASE);
  return { size, width: ctx.measureText(t).width };
}

export function measure(ctx: CanvasRenderingContext2D, t: string, weight: number, size: number) {
  ctx.font = font(weight, size);
  return ctx.measureText(t).width;
}

/** ตัดบรรทัดตามคำ (เว้นวรรค) และตัดทีละตัวอักษรถ้าคำเดียวยาวเกิน */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxW: number): string[] {
  ctx.font = font(weight, size);
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let cur = '';
    for (const word of para.split(' ')) {
      const tryLine = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(tryLine).width <= maxW) {
        cur = tryLine;
        continue;
      }
      if (cur) lines.push(cur);
      cur = '';
      if (ctx.measureText(word).width <= maxW) {
        cur = word;
      } else {
        for (const ch of word) {
          if (ctx.measureText(cur + ch).width > maxW && cur) {
            lines.push(cur);
            cur = ch;
          } else cur += ch;
        }
      }
    }
    lines.push(cur);
  }
  return lines;
}

/** หาขนาดตัวอักษรที่ใหญ่ที่สุดที่ทำให้ข้อความพอดีกรอบ (ตัดบรรทัดได้) */
export function wrapFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  maxW: number,
  maxH: number,
  start: number,
  min: number,
  lhMul = 1.18,
) {
  let s = start;
  for (; s >= min; s -= 1) {
    const lines = wrapText(ctx, text, weight, s, maxW);
    if (lines.length * s * lhMul <= maxH) return { size: s, lines, lh: s * lhMul };
  }
  const lines = wrapText(ctx, text, weight, min, maxW);
  return { size: min, lines, lh: min * lhMul };
}

export function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  cy: number,
  size: number,
  lh: number,
  weight: number,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  const top = cy - (lines.length * lh) / 2 + lh / 2;
  lines.forEach((l, i) => {
    ctx.font = font(weight, size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(l, x, top + i * lh + size * BASE);
  });
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
