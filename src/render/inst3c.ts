/** 3C ตารางดาวน์ + ผ่อน 12/18/24 (แบบ iPhone / iPad) ตามต้นแบบ iphone-*.png / ipad-*.png */
import { alpha, fmt, mix, shade, tint } from '../util';
import type { Brand, RowB, SizeKey } from '../types';
import { DW, designH, groupBy, packGroups, shopLineOf, type Env, type Options, type PageB } from './layout';
import { background, badgePill, box, clamp, colSize, drawContain, drawExtras, hgrad, markFooter, numSuffix, richLine, ribbons, vgrad, type R } from './kit';
import { downOf, pctText } from './inst';
import { icon } from '../render/poster';
import { rec, report } from './report';
import { drawLines, drawText, measure, rr, wrapFit, wrapText } from './text';

const M = 34;
const PAD = 12;
const TAB = 44;
const GG = 8; // ช่องว่างระหว่างการ์ดรุ่น
const ROW_MIN = 30;
const ROW_MAX = 104;
const FEAT_ICONS = ['downFrom', 'months24', 'fast', 'idCard'];

interface F3 {
  H: number;
  noteLines: string[];
  noteSize: number;
  barsY: number;
  barsH: number; // 0 = ไม่มีแถบ
  featStrip: { y: number; h: number } | null;
  tableTop: number;
  tableBottom: number;
  footerTop: number;
  footerLines: string[];
  footerSize: number;
  footerLH: number;
  shopLine: string;
}

function frame(ctx: CanvasRenderingContext2D, brand: Brand, size: SizeKey, opts: Options, single: boolean): F3 {
  const H = designH(size);
  const noteLines = brand.subLines.split('\n').filter((l) => l.trim());
  const barsY = 222;
  const hasGift = !!opts.giftText.trim();
  const barsH = hasGift || opts.ais ? 78 : 0;
  let y = barsY + (barsH ? barsH + 14 : 0);
  let featStrip = null;
  if (single && !barsH) {
    featStrip = { y: barsY, h: 82 };
    y = barsY + 82 + 16;
  } else if (single && barsH) {
    // มีแถบอยู่แล้ว ใส่แถบจุดเด่นต่ออีกชั้นถ้าที่พอ
    featStrip = { y, h: 74 };
    y += 74 + 12;
  }
  const legal = brand.legalC.split('\n');
  const lines = [...(opts.ais ? [`ดาวน์สุทธิ AIS = เงินดาวน์หักส่วนลด ${fmt(opts.aisAmount)} บาท เมื่อสมัคร ${opts.aisPackage} (${fmt(opts.aisAmount)})`] : []), ...legal].filter((l) => l.trim());
  const shopLine = shopLineOf(opts.shop);
  const lh = 23;
  const footerH = Math.max(84, (lines.length + (shopLine ? 1 : 0)) * lh + 34);
  const footerTop = H - footerH;
  return { H, noteLines, noteSize: 17, barsY, barsH, featStrip, tableTop: y, tableBottom: footerTop - 16, footerTop, footerLines: lines, footerSize: 15.5, footerLH: lh, shopLine };
}

const availOf = (f: F3) => f.tableBottom - f.tableTop - PAD * 2 - TAB - 8;

export function paginateC(rows: RowB[], ctx: CanvasRenderingContext2D, brand: Brand, size: SizeKey, opts: Options): PageB[] {
  const groups = groupBy(rows.filter((r) => r.model.trim()));
  if (!groups.length) return [];
  const mk = (left: RowB[][], right: RowB[][], single: boolean, i: number, n: number): PageB => ({
    kind: 'inst', badge: opts.series, groups: [...left, ...right], left, right, single, pageNo: i + 1, pageTotal: n,
  });
  if (groups.length <= 6) {
    const f = frame(ctx, brand, size, opts, true);
    const pages = packGroups(groups, availOf(f), ROW_MIN + 4, GG);
    if (pages.length === 1) return [mk(pages[0], [], true, 0, 1)];
  }
  const f = frame(ctx, brand, size, opts, false);
  let sides = packGroups(groups, availOf(f), ROW_MIN, GG);
  if (sides.length === 1 && groups.length > 1) {
    const h = Math.ceil(groups.length / 2);
    sides = [groups.slice(0, h), groups.slice(h)];
  }
  const pages: PageB[] = [];
  for (let i = 0; i < sides.length; i += 2) pages.push(mk(sides[i], sides[i + 1] ?? [], false, i / 2, Math.ceil(sides.length / 2)));
  return pages;
}

