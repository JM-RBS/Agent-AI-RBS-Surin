import { alpha, fmt, mix, shade, tint } from '../util';
import { formatPeriod } from '../parse/numbers';
import {
  A_MARGIN, A_MAX, A_MIN, HEAD_H, PAD, SDC_MAX, SDC_MIN, TH_H, DW,
  computeFrame, designH, type Env, type Frame, type Page, type PageA,
} from './layout';
import { splitStorage, badgePill, bgLight, box, clamp, colSize, drawContain, hgrad, markFooter, numCell, richLine, ribbons, vgrad, type R } from './kit';
import { drawInst } from './inst';
import { rec, report } from './report';
import { drawLines, drawText, measure, rr, wrapFit } from './text';

export { loadImage, ensureFonts } from './kit';

const GAP = 3;
const INK = '#0b1437';

/** วาดหน้าหนึ่งลงบน canvas ที่ความกว้างพิกเซล pxW (พิกัดออกแบบ 1080 หน่วย) */
export function drawPage(canvas: HTMLCanvasElement, page: Page, env: Env, pxW: number) {
  const H = designH(env.size);
  canvas.width = Math.round(pxW);
  canvas.height = Math.round((H * pxW) / DW);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / DW, 0, 0, canvas.height / H, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  if (page.kind === 'std' || page.kind === 'inst') return drawInst(ctx, page, env, H);
  drawA(ctx, page, env, H);
}

function drawA(ctx: CanvasRenderingContext2D, page: PageA, env: Env, H: number) {
  const { brand, opts, assets } = env;
  const f = computeFrame(env.size, opts);
  bgLight(ctx, brand, DW, H);
  header(ctx, env, page);
  table(ctx, env, page, f);
  footer(ctx, env, page, f);
  const r = report();
  if (r) {
    r.footerTop = f.footerTop;
    r.logoUsed = assets.logoKey;
  }
}

function header(ctx: CanvasRenderingContext2D, env: Env, page: PageA) {
  const { brand, assets, opts } = env;
  const right = DW - A_MARGIN;
  let badgeW = 0;
  if (page.badge.trim()) badgeW = badgePill(ctx, brand, page.badge, right, 34, 66, 38, true).w;
  const sub = page.kind === 'sdc' ? 'ราคาปกติ + ส่วนลด SDC' : 'ลดราคา';
  const rt = page.kind === 'sdc' && page.pageTotal === 1 ? sub : `หน้า ${page.pageNo}/${page.pageTotal} · ${sub}`;
  drawText(ctx, rt, right, 126, { size: 20, weight: 700, color: brand.primary, align: 'right', maxW: 360, min: 12 });

  const leftMax = DW - A_MARGIN * 2 - badgeW - 30;
  if (assets.logo) drawContain(ctx, assets.logo, A_MARGIN, 24, Math.min(300, leftMax), 40);
  else drawText(ctx, brand.name, A_MARGIN, 44, { size: 34, weight: 800, color: INK, maxW: leftMax, min: 16 });

  const product = page.badge || brand.badge;
  const rb = (t: string) => t.replace(/\[สินค้า\]/g, product).replace(/\s{2,}/g, ' ').trim();
  ribbons(ctx, brand, rb(brand.ribbon1), rb(brand.ribbon2), A_MARGIN, 72, 36, leftMax, 22);

  const t = brand.titles[page.kind];
  const maxW = DW - A_MARGIN * 2 - (badgeW > 0 ? 0 : 0);
  const hl = t.highlight.trim();
  const idx = hl ? t.headline.indexOf(hl) : -1;
  const parts = idx >= 0 ? [t.headline.slice(0, idx), hl, t.headline.slice(idx + hl.length)] : [t.headline, '', ''];
  let hs = 66;
  const total = (s: number) => parts.reduce((a, p) => a + (p ? measure(ctx, p, 800, s) : 0), 0);
  while (total(hs) > maxW && hs > 28) hs -= 1;
  let hx = A_MARGIN;
  parts.forEach((p, i) => {
    if (!p) return;
    hx += drawText(ctx, p, hx, 144, { size: hs, weight: 800, color: i === 1 ? brand.accent : INK }).width;
  });
  const subline = t.subline.replace(/\{month\}/g, opts.monthText.trim()).replace(/\{finance\}/g, brand.name).trim();
  if (subline) drawText(ctx, subline, A_MARGIN, 190, { size: 22, weight: 500, color: '#475569', maxW, min: 12 });
}

