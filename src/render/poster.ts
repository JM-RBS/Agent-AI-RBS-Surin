import type { Brand, Poster, Product, SizeKey, Variant } from '../types';
import { FEATURES, STYLES, type StyleDef } from '../poster';
import { alpha, fmt, mix, shade, tint } from '../util';
import { DW, MARGIN, designH, type Assets } from './layout';
import { box, clamp, drawContain, drawExtras, hgrad, markFooter, vgrad, type R } from './kit';
import { rec, report } from './report';
import { drawLines, drawText, measure, rr, wrapFit } from './text';

export interface PosterEnv {
  poster: Poster;
  brand: Brand;
  size: SizeKey;
  assets: Assets;
  bg: HTMLImageElement | null;
  products: (HTMLImageElement | null)[];
  shopLine: string;
}

export function resolveStyle(p: Poster, brand: Brand): StyleDef {
  if (p.style !== 'brand') return STYLES[p.style];
  return { ...STYLES.brand, from: tint(brand.primary, 0.45), to: tint(brand.primary, 0.94), ink: shade(brand.primary, 0.5), accent: brand.accent, accent2: '#f59e0b' };
}

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function backdrop(ctx: CanvasRenderingContext2D, env: PosterEnv, st: StyleDef, H: number) {
  const { bg, poster } = env;
  if (bg) {
    const r = Math.max(DW / bg.width, H / bg.height);
    const w = bg.width * r;
    const h = bg.height * r;
    ctx.drawImage(bg, (DW - w) / 2, (H - h) / 2, w, h);
    return;
  }
  // พื้นหลังจำลอง (ยังไม่ได้ใช้ AI)
  const g = ctx.createLinearGradient(0, 0, DW * 0.6, H);
  g.addColorStop(0, st.from);
  g.addColorStop(1, st.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, DW, H);
  const rand = rng(poster.seed * 7919);
  for (let i = 0; i < 26; i++) {
    const x = rand() * DW;
    const y = rand() * H;
    const r = 20 + rand() * 90;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(255,255,255,${0.18 + rand() * 0.3})`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const x = rand() * DW;
    const y = rand() * H;
    const s = 6 + rand() * 16;
    ctx.fillStyle = `rgba(255,255,255,${0.5 + rand() * 0.4})`;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const rad = k % 2 ? s * 0.22 : s;
      const a = (k * Math.PI) / 4;
      ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function panel(ctx: CanvasRenderingContext2D, r: R, fill = 'rgba(255,255,255,0.9)', rad = 26) {
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.25)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = fill;
  rr(ctx, r.x, r.y, r.w, r.h, rad);
  ctx.fill();
  ctx.restore();
}

function outlined(ctx: CanvasRenderingContext2D, t: string, x: number, cy: number, size: number, weight: number, fill: string, maxW: number, align: CanvasTextAlign = 'left') {
  let s = size;
  while (measure(ctx, t, weight, s) > maxW && s > 18) s -= 1;
  ctx.font = `${weight} ${s}px Prompt, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = s * 0.16;
  ctx.strokeText(t, x, cy + s * 0.35);
  ctx.fillStyle = fill;
  ctx.fillText(t, x, cy + s * 0.35);
  drawText(ctx, '', 0, 0, { size: 1, weight: 400, color: 'transparent' }); // รีเซ็ตสถานะ
  return s;
}

/* ---------- ไอคอนจุดเด่น ---------- */
export function icon(ctx: CanvasRenderingContext2D, key: string, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineWidth = r * 0.14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (key === 'downFrom') drawText(ctx, '%', cx, cy, { size: r * 1.1, weight: 800, color: '#fff', align: 'center' });
  else if (key === 'months24') drawText(ctx, '24', cx, cy, { size: r * 0.95, weight: 800, color: '#fff', align: 'center' });
  else if (key === 'idCard') {
    rr(ctx, cx - r * 0.55, cy - r * 0.38, r * 1.1, r * 0.76, r * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - r * 0.25, cy - r * 0.04, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.02, cy - r * 0.12);
    ctx.lineTo(cx + r * 0.38, cy - r * 0.12);
    ctx.moveTo(cx + r * 0.02, cy + r * 0.12);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.12);
    ctx.stroke();
  } else if (key === 'fast') {
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.1, cy - r * 0.6);
    ctx.lineTo(cx - r * 0.35, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.02, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.6);
    ctx.lineTo(cx + r * 0.36, cy - r * 0.1);
    ctx.lineTo(cx + r * 0.03, cy - r * 0.1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.22, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.5, r * 0.36, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.6, cy - r * 0.6);
    ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
    ctx.stroke();
  }
}