export function drawC(ctx: CanvasRenderingContext2D, page: PageB, env: Env, H: number) {
  const { brand, opts, assets } = env;
  const f = frame(ctx, brand, env.size, opts, page.single);
  background(ctx, brand, DW, H, true);
  header(ctx, env, f, page);
  if (f.barsH) bars(ctx, env, f);
  if (f.featStrip) featStrip(ctx, env, f.featStrip);
  table(ctx, env, f, page);
  footer(ctx, env, f, page);
  const r = report();
  if (r) {
    r.footerTop = f.footerTop;
    r.logoUsed = assets.logoKey;
  }
}

function header(ctx: CanvasRenderingContext2D, env: Env, f: F3, page: PageB) {
  const { brand, assets, opts } = env;
  const right = DW - M;
  const dark = shade(brand.primary, 0.45);
  let badgeW = 0;
  if (page.badge.trim()) badgeW = badgePill(ctx, brand, page.badge, right, 34, 78, 46, true).w;
  const chip = `ตารางผ่อนชำระรายเดือน · ${brand.name}`;
  let cs = 18;
  while (measure(ctx, chip, 600, cs) > 330 && cs > 10) cs -= 1;
  const cw = measure(ctx, chip, 600, cs) + 36;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.12)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  box(ctx, { x: right - cw, y: 126, w: cw, h: 36 }, '#fff', 18);
  ctx.restore();
  drawText(ctx, chip, right - cw / 2, 144, { size: cs, weight: 600, color: dark, align: 'center' });
  if (brand.tagline.trim()) drawText(ctx, brand.tagline.trim(), right, 190, { size: 22, weight: 800, color: brand.accent, align: 'right', maxW: 330, min: 10 });

  let logoRight = M;
  if (assets.logo) {
    const d = drawContain(ctx, assets.logo, M + 6, 34, 340, 58);
    logoRight = d.x + d.w;
  } else logoRight = M + 6 + drawText(ctx, brand.name, M + 6, 62, { size: 44, weight: 800, color: shade(brand.primary, 0.2), maxW: 340, min: 16 }).width;
  drawExtras(ctx, assets.extras, logoRight + 24, right - badgeW - 24, 36, 54);

  const product = page.badge || brand.badge;
  const rb = (t: string) => t.replace(/\[สินค้า\]/g, product).replace(/\s{2,}/g, ' ').trim();
  ribbons(ctx, brand, rb(brand.ribbon1), rb(brand.ribbon2), M + 6, 100, 42, 700, 24);
  f.noteLines.forEach((l, i) => {
    richLine(ctx, l.replace(/(\d+%)/g, '**$1**'), M + 6, 170 + i * 26, 17, dark, brand.accent, 'left', 640);
  });
  void opts;
}

