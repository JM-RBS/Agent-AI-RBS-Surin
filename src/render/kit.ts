import { alpha, mix, shade, tint } from '../util';
import type { Brand } from '../types';
import { DW } from './layout';
import { noteFit, report } from './report';
import { drawText, fitSize, font, measure, rr } from './text';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export type R = { x: number; y: number; w: number; h: number };

const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('โหลดรูปไม่สำเร็จ'));
      i.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

export async function ensureFonts() {
  await Promise.all([400, 500, 600, 700, 800].map((w) => document.fonts.load(`${w} 24px Prompt`, 'ก้ำงูผ์ปู0123 Aa')));
  await document.fonts.ready;
}

export function box(ctx: CanvasRenderingContext2D, r: R, fill: string | CanvasGradient, rad = 16) {
  ctx.fillStyle = fill;
  rr(ctx, r.x, r.y, r.w, r.h, Math.min(rad, r.h / 2));
  ctx.fill();
}

export function vgrad(ctx: CanvasRenderingContext2D, r: R, c1: string, c2: string) {
  const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}
export function hgrad(ctx: CanvasRenderingContext2D, x0: number, x1: number, c1: string, c2: string) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

export function background(ctx: CanvasRenderingContext2D, brand: Brand, W: number, H: number, bold = false) {
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, tint(brand.primary, 0.78));
  g.addColorStop(0.55, tint(brand.primary, 0.9));
  g.addColorStop(1, tint(brand.primary, 0.94));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const band = (x0: number, w: number, slant: number, fill: string, right: boolean) => {
    ctx.beginPath();
    if (!right) {
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + w, 0);
      ctx.lineTo(x0 + w - slant, H);
      ctx.lineTo(x0 - slant, H);
    } else {
      ctx.moveTo(W - x0, 0);
      ctx.lineTo(W - x0 - w, 0);
      ctx.lineTo(W - x0 - w + slant, H);
      ctx.lineTo(W - x0 + slant, H);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  for (const right of [false, true]) {
    band(60, 70, 260, alpha(brand.primary, 0.1), right);
    band(28, 22, 260, alpha(brand.primary, 0.2), right);
    band(8, 10, 260, alpha(brand.accent, 0.55), right);
  }
  if (bold) {
    // ลิ่มสีหลักขอบซ้าย-ขวา (ตามต้นแบบตารางผ่อนมาตรฐาน)
    ctx.fillStyle = brand.primary;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.25);
    ctx.lineTo(34, H * 0.31);
    ctx.lineTo(34, H * 0.47);
    ctx.lineTo(0, H * 0.53);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, H * 0.6);
    ctx.lineTo(W - 34, H * 0.66);
    ctx.lineTo(W - 34, H * 0.8);
    ctx.lineTo(W, H * 0.86);
    ctx.closePath();
    ctx.fill();
  }
}

/** วาดรูป contain ในกรอบ ไม่ยืด; คืนขนาดที่วาด */
export function drawContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, alignX: 'left' | 'center' | 'right' = 'left') {
  const r = Math.min(w / img.width, h / img.height);
  const dw = img.width * r;
  const dh = img.height * r;
  const dx = alignX === 'left' ? x : alignX === 'right' ? x + w - dw : x + (w - dw) / 2;
  ctx.drawImage(img, dx, y + (h - dh) / 2, dw, dh);
  return { w: dw, h: dh, x: dx };
}

/** โลโก้เพิ่มเติม (ร้าน / ยี่ห้อมือถือ) เรียงในช่วง x0..x1 มุมบน */
export function drawExtras(ctx: CanvasRenderingContext2D, imgs: HTMLImageElement[], x0: number, x1: number, y: number, h: number) {
  if (!imgs.length || x1 - x0 < 60) return;
  const gap = 18;
  const total = imgs.reduce((a, i) => a + (i.width / i.height) * h, 0) + gap * (imgs.length - 1);
  const k = total > x1 - x0 ? (x1 - x0) / total : 1;
  let x = x1 - total * k;
  for (const i of imgs) {
    const w = (i.width / i.height) * h * k;
    ctx.drawImage(i, x, y + (h - h * k) / 2, w, h * k);
    x += w + gap * k;
  }
}