/* ---------- ส่วนประกอบ ---------- */

interface Ctx2 {
  ctx: CanvasRenderingContext2D;
  env: PosterEnv;
  st: StyleDef;
  H: number;
  k: number;
}

const pill = (ctx: CanvasRenderingContext2D, t: string, x: number, cy: number, h: number, fill: string, color: string, maxW: number) => {
  let s = h * 0.55;
  while (measure(ctx, t, 700, s) + h * 0.8 > maxW && s > 9) s -= 0.5;
  const w = measure(ctx, t, 700, s) + h * 0.8;
  box(ctx, { x, y: cy - h / 2, w, h }, fill, h / 2);
  drawText(ctx, t, x + w / 2, cy, { size: s, weight: 700, color, align: 'center' });
  return w;
};

function topBar(c: Ctx2) {
  const { ctx, env } = c;
  const { assets } = env;
  const h = 64;
  const y = 26;
  let x = MARGIN;
  if (assets.logo) {
    const lw = 300;
    const d = assets.logo.width / assets.logo.height;
    const w = Math.min(lw, (h - 20) * d) + 40;
    panel(ctx, { x, y, w, h }, 'rgba(255,255,255,0.94)', h / 2);
    const dd = drawContain(ctx, assets.logo, x + 20, y + 10, w - 40, h - 20, 'center');
    void dd;
    x += w + 16;
  } else {
    const t = env.brand.name;
    const w = measure(ctx, t, 800, 30) + 44;
    panel(ctx, { x, y, w, h }, 'rgba(255,255,255,0.94)', h / 2);
    drawText(ctx, t, x + w / 2, y + h / 2, { size: 30, weight: 800, color: env.brand.primary, align: 'center' });
    x += w + 16;
  }
  const rep = report();
  if (rep) rep.logoUsed = assets.logoKey;
  if (assets.extras.length) {
    const ex = assets.extras;
    const hh = h - 18;
    const total = ex.reduce((a, i) => a + (i.width / i.height) * hh, 0) + 18 * (ex.length - 1) + 40;
    const maxW = DW - MARGIN - x;
    const w = Math.min(total, maxW);
    panel(ctx, { x: DW - MARGIN - w, y, w, h }, 'rgba(255,255,255,0.94)', h / 2);
    drawExtras(ctx, ex, DW - MARGIN - w + 20, DW - MARGIN - 20, y + 9, hh);
  }
}

function headline(c: Ctx2, y: number, size: number, align: 'left' | 'center' = 'center') {
  const { ctx, env, st, k } = c;
  const p = env.poster;
  const x = align === 'center' ? DW / 2 : MARGIN;
  const maxW = DW - MARGIN * 2;
  let cy = y;
  if (p.headline.trim()) {
    const s = outlined(ctx, p.headline.trim(), x, cy + size * 0.5, size, 800, st.ink, maxW, align);
    cy += s * 1.05;
  }
  if (p.subhead.trim()) {
    const s = outlined(ctx, p.subhead.trim(), x, cy + 22 * k, 38 * k, 600, st.ink, maxW, align);
    cy += s * 1.25;
  }
  if (p.period.trim()) {
    const t = p.period.trim();
    const h = 44 * k;
    ctx.font = `700 ${h * 0.55}px Prompt, sans-serif`;
    const w = Math.min(maxW, measure(ctx, t, 700, h * 0.55) + h * 1.1);
    const px = align === 'center' ? DW / 2 - w / 2 : MARGIN;
    box(ctx, { x: px, y: cy + 8 * k, w, h }, st.accent2, h / 2);
    drawText(ctx, t, px + w / 2, cy + 8 * k + h / 2, { size: h * 0.55, weight: 700, color: shade(st.accent2, 0.7), align: 'center', maxW: w - h * 0.5, min: 12 });
    cy += h + 14 * k;
  }
  return cy;
}