/* ---------- แถบของแถม + AIS ---------- */
function bars(ctx: CanvasRenderingContext2D, env: Env, f: F3) {
  const { brand, opts, assets } = env;
  const hasGift = !!opts.giftText.trim();
  const y = f.barsY;
  const h = f.barsH;
  const full = DW - M * 2;
  const gw = hasGift && opts.ais ? 572 : full;
  const card = (x: number, w: number) => {
    ctx.save();
    ctx.shadowColor = 'rgba(15,23,42,0.14)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fff';
    rr(ctx, x, y, w, h, 20);
    ctx.fill();
    ctx.restore();
  };
  if (hasGift) {
    card(M, gw);
    // ป้าย "ฟรี!" แดงเอียง
    ctx.save();
    ctx.translate(M + 42, y + h / 2);
    ctx.rotate(-0.12);
    box(ctx, { x: -32, y: -26, w: 64, h: 52 }, brand.accent, 12);
    drawText(ctx, 'ฟรี!', 0, 0, { size: 30, weight: 800, color: '#fff', align: 'center' });
    ctx.restore();
    const imgW = assets.gift ? 150 : 0;
    const tx = M + 90;
    const mw = M + gw - 20 - imgW - tx;
    drawText(ctx, opts.giftText.trim(), tx, y + 24, { size: 30, weight: 800, color: shade(brand.primary, 0.5), maxW: mw, min: 12 });
    const subs = opts.giftSub.split('\n').filter((l) => l.trim());
    subs.slice(0, 2).forEach((l, i) =>
      drawText(ctx, l, tx, y + 48 + i * 19, { size: i ? 15 : 16, weight: i ? 600 : 400, color: i ? brand.accent : '#475569', maxW: mw, min: 9 }),
    );
    if (assets.gift) drawContain(ctx, assets.gift, M + gw - 14 - imgW, y + 6, imgW, h - 12, 'right');
  }
  if (opts.ais) {
    const ax = hasGift ? M + gw + 14 : M;
    const aw = hasGift ? full - gw - 14 : full;
    card(ax, aw);
    drawText(ctx, 'สมัครแพ็กเกจ', ax + 24, y + 26, { size: 18, weight: 700, color: shade(brand.primary, 0.5) });
    drawText(ctx, 'AIS', ax + 24, y + 56, { size: 36, weight: 800, color: '#84c225' });
    const gx = ax + 150;
    const r = { x: gx, y: y + 4, w: ax + aw - 6 - gx, h: h - 8 };
    box(ctx, r, vgrad(ctx, r, '#22a455', '#0f7a38'), 18);
    drawText(ctx, 'รับส่วนลดเงินดาวน์', gx + 22, y + 28, { size: 19, weight: 700, color: '#fff', maxW: r.w - 40, min: 9 });
    const num = `${fmt(opts.aisAmount)}.-`;
    const s = drawText(ctx, num, gx + 22, y + 58, { size: 38, weight: 800, color: '#fde047', maxW: r.w * 0.62, min: 12 });
    drawText(ctx, 'สูงสุด', gx + 22 + s.width + 8, y + 62, { size: 17, weight: 700, color: '#fff' });
  }
}

/* ---------- จุดเด่น 4 ช่อง ---------- */
function featCard(ctx: CanvasRenderingContext2D, brand: Brand, r: R, i: number, fillIcon = true) {
  box(ctx, r, '#fff', 16);
  const ir = Math.min(r.h * 0.32, 24);
  ctx.save();
  ctx.fillStyle = vgrad(ctx, { x: 0, y: r.y, w: 1, h: r.h }, tint(brand.primary, 0.35), brand.primary);
  ctx.restore();
  icon(ctx, FEAT_ICONS[i % 4], r.x + 16 + ir, r.y + r.h / 2, ir, mix(brand.primary, '#fff', 0.15));
  const ft = brand.features[i] ?? { t: '', s: '' };
  const tx = r.x + 16 + ir * 2 + 12;
  const mw = r.x + r.w - 10 - tx;
  drawText(ctx, ft.t, tx, r.y + r.h * 0.34, { size: 15, weight: 500, color: '#64748b', maxW: mw, min: 8 });
  drawText(ctx, ft.s, tx, r.y + r.h * 0.68, { size: 22, weight: 800, color: shade(brand.primary, 0.1), maxW: mw, min: 9 });
  void fillIcon;
}

function featStrip(ctx: CanvasRenderingContext2D, env: Env, b: { y: number; h: number }) {
  const w = (DW - M * 2 - 14 * 3) / 4;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.shadowColor = 'rgba(15,23,42,0.1)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    featCard(ctx, env.brand, { x: M + i * (w + 14), y: b.y, w, h: b.h }, i);
    ctx.restore();
  }
}

function featPanel(ctx: CanvasRenderingContext2D, env: Env, r: R) {
  const { brand } = env;
  box(ctx, r, vgrad(ctx, r, mix(brand.primary, '#fff', 0.25), brand.primary), 22);
  const pad = 14;
  const w = (r.w - pad * 2 - 12) / 2;
  const h = (r.h - pad * 2 - 12) / 2;
  for (let i = 0; i < 4; i++) featCard(ctx, brand, { x: r.x + pad + (i % 2) * (w + 12), y: r.y + pad + Math.floor(i / 2) * (h + 12), w, h }, i);
}