export function badgePill(ctx: CanvasRenderingContext2D, brand: Brand, text: string, rightX: number, y: number, h: number, size: number, italic = false) {
  let s = size;
  while (measure(ctx, text, 800, s) > 420 && s > 14) s -= 1;
  const w = measure(ctx, text, 800, s) + h * 1.1;
  const g = hgrad(ctx, rightX - w, rightX, brand.primary, mix(brand.primary, brand.accent, 0.35));
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = g;
  rr(ctx, rightX - w, y, w, h, h / 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  if (italic) {
    ctx.translate(rightX - w / 2, y + h / 2);
    ctx.transform(1, 0, -0.18, 1, 0, 0);
    drawText(ctx, text, 0, 0, { size: s, weight: 800, color: '#fff', align: 'center' });
  } else drawText(ctx, text, rightX - w / 2, y + h / 2, { size: s, weight: 800, color: '#fff', align: 'center' });
  ctx.restore();
  return { w };
}

/** แถบเอียง 2 สี (สีหลัก + สีเน้น) */
export function ribbons(ctx: CanvasRenderingContext2D, brand: Brand, r1: string, r2: string, x: number, y: number, h: number, maxTotal: number, startSize: number) {
  if (!r1 && !r2) return 0;
  const sk = h * 0.32;
  const padX = h * 0.52;
  let fs = startSize;
  let w1 = 0;
  let w2 = 0;
  for (; fs >= 11; fs -= 1) {
    w1 = r1 ? measure(ctx, r1, 700, fs) + padX * 2 + sk : 0;
    w2 = r2 ? measure(ctx, r2, 700, fs) + padX * 2 + sk : 0;
    if (w1 + w2 + (r1 && r2 ? 6 - sk : 0) <= maxTotal) break;
  }
  noteFit(r1 + r2, startSize, fs, 11, false);
  const para = (px: number, w: number, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(px + sk, y);
    ctx.lineTo(px + w, y);
    ctx.lineTo(px + w - sk, y + h);
    ctx.lineTo(px, y + h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  let cx = x;
  if (r1) {
    para(cx, w1, brand.primary);
    drawText(ctx, r1, cx + w1 / 2, y + h / 2, { size: fs, weight: 700, color: '#fff', align: 'center' });
    cx += w1 + 6 - sk;
  }
  if (r2) {
    para(cx, w2, brand.accent);
    drawText(ctx, r2, cx + w2 / 2, y + h / 2, { size: fs, weight: 700, color: '#fff', align: 'center' });
    cx += w2;
  }
  return cx - x;
}

export function colSize(ctx: CanvasRenderingContext2D, texts: string[], weight: number, rowH: number, mult: number, maxSize: number, cellW: number) {
  const start = Math.min(maxSize, rowH * mult);
  let s = start;
  for (const t of texts) s = Math.min(s, fitSize(ctx, t, weight, s, cellW - 12, 8, true));
  if (s < 10) noteFit(texts.join('|').slice(0, 24), start, s, 8, false);
  return s;
}

export function numCell(
  ctx: CanvasRenderingContext2D,
  r: R,
  t: string,
  weight: number,
  color: string,
  size: number,
  strike = false,
) {
  const s = drawText(ctx, t, r.x + r.w / 2, r.y + r.h / 2, { size, weight, color, align: 'center', maxW: r.w - 12, min: 8 });
  if (strike) {
    ctx.strokeStyle = alpha('#475569', 0.9);
    ctx.lineWidth = Math.max(2, s.size * 0.07);
    ctx.beginPath();
    ctx.moveTo(r.x + r.w / 2 - s.width / 2 - 3, r.y + r.h / 2);
    ctx.lineTo(r.x + r.w / 2 + s.width / 2 + 3, r.y + r.h / 2);
    ctx.stroke();
  }
}

/** ตัวเลข + ท้าย ".-" ตัวเล็กกว่า */
export function numSuffix(ctx: CanvasRenderingContext2D, r: R, num: string, suffix: string, weight: number, color: string, size: number) {
  let s = size;
  const total = (z: number) => measure(ctx, num, weight, z) + measure(ctx, suffix, 500, z * 0.7);
  while (total(s) > r.w - 12 && s > 8) s -= 0.5;
  noteFit(num + suffix, size, s, 8, total(s) > r.w - 12);
  const w = total(s);
  const cy = r.y + r.h / 2;
  const x0 = r.x + r.w / 2 - w / 2;
  drawText(ctx, num, x0, cy, { size: s, weight, color });
  drawText(ctx, suffix, x0 + measure(ctx, num, weight, s), cy, { size: s * 0.7, weight: 500, color });
}

export function footerBar(
  ctx: CanvasRenderingContext2D,
  brand: Brand,
  W: number,
  H: number,
  top: number,
  lines: string[],
  size: number,
  lh: number,
  shopLine: string,
  pagePill?: string,
) {
  ctx.fillStyle = shade(brand.primary, 0.62);
  ctx.fillRect(0, top, W, H - top);
  ctx.fillStyle = brand.accent;
  ctx.fillRect(0, top, W, 6);
  const rows = [...(shopLine ? [{ t: shopLine, bold: true }] : []), ...lines.map((t) => ({ t, bold: false }))];
  const bodyH = H - top - 6;
  const first = top + 6 + bodyH / 2 - (rows.length * lh) / 2 + lh / 2;
  const cx = pagePill ? (W - 130) / 2 + 20 : W / 2;
  rows.forEach((r, i) => {
    drawText(ctx, r.t, cx, first + i * lh, { size: r.bold ? size + 2 : size, weight: r.bold ? 700 : 400, color: 'rgba(255,255,255,0.92)', align: 'center' });
  });
  if (pagePill) {
    const w = 84;
    const h = 38;
    const x = W - 48 - w;
    const y = H - 16 - h;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.stroke();
    drawText(ctx, pagePill, x + w / 2, y + h / 2, { size: 22, weight: 700, color: '#fff', align: 'center' });
  }
}

export function markFooter(cardBottom: number, footerTop: number) {
  const r = report();
  if (r) {
    r.cardBottom = cardBottom;
    r.footerTop = footerTop;
  }
}
export { font, tint, shade, alpha, DW };

/** ข้อความที่มี **คำเน้น** (สีเหลืองหนา) */
export function richLine(ctx: CanvasRenderingContext2D, text: string, x: number, cy: number, size: number, color: string, hi: string, align: 'left' | 'center' = 'left', maxW = Infinity) {
  const parts = text.split('**');
  const widths = (s: number) => parts.map((p, i) => measure(ctx, p, i % 2 ? 800 : 400, s));
  let s = size;
  while (widths(s).reduce((a, b) => a + b, 0) > maxW && s > 9) s -= 0.5;
  noteFit(text.slice(0, 20), size, s, 9, widths(s).reduce((a, b) => a + b, 0) > maxW);
  const w = widths(s);
  const total = w.reduce((a, b) => a + b, 0);
  let cx = align === 'center' ? x - total / 2 : x;
  parts.forEach((p, i) => {
    if (p) drawText(ctx, p, cx, cy, { size: s, weight: i % 2 ? 800 : 400, color: i % 2 ? hi : color });
    cx += w[i];
  });
  return total;
}

/** พื้นสว่างเกือบขาว + ลิ่มสีหลักที่ขอบ (ตามต้นแบบ 3A) */
export function bgLight(ctx: CanvasRenderingContext2D, brand: Brand, W: number, H: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, tint(brand.primary, 0.975));
  g.addColorStop(1, tint(brand.primary, 0.93));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const wedge = (x: number, y1: number, y2: number, dir: 1 | -1) => {
    const gg = ctx.createLinearGradient(x, y1, x + dir * 24, y2);
    gg.addColorStop(0, tint(brand.primary, 0.25));
    gg.addColorStop(1, brand.primary);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x + dir * 22, y1 + 30);
    ctx.lineTo(x + dir * 22, y2 - 30);
    ctx.lineTo(x, y2);
    ctx.closePath();
    ctx.fill();
  };
  wedge(0, H * 0.205, H * 0.39, 1);
  wedge(W, H * 0.62, H * 0.81, -1);
}

/** แยกความจุ (เช่น 8/256GB) ออกจากท้ายชื่อรุ่น — ใช้กับ Android */
export function splitStorage(model: string): { name: string; storage: string } {
  const re = /\s*\b(\d{1,2}\s*\/\s*\d{1,4}(?:\s*(?:GB|G|TB))?|\d{3,4}\s*GB|\d\s*TB)(?![\w.])/gi;
  let last: RegExpExecArray | null = null;
  for (let m = re.exec(model); m; m = re.exec(model)) last = m;
  if (!last) return { name: model, storage: '' };
  const name = (model.slice(0, last.index) + model.slice(last.index + last[0].length)).replace(/\s+/g, ' ').trim();
  return { name: name || model, storage: last[1].replace(/\s+/g, '').toUpperCase().replace(/G$/, 'GB') };
}