function drawProduct(c: Ctx2, idx: number, frame: R) {
  const { ctx, env, st } = c;
  const p = env.poster.products[idx];
  const img = env.products[idx];
  const rep = report();
  if (rep) rep.rects[`img:${idx}`] = frame;
  if (!p) return;
  if (!img) {
    if (env.poster.productSource === 'upload') {
      ctx.save();
      ctx.setLineDash([12, 9]);
      ctx.strokeStyle = alpha(st.ink, 0.45);
      ctx.lineWidth = 3;
      rr(ctx, frame.x + frame.w * 0.2, frame.y, frame.w * 0.6, frame.h, 40);
      ctx.stroke();
      ctx.restore();
      drawText(ctx, 'ยังไม่มีรูปเครื่อง', frame.x + frame.w / 2, frame.y + frame.h / 2, { size: 28, weight: 600, color: alpha(st.ink, 0.6), align: 'center' });
      if (rep) rep.missingImage = true;
    }
    return;
  }
  const sc = p.imgScale || 1;
  const bw = frame.w * sc;
  const bh = frame.h * sc;
  const r0 = Math.min(bw / img.width, bh / img.height);
  const w = img.width * r0;
  const h = img.height * r0;
  const x = frame.x + (frame.w - w) / 2 + p.imgX * frame.w;
  const y = frame.y + (frame.h - h) / 2 + p.imgY * frame.h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 18;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

/** กล่องรุ่นย่อย: ป้ายความจุ + ค่าหลัก + ป้ายเล็ก */
function variantBox(c: Ctx2, r: R, v: Variant, compact = false) {
  const { ctx, st, k } = c;
  panel(ctx, r, 'rgba(255,255,255,0.93)', compact ? 18 : 24);
  const rep = report();
  if (rep) rep.rects[v.id] = r;
  const pad = r.h * 0.12;
  const main =
    v.receive != null ? { label: 'รับเครื่องเพียง', num: v.receive, suffix: '.-', f: 'receive' }
    : v.monthly != null ? { label: 'ผ่อนเพียง', num: v.monthly, suffix: '/ด.', f: 'monthly' }
    : v.price != null ? { label: 'ราคา', num: v.price, suffix: '.-', f: 'price' }
    : null;
  const pills: { t: string; f: string; n: number }[] = [];
  if (v.helpDown != null) pills.push({ t: `ช่วยดาวน์ ${fmt(v.helpDown)} บ.`, f: 'helpDown', n: v.helpDown });
  if (v.monthly != null && main?.f !== 'monthly') pills.push({ t: `ผ่อน ${fmt(v.monthly)}/ด.`, f: 'monthly', n: v.monthly });
  if (v.downPct != null) pills.push({ t: `ดาวน์ ${v.downPct}%`, f: 'downPct', n: v.downPct });
  if (v.price != null && main?.f !== 'price') pills.push({ t: `ราคา ${fmt(v.price)}.-`, f: 'price', n: v.price });

  if (compact) {
    // แถวเดียว: [ป้ายความจุ] [ค่าหลัก] [ป้ายเล็ก…]
    const cy = r.y + r.h / 2;
    let x = r.x + pad;
    if (v.storage.trim()) x += pill(ctx, v.storage.trim(), x, cy, r.h * 0.5, st.accent, '#fff', r.w * 0.28) + 8;
    if (main) {
      const t = `${fmt(main.num)}${main.suffix}`;
      const s = Math.min(r.h * 0.55, 40 * k);
      const w = Math.min(measure(ctx, t, 800, s), r.w * 0.4);
      drawText(ctx, t, x, cy, { size: s, weight: 800, color: st.accent, maxW: w, min: 10 });
      rec(v.id, main.f, main.num, t);
      x += w + 10;
    }
    for (const p of pills) {
      if (x > r.x + r.w - 60) break;
      x += pill(ctx, p.t, x, cy, r.h * 0.36, tint(st.accent, 0.85), shade(st.accent, 0.3), r.x + r.w - pad - x) + 6;
      rec(v.id, p.f, p.n, p.t);
    }
    return;
  }
  // กล่องใหญ่
  if (v.storage.trim()) {
    const cw = pill(ctx, v.storage.trim(), r.x + pad, r.y + pad + r.h * 0.1, r.h * 0.2, st.accent, '#fff', r.w - pad * 2);
    void cw;
  }
  if (main) {
    drawText(ctx, main.label, r.x + r.w / 2, r.y + r.h * 0.4, { size: r.h * 0.13, weight: 600, color: st.ink, align: 'center', maxW: r.w - pad * 2, min: 10 });
    const t = `${fmt(main.num)}${main.suffix}`;
    drawText(ctx, t, r.x + r.w / 2, r.y + r.h * 0.6, { size: r.h * 0.28, weight: 800, color: st.accent, align: 'center', maxW: r.w - pad * 2, min: 12 });
    rec(v.id, main.f, main.num, t);
  }
  const shown = pills.slice(0, 2);
  const pw = (r.w - pad * 2 - (shown.length - 1) * 8) / Math.max(1, shown.length);
  shown.forEach((p, i) => {
    const h = r.h * 0.15;
    const cy = r.y + r.h * 0.86;
    const px = r.x + pad + i * (pw + 8);
    box(ctx, { x: px, y: cy - h / 2, w: pw, h }, tint(st.accent, 0.85), h / 2);
    drawText(ctx, p.t, px + pw / 2, cy, { size: h * 0.6, weight: 700, color: shade(st.accent, 0.3), align: 'center', maxW: pw - 10, min: 8 });
    rec(v.id, p.f, p.n, p.t);
  });
}

function variantGrid(c: Ctx2, y: number, h: number, vs: Variant[]) {
  const n = Math.min(vs.length, 6);
  if (!n) return;
  const cols = n <= 3 ? n : n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const gap = 14;
  const w = (DW - MARGIN * 2 - gap * (cols - 1)) / cols;
  const hh = (h - gap * (rows - 1)) / rows;
  vs.slice(0, n).forEach((v, i) => {
    variantBox(c, { x: MARGIN + (i % cols) * (w + gap), y: y + Math.floor(i / cols) * (hh + gap), w, h: hh }, v);
  });
}

function featureStrip(c: Ctx2, y: number, h: number) {
  const { ctx, env, st } = c;
  const p = env.poster;
  const feats = FEATURES.filter((f) => p.features.includes(f.key));
  if (!feats.length) return;
  const r = { x: MARGIN, y, w: DW - MARGIN * 2, h };
  panel(ctx, r, 'rgba(255,255,255,0.92)', h / 2.4);
  const w = r.w / feats.length;
  feats.forEach((f, i) => {
    const cx = r.x + w * i + w / 2;
    const ir = h * 0.3;
    const lx = r.x + w * i + 14;
    icon(ctx, f.key, lx + ir, y + h / 2, ir, st.accent);
    const tx = lx + ir * 2 + 10;
    const lines = wrapFit(ctx, f.label(p), 700, r.x + w * (i + 1) - tx - 10, h * 0.8, h * 0.27, 10, 1.1);
    drawLines(ctx, lines.lines, tx, y + h / 2, lines.size, lines.lh, 700, st.ink);
    void cx;
    if (i) {
      ctx.strokeStyle = alpha(st.ink, 0.15);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x + w * i, y + h * 0.2);
      ctx.lineTo(r.x + w * i, y + h * 0.8);
      ctx.stroke();
    }
  });
}