/* ---------- ตาราง ---------- */

type Slot = { x: number; w: number };
const cell = (s: Slot, y: number, h: number): R => ({ x: s.x + GAP, y: y + GAP, w: s.w - GAP * 2, h: h - GAP * 2 });

function whiteBox(ctx: CanvasRenderingContext2D, r: R, fill = '#fff', stroke = 'rgba(100,116,139,0.22)', rad = 10) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.08)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = fill;
  rr(ctx, r.x, r.y, r.w, r.h, Math.min(rad, r.h / 2));
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  rr(ctx, r.x, r.y, r.w, r.h, Math.min(rad, r.h / 2));
  ctx.stroke();
}

function table(ctx: CanvasRenderingContext2D, env: Env, page: PageA, f: Frame) {
  const { brand, opts } = env;
  const isPromo = page.kind === 'promo';
  const labels = isPromo ? ['รุ่น', 'ราคาปกติ', 'ราคาโปร', 'ลดไป (บาท)', 'ระยะเวลา'] : ['รุ่น', 'ราคาปกติ', 'ช่วยดาวน์ SDC', 'ระยะเวลา'];
  const wts = isPromo ? [46, 11.5, 12.5, 13.5, 14.5] : [51.7, 13.9, 16.9, 15];
  const nRows = page.rows.length;
  const heads = page.sections.filter((s) => s.title).length;
  const avail = f.tableBottom - f.tableTop - PAD * 2 - TH_H - 8;
  const [mn, mx] = isPromo ? [A_MIN, A_MAX] : [SDC_MIN, SDC_MAX];
  const rowH = clamp((avail - heads * HEAD_H) / nRows, mn, mx);
  const bodyH = nRows * rowH + heads * HEAD_H;
  const x = A_MARGIN;
  const w = DW - A_MARGIN * 2;
  const cardH = PAD * 2 + TH_H + 8 + bodyH;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.14)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  rr(ctx, x, f.tableTop, w, cardH, 28);
  ctx.fill();
  ctx.restore();
  markFooter(f.tableTop + cardH, f.footerTop);

  const ix = x + PAD;
  const iw = w - PAD * 2;
  const hy = f.tableTop + PAD;
  ctx.fillStyle = hgrad(ctx, ix, ix + iw, brand.primary, mix(brand.primary, '#ffffff', 0.12));
  rr(ctx, ix, hy, iw, TH_H, 14);
  ctx.fill();
  const tot = wts.reduce((a, b) => a + b, 0);
  const slots: Slot[] = [];
  let cx = ix;
  for (const wt of wts) {
    slots.push({ x: cx, w: (iw * wt) / tot });
    cx += (iw * wt) / tot;
  }
  const rep = report();
  if (rep) rep.cols = labels;
  labels.forEach((l, i) => {
    if (i === 0) drawText(ctx, l, slots[0].x + 22, hy + TH_H / 2, { size: 20, weight: 700, color: '#fff', maxW: slots[0].w - 30, min: 10 });
    else drawText(ctx, l, slots[i].x + slots[i].w / 2, hy + TH_H / 2, { size: 20, weight: 700, color: '#fff', align: 'center', maxW: slots[i].w - 12, min: 9 });
  });

  const periods = new Map(page.rows.map((r) => [r.id, formatPeriod(r.period) || '-']));
  const disc = (r: PageA['rows'][number]) => (r.normal ?? 0) - (r.promo ?? 0);
  const cw = (i: number) => slots[i].w - GAP * 2;
  const rows = page.rows;
  const sNormal = colSize(ctx, rows.map((r) => fmt(r.normal)), isPromo ? 500 : 600, rowH, isPromo ? 0.4 : 0.5, 26, cw(1));
  const sPromo = isPromo ? colSize(ctx, rows.map((r) => fmt(r.promo)), 800, rowH, 0.5, 32, cw(2)) : 0;
  const sDisc = isPromo ? colSize(ctx, rows.map((r) => `ลด ${fmt(disc(r))}`), 700, rowH, 0.4, 24, cw(3)) : 0;
  const sSdc = !isPromo ? colSize(ctx, rows.map((r) => fmt(r.sdc)), 800, rowH, 0.52, 30, cw(2)) : 0;
  const pi = isPromo ? 4 : 3;
  const sPer = colSize(ctx, rows.map((r) => periods.get(r.id)!), 600, rowH, 0.34, 20, cw(pi));
  const nameStart = Math.min(24, rowH * 0.42);
  let nameS = nameStart;
  const android = opts.device === 'android';
  const parts = (r: { model: string }) => (android ? splitStorage(r.model) : { name: r.model, storage: '' });
  for (const r of rows) nameS = Math.min(nameS, nameLayout(ctx, parts(r).name, r.code, parts(r).storage, cw(0), rowH, nameStart, nameS).f.size);

  let y = hy + TH_H + 8;
  for (const sec of page.sections) {
    if (sec.title) {
      box(ctx, { x: ix + 6, y: y + 8, w: 5, h: 20 }, brand.accent, 3);
      drawText(ctx, sec.title, ix + 20, y + HEAD_H / 2 + 1, { size: 21, weight: 800, color: brand.primary, maxW: 400, min: 10 });
      y += HEAD_H;
    }
    for (const r of sec.rows) {
      if (rep) rep.rects[r.id] = { x: ix, y, w: iw, h: rowH };
      const m = cell(slots[0], y, rowH);
      whiteBox(ctx, m);
      drawName(ctx, brand.primary, m, parts(r).name, r.code, parts(r).storage, rowH, nameS);
      const nr = cell(slots[1], y, rowH);
      whiteBox(ctx, nr);
      numCell(ctx, nr, fmt(r.normal), isPromo ? 500 : 600, isPromo ? '#64748b' : INK, sNormal, isPromo);
      rec(r.id, 'normal', r.normal, fmt(r.normal));
      if (isPromo) {
        const pr = cell(slots[2], y, rowH);
        whiteBox(ctx, pr, tint(brand.accent, 0.94), alpha(brand.accent, 0.28));
        numCell(ctx, pr, fmt(r.promo), 800, brand.accent, sPromo);
        rec(r.id, 'promo', r.promo, fmt(r.promo));
        const dr = cell(slots[3], y, rowH);
        box(ctx, dr, vgrad(ctx, dr, mix(brand.primary, '#fff', 0.1), shade(brand.primary, 0.15)), 10);
        numCell(ctx, dr, `ลด ${fmt(disc(r))}`, 700, '#fff', sDisc);
        rec(r.id, 'discount', disc(r), `ลด ${fmt(disc(r))}`);
      } else {
        const sr = cell(slots[2], y, rowH);
        box(ctx, sr, vgrad(ctx, sr, '#34d399', '#059669'), 10);
        numCell(ctx, sr, fmt(r.sdc), 800, '#fff', sSdc);
        rec(r.id, 'sdc', r.sdc, fmt(r.sdc));
      }
      const per = cell(slots[pi], y, rowH);
      const odd = r.period.trim() !== '' && periods.get(r.id) !== page.refPeriod;
      whiteBox(ctx, per, odd ? '#fff3c4' : '#fff', odd ? '#f2d36b' : 'rgba(100,116,139,0.22)');
      numCell(ctx, per, periods.get(r.id)!, 600, odd ? '#92400e' : shade(brand.primary, 0.5), sPer);
      y += rowH;
    }
  }
}

