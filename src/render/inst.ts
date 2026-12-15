import { alpha, fmt, mix, shade, tint } from '../util';
import { drawC } from './inst3c';
import type { PageB } from './layout';
import type { Brand, RowS, SizeKey } from '../types';
import {
  DW, MARGIN, designH, groupBy, packGroups, shopLineOf, type Env, type Options, type PageS,
} from './layout';
import { background, badgePill, box, clamp, colSize, drawContain, drawExtras, footerBar, hgrad, markFooter, numSuffix, ribbons, vgrad, type R } from './kit';
import { rec, report } from './report';
import { drawLines, drawText, measure, rr, wrapFit, wrapText } from './text';

/* ---------- โครงภาพ (ตามต้นแบบ references/standard-installment-table) ---------- */
const PAD = 14;
const TAB_H = 46;
const GROUP_GAP = 10;
export const S_MIN = 34;
export const S_MAX = 72;
export const C_MIN = 40;
export const C_MAX = 84;
export const S_MAX_GROUPS = 8;

export interface InstFrame {
  H: number;
  noteLines: string[];
  noteSize: number;
  headerBottom: number;
  gift: { y: number; h: number } | null;
  ais: { y: number; h: number } | null;
  tableTop: number;
  tableBottom: number;
  footerTop: number;
  footerLines: string[];
  footerSize: number;
  footerLH: number;
  shopLine: string;
}

export function instFrame(ctx: CanvasRenderingContext2D, brand: Brand, kind: 'std', size: SizeKey, opts: Options): InstFrame {
  const H = designH(size);
  let ns = 19;
  let noteLines: string[] = [];
  for (; ns >= 13; ns -= 1) {
    noteLines = brand.interestNote.trim() ? wrapText(ctx, brand.interestNote.trim(), 500, ns, 640) : [];
    if (noteLines.length <= 3) break;
  }
  let y = Math.max(164 + noteLines.length * ns * 1.4, 166) + 8;
  const headerBottom = y;
  const gift = null;
  const ais = null;
  void kind;
  let fs = 14;
  let lines: string[] = [];
  for (; fs >= 9; fs -= 1) {
    lines = wrapText(ctx, brand.legal.trim() || ' ', 400, fs, DW - MARGIN * 2 - 120);
    if (lines.length <= 5) break;
  }
  const lh = fs * 1.5;
  const shopLine = shopLineOf(opts.shop);
  const footerH = Math.max(84, (lines.length + (shopLine ? 1 : 0)) * lh + 36);
  const footerTop = H - footerH;
  return { H, noteLines, noteSize: ns, headerBottom, gift, ais, tableTop: y + 4, tableBottom: footerTop - 22, footerTop, footerLines: lines, footerSize: fs, footerLH: lh, shopLine };
}

const availH = (f: InstFrame) => f.tableBottom - f.tableTop - PAD * 2 - TAB_H - 10;

export function paginateS(rows: RowS[], ctx: CanvasRenderingContext2D, brand: Brand, size: SizeKey, opts: Options): PageS[] {
  const groups = groupBy(rows.filter((r) => r.model.trim()));
  if (!groups.length) return [];
  const pages = packGroups(groups, availH(instFrame(ctx, brand, 'std', size, opts)), S_MIN, GROUP_GAP, S_MAX_GROUPS);
  return pages.map((g, i) => ({ kind: 'std' as const, badge: opts.series, groups: g, pageNo: i + 1, pageTotal: pages.length }));
}

/* ---------- วาด ---------- */

interface Tab {
  label: string;
  wt: number;
}

export function drawInst(ctx: CanvasRenderingContext2D, page: PageS | PageB, env: Env, H: number) {
  if (page.kind === 'inst') return drawC(ctx, page, env, H);
  const { brand, opts, assets } = env;
  const f = instFrame(ctx, brand, 'std', env.size, opts);
  background(ctx, brand, DW, H, true);
  header(ctx, env, f, page);
  tableStd(ctx, env, f, page);
  footerBar(ctx, brand, DW, H, f.footerTop, f.footerLines, f.footerSize, f.footerLH, f.shopLine, `${page.pageNo}/${page.pageTotal}`);
  const r = report();
  if (r) {
    r.footerTop = f.footerTop;
    r.logoUsed = assets.logoKey;
  }
}