function specials(c: Ctx2, y: number, h: number) {
  const { ctx, env, st } = c;
  const p = env.poster;
  const items: ('ais' | 'gift' | 'service')[] = [];
  if (p.ais.on) items.push('ais');
  if (p.gift.on) items.push('gift');
  if (p.service.on && p.service.items.length) items.push('service');
  if (!items.length) return;
  const gap = 14;
  const w = (DW - MARGIN * 2 - gap * (items.length - 1)) / items.length;
  items.forEach((it, i) => {
    const r = { x: MARGIN + i * (w + gap), y, w, h };
    if (it === 'ais') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = vgrad(ctx, r, '#22c55e', '#15803d');
      rr(ctx, r.x, r.y, r.w, r.h, 24);
      ctx.fill();
      ctx.restore();
      drawText(ctx, p.ais.text || 'ลูกค้า AIS ลดเงินดาวน์', r.x + r.w / 2, r.y + h * 0.3, { size: h * 0.22, weight: 700, color: '#fff', align: 'center', maxW: r.w - 24, min: 10 });
      if (p.ais.amount != null) {
        const t = `${fmt(p.ais.amount)}.-`;
        drawText(ctx, t, r.x + r.w / 2, r.y + h * 0.68, { size: h * 0.42, weight: 800, color: '#fff', align: 'center', maxW: r.w - 24, min: 12 });
        rec('ais', 'ais', p.ais.amount, t);
      }
    } else if (it === 'gift') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = hgrad(ctx, r.x, r.x + r.w, st.accent, shade(st.accent, 0.25));
      rr(ctx, r.x, r.y, r.w, r.h, 24);
      ctx.fill();
      ctx.restore();
      let tx = r.x + 18;
      if (env.assets.gift) {
        const d = drawContain(ctx, env.assets.gift, tx, r.y + 10, r.h - 20, r.h - 20);
        tx += d.w + 12;
      }
      const mw = r.x + r.w - 16 - tx;
      drawText(ctx, 'แถมฟรี!', tx, r.y + h * 0.26, { size: h * 0.22, weight: 700, color: '#fff3b0', maxW: mw, min: 10 });
      drawText(ctx, p.gift.name || '-', tx, r.y + h * 0.54, { size: h * 0.28, weight: 800, color: '#fff', maxW: mw, min: 10 });
      if (p.gift.value != null) {
        const t = `มูลค่า ${fmt(p.gift.value)}.-`;
        drawText(ctx, t, tx, r.y + h * 0.82, { size: h * 0.2, weight: 600, color: '#fff', maxW: mw, min: 9 });
        rec('gift', 'value', p.gift.value, t);
      }
    } else {
      panel(ctx, r, 'rgba(255,255,255,0.93)', 24);
      drawText(ctx, 'ประกัน / บริการเสริม', r.x + 18, r.y + h * 0.2, { size: h * 0.17, weight: 800, color: st.accent, maxW: r.w - 30, min: 9 });
      const items4 = p.service.items.slice(0, 4);
      const lh = (h * 0.7) / Math.max(items4.length, 1);
      items4.forEach((t, j) => {
        drawText(ctx, `• ${t}`, r.x + 18, r.y + h * 0.36 + j * lh + lh * 0.3, { size: Math.min(lh * 0.8, h * 0.17), weight: 600, color: st.ink, maxW: r.w - 34, min: 9 });
      });
    }
  });
}