/* ---------- ตาราง ---------- */
function table(ctx: CanvasRenderingContext2D, env: Env, f: F3, page: PageB) {
  const { brand, opts } = env;
  const x0 = M;
  const w = DW - M * 2;
  const innerTop = f.tableTop + PAD;
  const rowsTop = innerTop + TAB + 8;
  const availBody = f.tableBottom - rowsTop - PAD;
  const sides = page.single ? [page.left] : [page.left, page.right];
  const sideW = page.single ? w - PAD * 2 : (w - PAD * 3) / 2;
  // ความสูงแถวร่วมกันทั้งหน้า
  let rowH = ROW_MAX;
  for (const s of sides) {
    if (!s.length) continue;
    const n = s.reduce((a, g) => a + g.length, 0);
    rowH = Math.min(rowH, (availBody - (s.length - 1) * GG) / n);
  }
  rowH = clamp(rowH, ROW_MIN, ROW_MAX);
  const sideH = (s: RowB[][]) => s.reduce((a, g) => a + g.length * rowH, 0) + Math.max(0, s.length - 1) * GG;
  const bodyH = Math.max(...sides.map(sideH), 40);
  const cardH = PAD * 2 + TAB + 8 + Math.max(bodyH, availBody > 0 && !page.single && !page.right.length ? bodyH : bodyH);
  // กรอบการ์ดใหญ่
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.16)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  rr(ctx, x0, f.tableTop, w, cardH, 26);
  ctx.fill();
  ctx.restore();
  markFooter(f.tableTop + cardH, f.footerTop);

  sides.forEach((groups, si) => {
    if (!groups.length) return;
    const sx = x0 + PAD + si * (sideW + PAD);
    drawSide(ctx, env, groups, sx, innerTop, sideW, rowH, page.single);
    if (!page.single && si === 1) {
      const used = sideH(groups);
      const left = bodyH - used - GG;
      if (left >= 150 && page.pageNo === page.pageTotal) featPanel(ctx, env, { x: sx, y: rowsTop + used + GG, w: sideW, h: left });
    }
  });
  if (!page.single && !page.right.length && page.pageNo === page.pageTotal) {
    const sx = x0 + PAD * 2 + sideW;
    featPanel(ctx, env, { x: sx, y: innerTop, w: sideW, h: Math.min(bodyH + TAB + 8, 300) });
  }
  void opts;
  void brand;
}