function nameLayout(ctx: CanvasRenderingContext2D, name: string, code: string, storage: string, cellW: number, rowH: number, start: number, cap: number) {
  const h = rowH - GAP * 2;
  const chipS = clamp(rowH * 0.24, 10, 15);
  const codeW = code.trim() ? measure(ctx, code, 600, chipS) + 18 : 0;
  const stS = clamp(rowH * 0.27, 11, 17);
  const stW = storage ? measure(ctx, storage, 700, stS) + 22 : 0;
  const chipW = codeW + stW + (codeW && stW ? 6 : 0);
  const maxW = cellW - 36 - (chipW ? chipW + 10 : 0);
  const f = wrapFit(ctx, name, 700, maxW, h - 6, Math.min(start, cap), 11, 1.12);
  return { f, chipS, chipW, codeW, stW, stS };
}

function drawName(ctx: CanvasRenderingContext2D, primary: string, r: R, name: string, code: string, storage: string, rowH: number, size: number) {
  const L = nameLayout(ctx, name, code, storage, r.w + GAP * 2, rowH, size, size);
  const px = r.x + 16;
  drawLines(ctx, L.f.lines, px, r.y + r.h / 2, L.f.size, L.f.lh, 700, INK);
  if (!L.chipW) return;
  const ch = clamp(L.chipS * 1.6, 17, 26);
  let cx: number;
  if (L.f.lines.length === 1) {
    ctx.font = `700 ${L.f.size}px Prompt, sans-serif`;
    cx = px + ctx.measureText(L.f.lines[0]).width + 10;
  } else cx = r.x + r.w - 14 - L.chipW;
  const cy = r.y + (r.h - ch) / 2;
  if (storage) {
    // ความจุ = วงรีสีดำ ต่อท้ายชื่อรุ่น (Android)
    ctx.fillStyle = '#111';
    rr(ctx, cx, cy, L.stW, ch, ch / 2);
    ctx.fill();
    drawText(ctx, storage, cx + L.stW / 2, r.y + r.h / 2, { size: L.stS, weight: 700, color: '#fff', align: 'center' });
    cx += L.stW + 6;
  }
  if (code.trim()) {
    ctx.fillStyle = tint(primary, 0.96);
    rr(ctx, cx, cy, L.codeW, ch, ch / 2);
    ctx.fill();
    ctx.strokeStyle = alpha(primary, 0.55);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawText(ctx, code, cx + L.codeW / 2, r.y + r.h / 2, { size: L.chipS, weight: 600, color: primary, align: 'center' });
  }
}