function instTable(c: Ctx2, y: number, h: number) {
  const { ctx, env, st } = c;
  const t = env.poster.instTable;
  if (!t.on || !t.rows.length) return;
  const r = { x: MARGIN, y, w: DW - MARGIN * 2, h };
  panel(ctx, r, 'rgba(255,255,255,0.94)', 24);
  const cols = [
    { l: 'รุ่น', w: 34 },
    { l: 'ราคา', w: 18 },
    { l: '12 เดือน', w: 16 },
    { l: '18 เดือน', w: 16 },
    { l: '24 เดือน', w: 16 },
  ];
  const tot = cols.reduce((a, x) => a + x.w, 0);
  const pad = 10;
  const hh = Math.min(40, h * 0.22);
  const rowH = (h - pad * 2 - hh - 6) / t.rows.length;
  let x = r.x + pad;
  const slots = cols.map((cc) => {
    const w = ((r.w - pad * 2) * cc.w) / tot;
    const s = { x, w };
    x += w;
    return s;
  });
  ctx.fillStyle = hgrad(ctx, r.x, r.x + r.w, st.accent, shade(st.accent, 0.3));
  rr(ctx, r.x + pad, r.y + pad, r.w - pad * 2, hh, hh / 2.5);
  ctx.fill();
  cols.forEach((cc, i) => drawText(ctx, cc.l, slots[i].x + slots[i].w / 2, r.y + pad + hh / 2, { size: hh * 0.5, weight: 700, color: '#fff', align: 'center', maxW: slots[i].w - 8, min: 8 }));
  t.rows.forEach((row, i) => {
    const ry = r.y + pad + hh + 6 + i * rowH;
    if (i % 2 === 0) box(ctx, { x: r.x + pad, y: ry, w: r.w - pad * 2, h: rowH }, alpha(st.accent, 0.08), 10);
    const vals = [row.model, `${fmt(row.price)}.-`, fmt(row.m12), fmt(row.m18), fmt(row.m24)];
    vals.forEach((v, j) => {
      drawText(ctx, v, slots[j].x + (j === 0 ? 12 : slots[j].w / 2), ry + rowH / 2, {
        size: Math.min(rowH * 0.5, 30), weight: j === 0 ? 700 : 800, color: j === 1 ? st.accent : st.ink, align: j === 0 ? 'left' : 'center', maxW: slots[j].w - 16, min: 8,
      });
    });
    rec(row.id, 'price', row.price, vals[1]);
    rec(row.id, 'm12', row.m12, vals[2]);
    rec(row.id, 'm18', row.m18, vals[3]);
    rec(row.id, 'm24', row.m24, vals[4]);
  });
}