function drawSide(ctx: CanvasRenderingContext2D, env: Env, groups: RowB[][], sx: number, innerTop: number, sw: number, rowH: number, single: boolean) {
  const { brand, opts } = env;
  const months = [12, 18, 24].filter((m) => opts.months.includes(m));
  const ais = opts.ais;
  const tabs: { label: string; wt: number; kind: string }[] = single
    ? [
        { label: 'รุ่น / ราคา', wt: 353, kind: 'model' },
        { label: 'ดาวน์', wt: 150, kind: 'pct' },
        { label: 'เงินดาวน์', wt: 235, kind: 'down' },
        ...(ais ? [{ label: 'ดาวน์สุทธิ AIS', wt: 215, kind: 'net' }] : []),
        ...months.map((m, i) => ({ label: `${m} เดือน${i === months.length - 1 ? '*' : ''}`, wt: 225, kind: `m${m}` })),
      ]
    : [
        { label: 'รุ่น / ราคา', wt: 150, kind: 'model' },
        { label: 'ดาวน์', wt: 68, kind: 'pct' },
        { label: 'เงินดาวน์', wt: 96, kind: 'down' },
        ...(ais ? [{ label: 'ดาวน์สุทธิ AIS', wt: 104, kind: 'net' }] : []),
        ...months.map((m, i) => ({ label: `${m} ด.${i === months.length - 1 ? '*' : ''}`, wt: 90, kind: `m${m}` })),
      ];
  const tot = tabs.reduce((a, t) => a + t.wt, 0);
  const slots: { x: number; w: number }[] = [];
  let cx = sx;
  for (const t of tabs) {
    slots.push({ x: cx, w: (sw * t.wt) / tot });
    cx += (sw * t.wt) / tot;
  }
  // หัวตาราง
  const hb = { x: sx, y: innerTop, w: sw, h: TAB };
  ctx.fillStyle = hgrad(ctx, sx, sx + sw, mix(brand.primary, '#fff', 0.1), shade(brand.primary, 0.1));
  rr(ctx, hb.x, hb.y, hb.w, hb.h, 16);
  ctx.fill();
  const rep = report();
  if (rep) rep.cols = [...rep.cols, ...tabs.map((t) => t.label)];
  tabs.forEach((t, i) => {
    const cxm = slots[i].x + slots[i].w / 2;
    if (t.kind === 'net') {
      const r = { x: slots[i].x + 4, y: innerTop + 5, w: slots[i].w - 8, h: TAB - 10 };
      box(ctx, r, vgrad(ctx, r, '#22a455', '#0f7a38'), 10);
      const lines = wrapFit(ctx, 'ดาวน์สุทธิ AIS', 700, r.w - 8, r.h - 2, single ? 18 : 13, 8, 1.05);
      drawLines(ctx, lines.lines, cxm, r.y + r.h / 2, lines.size, lines.lh, 700, '#fff', 'center');
    } else drawText(ctx, t.label, cxm, innerTop + TAB / 2, { size: single ? 22 : 17, weight: 700, color: '#fff', align: 'center', maxW: slots[i].w - 8, min: 8 });
  });

  const all = groups.flat();
  const netOf = (r: RowB) => {
    const d = downOf(r.price, r.downPct);
    return d != null && d - opts.aisAmount >= 0 ? d - opts.aisAmount : null;
  };
  const key = (r: RowB, m: number) => (m === 12 ? r.m12 : m === 18 ? r.m18 : r.m24);
  const cwid = (i: number) => slots[i].w - 8;
  const idx = (k: string) => tabs.findIndex((t) => t.kind === k);
  const dark = shade(brand.primary, 0.45);
  const mult = single ? 1.25 : 1;
  const sPct = colSize(ctx, all.map((r) => pctText(r.downPct)), 700, rowH, 0.46 * mult, 30, cwid(1));
  const sDown = colSize(ctx, all.map((r) => fmt(downOf(r.price, r.downPct))), 500, rowH, 0.46 * mult, 32, cwid(2));
  const sNet = ais ? colSize(ctx, all.map((r) => fmt(netOf(r))), 800, rowH, 0.46 * mult, 32, cwid(idx('net'))) : 0;
  const sM = months.map((m) => colSize(ctx, all.map((r) => fmt(key(r, m))), 500, rowH, 0.46 * mult, 32, cwid(idx(`m${m}`))));
  const nameS = Math.min(single ? 28 : 20, ...groups.map((g) => wrapFit(ctx, g[0].model, 700, slots[0].w - 24, g.length * rowH * 0.5, single ? 28 : 20, 11, 1.1).size), 28);

  let y = innerTop + TAB + 8;
  for (const g of groups) {
    const gh = g.length * rowH;
    // การ์ดรุ่นสีอ่อน
    const gr = { x: sx, y, w: sw, h: gh };
    box(ctx, gr, vgrad(ctx, gr, tint(brand.primary, 0.93), tint(brand.primary, 0.97)), 14);
    const first = g[0];
    modelCell(ctx, brand, { x: slots[0].x + 2, y, w: slots[0].w - 4, h: gh }, first, nameS, single);
    rec(first.id, 'price', first.price, `${fmt(first.price)}.-`);
    g.forEach((r, i) => {
      const ry = y + i * rowH;
      if (rep) rep.rects[r.id] = { x: sx, y: ry, w: sw, h: rowH };
      const down = downOf(r.price, r.downPct);
      const zero = !r.downPct;
      const cell = (k: number): R => ({ x: slots[k].x + 2.5, y: ry + 2, w: slots[k].w - 5, h: rowH - 4 });
      const white = (rc: R) => box(ctx, rc, '#fff', 9);
      let rc = cell(1);
      white(rc);
      drawText(ctx, pctText(r.downPct), rc.x + rc.w / 2, rc.y + rc.h / 2, { size: sPct, weight: 700, color: brand.primary, align: 'center' });
      rec(r.id, 'downPct', r.downPct, pctText(r.downPct));
      rc = cell(2);
      white(rc);
      const dtxt = zero || down == null ? '-' : fmt(down);
      drawText(ctx, dtxt, rc.x + rc.w / 2, rc.y + rc.h / 2, { size: sDown, weight: 500, color: INK, align: 'center' });
      rec(r.id, 'down', zero ? null : down, dtxt);
      if (ais) {
        rc = cell(idx('net'));
        const net = netOf(r);
        box(ctx, rc, net != null ? '#dcfce7' : '#ecfdf3', 9);
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 1;
        rr(ctx, rc.x, rc.y, rc.w, rc.h, 9);
        ctx.stroke();
        drawText(ctx, net != null ? fmt(net) : '-', rc.x + rc.w / 2, rc.y + rc.h / 2, { size: sNet, weight: 800, color: '#15803d', align: 'center' });
        rec(r.id, 'net', net, net != null ? fmt(net) : '-');
      }
      months.forEach((m, k) => {
        rc = cell(idx(`m${m}`));
        const last = k === months.length - 1;
        if (last) box(ctx, rc, vgrad(ctx, rc, tint(brand.primary, 0.86), tint(brand.primary, 0.94)), 9);
        else white(rc);
        drawText(ctx, fmt(key(r, m)), rc.x + rc.w / 2, rc.y + rc.h / 2, { size: sM[k], weight: last ? 800 : 500, color: last ? dark : INK, align: 'center' });
        rec(r.id, `m${m}`, key(r, m), fmt(key(r, m)));
      });
    });
    y += gh + GG;
  }
  void numSuffix;
  void alpha;
}