function footer(ctx: CanvasRenderingContext2D, env: Env, page: PageA, f: Frame) {
  const { brand } = env;
  const g = hgrad(ctx, 0, DW, shade(brand.primary, 0.45), brand.primary);
  ctx.fillStyle = g;
  ctx.fillRect(0, f.footerTop, DW, f.H - f.footerTop);
  const odd = [...new Set(page.rows.map((r) => formatPeriod(r.period)).filter((p) => p && p !== page.refPeriod))];
  const parts = [
    page.kind === 'promo' ? 'ราคาปกติและราคาโปร ชำระได้ทุกประเภท' : 'ช่วยดาวน์ SDC ใช้กับราคาปกติ ชำระผ่าน Payment SDC',
    odd.length ? `**ช่องสีเหลือง** = ระยะเวลาต่างจากส่วนใหญ่ (${odd.join(' / ')})` : '',
    brand.footer.trim(),
  ].filter(Boolean);
  const line = parts.join('  |  ');
  const cy = f.shopLine ? f.footerTop + 28 : f.footerTop + (f.H - f.footerTop) / 2;
  richLine(ctx, line, 36, cy, 19, 'rgba(255,255,255,0.88)', '#fde047', 'left', DW - 72);
  if (f.shopLine) drawText(ctx, f.shopLine, 36, f.footerTop + 66, { size: 20, weight: 700, color: '#fff', maxW: DW - 72, min: 10 });
}