function shopBar(c: Ctx2, h: number) {
  const { ctx, env, H } = c;
  const top = H - h;
  ctx.fillStyle = shade(env.brand.primary, 0.6);
  ctx.fillRect(0, top, DW, h);
  ctx.fillStyle = c.st.accent;
  ctx.fillRect(0, top, DW, 5);
  const note = env.poster.note.trim();
  const shop = env.shopLine;
  const ny = shop ? top + h * 0.7 : top + h / 2;
  if (shop) drawText(ctx, shop, DW / 2, top + h * (note ? 0.34 : 0.5), { size: h * 0.3, weight: 700, color: '#fff', align: 'center', maxW: DW - MARGIN * 2, min: 12 });
  if (note) {
    const f = wrapFit(ctx, note, 400, DW - MARGIN * 2, h * (shop ? 0.4 : 0.8), h * 0.2, 10, 1.25);
    drawLines(ctx, f.lines, DW / 2, ny, f.size, f.lh, 400, 'rgba(255,255,255,0.88)', 'center');
  }
  const rep = report();
  if (rep) {
    rep.footerTop = top;
    rep.shopMissing = !shop;
  }
}

/* ---------- เลย์เอาต์ ---------- */

export function drawPoster(canvas: HTMLCanvasElement, env: PosterEnv, pxW: number) {
  const H = designH(env.size);
  canvas.width = Math.round(pxW);
  canvas.height = Math.round((H * pxW) / DW);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / DW, 0, 0, canvas.height / H, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  const st = resolveStyle(env.poster, env.brand);
  const k = H / 1350;
  const c: Ctx2 = { ctx, env, st, H, k };
  const p = env.poster;
  backdrop(ctx, env, st, H);
  topBar(c);

  // ชั้นล่าง (เรียงจากล่างขึ้นบน)
  const barH = 92 * k;
  const gap = 12 * k;
  let bottom = H - barH - gap;
  const place = (h: number) => {
    bottom -= h;
    const y = bottom;
    bottom -= gap;
    return y;
  };
  const hasSpecial = p.ais.on || p.gift.on || (p.service.on && p.service.items.length);
  const hasFeat = p.features.length > 0;
  const hasInst = p.instTable.on && p.instTable.rows.length > 0;
  const instH = hasInst ? clamp(70 + p.instTable.rows.length * 40, 120, 330) * k : 0;
  const instY = hasInst ? place(instH) : 0;
  const specH = 128 * k;
  const specY = hasSpecial ? place(specH) : 0;
  const featH = 92 * k;
  const featY = hasFeat ? place(featH) : 0;
  const layout = p.layout;
  const prods = p.products;

  if (layout === 'L2' || layout === 'L4') {
    const top = headline(c, 112 * k, 78 * k);
    const cols = 2;
    const n = layout === 'L4' ? Math.min(2, prods.length) : Math.min(4, prods.length);
    const rows = Math.ceil(n / cols);
    let banner = 0;
    if (layout === 'L4') banner = place(64 * k);
    const avail = bottom - (top + 10 * k);
    const cw = (DW - MARGIN * 2 - 16) / cols;
    const ch = (avail - 16 * (rows - 1)) / Math.max(rows, 1);
    prods.slice(0, n).forEach((pr, i) => {
      const r = { x: MARGIN + (i % cols) * (cw + 16), y: top + 10 * k + Math.floor(i / cols) * (ch + 16), w: cw, h: ch };
      productCard(c, i, pr, r, layout === 'L4');
    });
    if (layout === 'L4') {
      const r = { x: MARGIN, y: banner, w: DW - MARGIN * 2, h: 64 * k };
      ctx.fillStyle = hgrad(ctx, r.x, r.x + r.w, st.accent, st.accent2);
      rr(ctx, r.x, r.y, r.w, r.h, r.h / 2);
      ctx.fill();
      const t = p.gift.on && p.gift.name ? `พิเศษ! แถมฟรี ${p.gift.name}` : 'พิเศษ! เฉพาะช่วงโปรโมชันนี้';
      drawText(ctx, t, DW / 2, r.y + r.h / 2, { size: r.h * 0.5, weight: 800, color: '#fff', align: 'center', maxW: r.w - 40, min: 12 });
    }
  } else if (layout === 'L3') {
    const top = headline(c, 112 * k, 78 * k, 'left');
    const pr = prods[0];
    const tableTop = hasInst ? instY : bottom;
    const area = { x: MARGIN, y: top + 6 * k, w: 470, h: Math.max(160, (hasInst ? instY : bottom) - top - 20 * k) };
    drawProduct(c, 0, area);
    const mons = (pr?.variants ?? []).map((v) => v.monthly).filter((x): x is number => x != null);
    const lowest = mons.length ? Math.min(...mons) : null;
    const rx = MARGIN + 490;
    const rw = DW - MARGIN - rx;
    if (pr?.name) outlined(ctx, pr.name, rx + rw / 2, top + 40 * k, 46 * k, 800, c.st.ink, rw, 'center');
    if (lowest != null) {
      drawText(ctx, 'ผ่อนเริ่มต้นเพียง', rx + rw / 2, top + 130 * k, { size: 36 * k, weight: 700, color: c.st.ink, align: 'center', maxW: rw });
      const t = fmt(lowest);
      outlined(ctx, t, rx + rw / 2, top + 230 * k, 150 * k, 800, c.st.accent, rw, 'center');
      drawText(ctx, 'บาท/เดือน', rx + rw / 2, top + 320 * k, { size: 34 * k, weight: 700, color: c.st.ink, align: 'center', maxW: rw });
      rec(pr!.variants[0].id, 'monthlyHero', lowest, t);
    }
    let vy = top + 350 * k;
    (pr?.variants ?? []).slice(0, 3).forEach((v) => {
      const h = 56 * k;
      if (vy + h < tableTop - 10) {
        variantBox(c, { x: rx, y: vy, w: rw, h }, v, true);
        vy += h + 8 * k;
      }
    });
  } else {
    // L1 ฮีโร่รุ่นเดียว
    const pr = prods[0];
    const vh = (pr && pr.variants.length > 3 ? 330 : 190) * k;
    const vy = pr && pr.variants.length ? place(vh) : 0;
    const top = headline(c, 112 * k, 92 * k);
    const frame = { x: DW / 2 - 290, y: top, w: 580, h: Math.max(180, bottom + gap - top - (pr?.variants.length ? 0 : 0)) };
    frame.h = Math.max(180, (pr?.variants.length ? vy : bottom + gap) - top - 12 * k);
    drawProduct(c, 0, frame);
    if (pr?.name) {
      const w = Math.min(DW - MARGIN * 2, measure(ctx, pr.name, 800, 40 * k) + 70);
      const y = frame.y + frame.h - 6 * k;
      box(ctx, { x: DW / 2 - w / 2, y: y - 44 * k, w, h: 52 * k }, c.st.ink, 26 * k);
      drawText(ctx, pr.name, DW / 2, y - 44 * k + 26 * k, { size: 34 * k, weight: 800, color: '#fff', align: 'center', maxW: w - 30, min: 12 });
    }
    if (pr?.variants.length) variantGrid(c, vy, vh, pr.variants);
  }
  if (hasFeat) featureStrip(c, featY, featH);
  if (hasSpecial) specials(c, specY, specH);
  if (hasInst) instTable(c, instY, instH);
  shopBar(c, barH);
  const rep = report();
  if (rep) markFooter(Math.min(...[hasInst ? instY : H, hasSpecial ? specY : H, hasFeat ? featY : H].map((v) => v)), H - barH);
  void mix;
  void tint;
  return rep;
}

function productCard(c: Ctx2, idx: number, pr: Product, r: R, big: boolean) {
  const { ctx, st, k } = c;
  panel(ctx, r, 'rgba(255,255,255,0.78)', 28);
  const pad = 16;
  const nameH = 48 * k;
  drawText(ctx, pr.name || '-', r.x + r.w / 2, r.y + pad + nameH / 2, { size: nameH * 0.7, weight: 800, color: st.ink, align: 'center', maxW: r.w - pad * 2, min: 12 });
  const vs = pr.variants.slice(0, big ? 3 : 3);
  const rowH = clamp((r.h * 0.34) / Math.max(vs.length, 1), 44 * k, 74 * k);
  const vTop = r.y + r.h - pad - vs.length * (rowH + 8) + 8;
  const frame = { x: r.x + pad, y: r.y + pad + nameH + 4, w: r.w - pad * 2, h: Math.max(80, vTop - (r.y + pad + nameH) - 14) };
  drawProduct(c, idx, frame);
  vs.forEach((v, i) => variantBox(c, { x: r.x + pad, y: vTop + i * (rowH + 8), w: r.w - pad * 2, h: rowH }, v, true));
}