const INK = '#1e293b';

function modelCell(ctx: CanvasRenderingContext2D, brand: Brand, r: R, first: RowB, size: number, single: boolean) {
  const px = r.x + 12;
  const iw = r.w - 20;
  const chipText = first.storage.trim();
  const chipH = clamp(size * 1.15, 18, 32);
  const priceS = clamp(size * 1.1, 14, 32);
  const f = wrapFit(ctx, first.model, 700, iw, Math.max(24, r.h * 0.4), size, 10, 1.08);
  const block = f.lines.length * f.lh + (chipText ? chipH + 6 : 0) + priceS + 8;
  let y = r.y + (r.h - block) / 2;
  drawLines(ctx, f.lines, px, y + (f.lines.length * f.lh) / 2, f.size, f.lh, 700, INK);
  y += f.lines.length * f.lh + 6;
  if (chipText) {
    const cs = chipH * 0.55;
    const cw = Math.min(iw, measure(ctx, chipText, 600, cs) + 24);
    ctx.fillStyle = '#fff';
    rr(ctx, px, y, cw, chipH, chipH / 2);
    ctx.fill();
    ctx.strokeStyle = brand.primary;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, chipText, px + cw / 2, y + chipH / 2, { size: cs, weight: 600, color: brand.primary, align: 'center', maxW: cw - 8, min: 8 });
    y += chipH + 8;
  }
  const t = `${fmt(first.price)}.-`;
  let ps = priceS;
  while (measure(ctx, t, 800, ps) > iw && ps > 9) ps -= 0.5;
  drawText(ctx, t, px, y + priceS / 2, { size: ps, weight: 800, color: brand.accent });
  void single;
}

/* ---------- แถบล่าง ---------- */
function footer(ctx: CanvasRenderingContext2D, env: Env, f: F3, page: PageB) {
  const { brand } = env;
  ctx.fillStyle = hgrad(ctx, 0, DW, shade(brand.primary, 0.5), brand.primary);
  ctx.fillRect(0, f.footerTop, DW, f.H - f.footerTop);
  const rows = [...f.footerLines, ...(f.shopLine ? [f.shopLine] : [])];
  const top = f.footerTop + (f.H - f.footerTop - rows.length * f.footerLH) / 2 + f.footerLH / 2;
  rows.forEach((l, i) => {
    const shop = f.shopLine && i === rows.length - 1;
    if (shop) drawText(ctx, l, 36, top + i * f.footerLH, { size: f.footerSize + 1, weight: 700, color: '#fff', maxW: DW - 160, min: 9 });
    else richLine(ctx, l, 36, top + i * f.footerLH, f.footerSize, 'rgba(255,255,255,0.9)', '#fde047', 'left', DW - 160);
  });
  if (page.pageTotal > 1) {
    const w = 84;
    const h = 36;
    const x = DW - 36 - w;
    const y = f.H - 14 - h;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, h / 2);
    ctx.stroke();
    drawText(ctx, `${page.pageNo}/${page.pageTotal}`, x + w / 2, y + h / 2, { size: 21, weight: 700, color: '#fff', align: 'center' });
  }
  void wrapText;
}