function header(ctx: CanvasRenderingContext2D, env: Env, f: InstFrame, page: PageS) {
  const { brand, assets, opts } = env;
  const right = DW - MARGIN;
  const dark = shade(brand.primary, 0.4);
  let badgeW = 0;
  if (page.badge.trim()) badgeW = badgePill(ctx, brand, page.badge, right, 34, 68, 42, true).w;
  // ชิปขาวใต้ป้าย
  const chip = `ตารางผ่อนชำระรายเดือน · ${brand.name}`;
  let cs = 19;
  while (measure(ctx, chip, 600, cs) > 520 && cs > 11) cs -= 1;
  const cw = measure(ctx, chip, 600, cs) + 40;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.15)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  box(ctx, { x: right - cw, y: 118, w: cw, h: 38 }, '#fff', 19);
  ctx.restore();
  drawText(ctx, chip, right - cw / 2, 137, { size: cs, weight: 600, color: dark, align: 'center' });

  let logoRight = MARGIN;
  if (assets.logo) {
    const d = drawContain(ctx, assets.logo, MARGIN, 32, 380, 60);
    logoRight = d.x + d.w;
  } else {
    logoRight = MARGIN + drawText(ctx, brand.name, MARGIN, 62, { size: 40, weight: 800, color: shade(brand.primary, 0.2), maxW: 380, min: 16 }).width;
  }
  drawExtras(ctx, assets.extras, logoRight + 24, right - badgeW - 24, 34, 56);

  const product = page.badge || brand.badge;
  const r1 = brand.ribbon1.replace(/\[สินค้า\]/g, product).trim();
  const r2 = brand.ribbon2.replace(/\[สินค้า\]/g, product).trim();
  ribbons(ctx, brand, r1, r2, MARGIN, 104, 44, 640, 24);
  f.noteLines.forEach((l, i) => drawText(ctx, l, MARGIN, 172 + i * f.noteSize * 1.4 + f.noteSize * 0.5, { size: f.noteSize, weight: 500, color: dark }));
  void opts;
}

/* ---------- ตาราง ---------- */

function cardAndTabs(ctx: CanvasRenderingContext2D, env: Env, f: InstFrame, tabs: Tab[], bodyH: number) {
  const { brand } = env;
  const x = MARGIN;
  const w = DW - MARGIN * 2;
  const h = PAD * 2 + TAB_H + 10 + bodyH;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.2)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  rr(ctx, x, f.tableTop, w, h, 28);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  rr(ctx, x, f.tableTop, w, h, 28);
  ctx.stroke();
  markFooter(f.tableTop + h, f.footerTop);

  const ix = x + PAD;
  const iw = w - PAD * 2;
  const total = tabs.reduce((a, t) => a + t.wt, 0);
  const slots: { x: number; w: number }[] = [];
  let cx = ix;
  for (const t of tabs) {
    const sw = (iw * t.wt) / total;
    slots.push({ x: cx, w: sw });
    cx += sw;
  }
  const rep = report();
  if (rep) rep.cols = tabs.map((t) => t.label);
  tabs.forEach((t, i) => {
    const s = slots[i];
    const r = { x: s.x + 2, y: f.tableTop + PAD, w: s.w - 4, h: TAB_H };
    ctx.fillStyle = vgrad(ctx, r, mix(brand.primary, '#000', 0.12), shade(brand.primary, 0.32));
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, [14, 14, 4, 4]);
    ctx.fill();
    drawText(ctx, t.label, r.x + r.w / 2, r.y + r.h / 2, { size: 21, weight: 700, color: '#fff', align: 'center', maxW: r.w - 12, min: 10 });
  });
  return { slots, rowsTop: f.tableTop + PAD + TAB_H + 10, ix, iw };
}

const inner = (s: { x: number; w: number }, y: number, h: number, g = 4): R => ({ x: s.x + g, y: y + g, w: s.w - g * 2, h: h - g * 2 });

export function softBox(ctx: CanvasRenderingContext2D, r: R, fill: string, brand: Brand, rad = 10, border = true) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.13)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  box(ctx, r, fill, rad);
  ctx.restore();
  if (border) {
    ctx.strokeStyle = alpha(brand.primary, 0.1);
    ctx.lineWidth = 1;
    rr(ctx, r.x, r.y, r.w, r.h, Math.min(rad, r.h / 2));
    ctx.stroke();
  }
}

export function groupBlock(ctx: CanvasRenderingContext2D, brand: Brand, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.14)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = tint(brand.primary, 0.965);
  rr(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = alpha(brand.primary, 0.16);
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 16);
  ctx.stroke();
}

/** ชื่อรุ่น + ป้ายความจุ (ขอบสีหลัก) */
export function modelBlock(ctx: CanvasRenderingContext2D, brand: Brand, r: R, name: string, storage: string, start: number, black = false) {
  const dark = shade(brand.primary, 0.45);
  const px = 12;
  const chipText = storage.trim() ? (black ? storage.trim() : `(${storage.trim()})`) : '';
  const ch = chipText ? clamp(start * 0.85, 16, 26) : 0;
  const f = wrapFit(ctx, name, 700, r.w - px * 2, Math.max(20, r.h - ch - 14), start, 11, 1.15);
  const block = f.lines.length * f.lh + (ch ? ch + 6 : 0);
  let y = r.y + (r.h - block) / 2;
  drawLines(ctx, f.lines, r.x + px, y + (f.lines.length * f.lh) / 2, f.size, f.lh, 700, dark);
  y += f.lines.length * f.lh + 6;
  if (chipText) {
    const cs = ch * 0.6;
    let w = measure(ctx, chipText, 600, cs) + 20;
    w = Math.min(w, r.w - px * 2);
    ctx.fillStyle = black ? '#111' : '#fff';
    rr(ctx, r.x + px, y, w, ch, ch / 2);
    ctx.fill();
    if (!black) {
      ctx.strokeStyle = brand.primary;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    drawText(ctx, chipText, r.x + px + w / 2, y + ch / 2, { size: cs, weight: black ? 700 : 600, color: black ? '#fff' : brand.primary, align: 'center', maxW: w - 8, min: 8 });
  }
}

export const pctText = (v: number | null) => (v == null ? '-' : `${Number.isInteger(v) ? v : v.toFixed(1)}%`);
export const downOf = (price: number | null, pct: number | null) => (price != null && pct != null ? (price * pct) / 100 : null);

export function nameSizeFor(ctx: CanvasRenderingContext2D, items: { name: string; storage: string; h: number }[], w: number) {
  let s = 26;
  for (const it of items) {
    const start = clamp(it.h * 0.2, 14, 26);
    s = Math.min(s, start);
    const chipH = it.storage ? clamp(start * 0.85, 16, 26) : 0;
    s = Math.min(s, wrapFit(ctx, it.name, 700, w - 24, Math.max(20, it.h - chipH - 14), start, 11, 1.15).size);
  }
  return s;
}

export function tableStd(ctx: CanvasRenderingContext2D, env: Env, f: InstFrame, page: PageS) {
  const { brand } = env;
  const tabs: Tab[] = [
    { label: 'รุ่น', wt: 25 },
    { label: 'ราคา', wt: 12.5 },
    { label: 'จำนวนเดือนผ่อน', wt: 14.5 },
    { label: 'สัดส่วนเงินดาวน์', wt: 14.5 },
    { label: 'ยอดดาวน์', wt: 13 },
    { label: 'ผ่อนต่อเดือน*', wt: 18 },
  ];
  const nRows = page.groups.reduce((a, g) => a + g.length, 0);
  const gaps = (page.groups.length - 1) * GROUP_GAP;
  const rowH = clamp((availH(f) - gaps) / nRows, S_MIN, S_MAX);
  const { slots, rowsTop, ix, iw } = cardAndTabs(ctx, env, f, tabs, rowH * nRows + gaps);
  const all = page.groups.flat();
  const cw = (i: number) => slots[i].w - 8;
  const sPct = colSize(ctx, all.map((r) => pctText(r.downPct)), 700, rowH, 0.46, 24, cw(3));
  const sDown = colSize(ctx, all.map((r) => fmt(downOf(r.price, r.downPct))), 600, rowH, 0.46, 24, cw(4));
  const sMon = colSize(ctx, all.map((r) => `${fmt(r.monthly)}.-`), 800, rowH, 0.56, 32, cw(5));
  const nameS = nameSizeFor(ctx, page.groups.map((g) => ({ name: g[0].model, storage: g[0].storage, h: g.length * rowH })), slots[0].w);
  const dark = shade(brand.primary, 0.45);

  let y = rowsTop;
  for (const g of page.groups) {
    const gh = g.length * rowH;
    groupBlock(ctx, brand, ix, y, iw, gh);
    const first = g[0];
    modelBlock(ctx, brand, inner(slots[0], y, gh, 2), first.model, first.storage, nameS, env.opts.device === 'android');
    const priceR = inner(slots[1], y, gh);
    numSuffix(ctx, priceR, fmt(first.price), '.-', 800, brand.accent, clamp(gh * 0.14, 15, 26));
    rec(first.id, 'price', first.price, `${fmt(first.price)}.-`);
    // จำนวนเดือน (รวมเซลล์)
    drawText(ctx, first.months == null ? '-' : String(first.months), slots[2].x + slots[2].w / 2, y + gh / 2, {
      size: clamp(gh * 0.16, 16, 28), weight: 800, color: dark, align: 'center', maxW: slots[2].w - 10,
    });
    rec(first.id, 'months', first.months, first.months == null ? '-' : String(first.months));

    g.forEach((r, i) => {
      const ry = y + i * rowH;
      const rep = report();
      if (rep) rep.rects[r.id] = { x: ix, y: ry, w: iw, h: rowH };
      const down = downOf(r.price, r.downPct);
      const zero = !r.downPct;
      const a = inner(slots[3], ry, rowH);
      softBox(ctx, a, '#fff', brand);
      drawText(ctx, pctText(r.downPct), a.x + a.w / 2, a.y + a.h / 2, { size: sPct, weight: 700, color: brand.primary, align: 'center' });
      rec(r.id, 'downPct', r.downPct, pctText(r.downPct));
      const b = inner(slots[4], ry, rowH);
      softBox(ctx, b, '#fff', brand);
      const dtxt = zero || down == null ? '-' : fmt(down);
      drawText(ctx, dtxt, b.x + b.w / 2, b.y + b.h / 2, { size: sDown, weight: 600, color: dark, align: 'center' });
      rec(r.id, 'down', zero ? null : down, dtxt);
      const c = inner(slots[5], ry, rowH);
      softBox(ctx, c, tint(brand.primary, 0.9), brand, 12);
      numSuffix(ctx, c, fmt(r.monthly), '.-', 800, dark, sMon);
      rec(r.id, 'monthly', r.monthly, `${fmt(r.monthly)}.-`);
    });
    y += gh + GROUP_GAP;
  }
}

