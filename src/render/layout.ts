import type { Brand, RowA, RowB, RowS, SetKind, Shop, SizeKey } from '../types';
import { formatPeriod } from '../parse/numbers';

import type { DeviceKind } from '../types';
export const DW = 1080;
export const MARGIN = 48;
export const designH = (size: SizeKey) => (size === 'fb' ? 1350 : size === 'sq' ? 1080 : (DW * 3508) / 2480);
export const PIXELS: Record<SizeKey, { w: number; h: number; label: string }> = {
  fb: { w: 1080, h: 1350, label: 'Facebook 4:5 (1080×1350)' },
  sq: { w: 1080, h: 1080, label: 'สี่เหลี่ยม 1:1 (1080×1080)' },
  a4: { w: 2480, h: 3508, label: 'A4 แนวตั้ง (2480×3508, 300 dpi)' },
};

export const PAD = 14;
export const TH_H = 42;
export const CELL_GAP = 6;
export const A_MIN = 44;
export const A_MAX = 86;
export const SDC_MIN = 32;
export const SDC_MAX = 58;
export const HEAD_H = 34;
export const A_MARGIN = 30;

export interface Options {
  ais: boolean;
  aisAmount: number;
  months: number[];
  giftText: string;
  helpDown: string;
  series: string;
  aisPackage: string;
  shop: Shop;
  giftSub: string;
  monthText: string;
  device: DeviceKind;
}

/** รูปที่โหลดแล้วสำหรับวาด */
export interface Assets {
  logo: HTMLImageElement | null; // โลโก้สีจริง (พื้นอ่อน)
  logoWhite: HTMLImageElement | null; // โลโก้ขาว (พื้นเข้ม)
  logoKey: string; // ไว้ตรวจว่าตรงแบรนด์
  extras: HTMLImageElement[];
  gift: HTMLImageElement | null;
}

export interface Env {
  brand: Brand;
  size: SizeKey;
  opts: Options;
  assets: Assets;
}

export interface PageA {
  kind: 'promo' | 'sdc';
  badge: string;
  rows: RowA[];
  sections: { title: string | null; rows: RowA[] }[];
  refPeriod: string;
  pageNo: number;
  pageTotal: number;
}
export interface PageB {
  kind: 'inst'; // 3C
  badge: string;
  groups: RowB[][]; // ทั้งหมด (ซ้าย+ขวา)
  left: RowB[][];
  right: RowB[][];
  single: boolean; // ตารางเดียวเต็มความกว้าง (≤ 6 รุ่น)
  pageNo: number;
  pageTotal: number;
}
export interface PageS {
  kind: 'std'; // 3B
  badge: string;
  groups: RowS[][];
  pageNo: number;
  pageTotal: number;
}
export type Page = PageA | PageB | PageS;

export interface Frame {
  H: number;
  tableTop: number;
  tableBottom: number;
  footerTop: number;
  footerH: number;
  shopLine: string;
}

export const shopLineOf = (shop: Shop) =>
  [shop.name.trim(), shop.branch.trim() && `สาขา ${shop.branch.trim()}`].filter(Boolean).join(' · ');

/** โครงหน้า 3A (ตามต้นแบบ promo-price / sdc-table) */
export function computeFrame(size: SizeKey, opts: Options): Frame {
  const H = designH(size);
  const shopLine = shopLineOf(opts.shop);
  const footerH = shopLine ? 96 : 66;
  return { H, tableTop: 218, tableBottom: H - footerH - 16, footerTop: H - footerH, footerH, shopLine };
}

export const availRows = (f: Frame) => f.tableBottom - f.tableTop - PAD * 2 - TH_H - 8;

export function mostCommon(vals: string[]): string {
  const m = new Map<string, number>();
  for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1);
  let best = '';
  let n = 0;
  for (const [k, c] of m) if (c > n) [best, n] = [k, c];
  return best;
}

export function paginateA(rows: RowA[], kind: 'promo' | 'sdc', brand: Brand, size: SizeKey, opts: Options): PageA[] {
  const sel = rows.filter((r) =>
    kind === 'promo' ? r.promo != null && r.normal != null && r.promo < r.normal : r.sdc != null && r.sdc > 0,
  );
  if (!sel.length) return [];
  const refPeriod = mostCommon(sel.map((r) => formatPeriod(r.period)).filter(Boolean));
  const avail = availRows(computeFrame(size, opts));
  const cats: string[] = [];
  for (const r of sel) if (!cats.includes(r.category)) cats.push(r.category);
  const pages: PageA[] = [];
  const mk = (badge: string, sections: PageA['sections']): PageA => ({
    kind, badge, sections, rows: sections.flatMap((x) => x.rows), refPeriod, pageNo: 0, pageTotal: 0,
  });
  if (kind === 'promo') {
    const maxRows = Math.max(1, Math.floor(avail / A_MIN));
    for (const c of cats) {
      const rs = sel.filter((r) => r.category === c);
      const n = Math.ceil(rs.length / maxRows);
      const per = Math.ceil(rs.length / n);
      for (let i = 0; i < n; i++) pages.push(mk(c || brand.badge, [{ title: null, rows: rs.slice(i * per, (i + 1) * per) }]));
    }
  } else {
    // หลายหมวดในหน้าเดียว มีหัวข้อย่อย; เต็มแล้วขึ้นหน้าใหม่ (ไม่ตัดกลางแถว)
    let cur: PageA['sections'] = [];
    let used = 0;
    const flush = () => {
      if (cur.length) pages.push(mk(brand.badge, cur));
      cur = [];
      used = 0;
    };
    for (const c of cats) {
      const rs = sel.filter((r) => r.category === c);
      let sec: PageA['sections'][number] | null = null;
      for (const r of rs) {
        const need = SDC_MIN + (sec ? 0 : HEAD_H);
        if (used + need > avail && cur.length + (sec ? 1 : 0) > 0) {
          flush();
          sec = null;
        }
        if (!sec) {
          sec = { title: c || null, rows: [] };
          cur.push(sec);
          used += c ? HEAD_H : 0;
        }
        sec.rows.push(r);
        used += SDC_MIN;
      }
    }
    flush();
  }
  pages.forEach((p, i) => ((p.pageNo = i + 1), (p.pageTotal = pages.length)));
  return pages;
}

export function groupBy<T extends { model: string; storage: string; price: number | null }>(rows: T[]): T[][] {
  const groups: T[][] = [];
  for (const r of rows) {
    const g = groups[groups.length - 1];
    const f = g?.[0];
    if (f && f.model === r.model && f.storage === r.storage && f.price === r.price) g.push(r);
    else groups.push([r]);
  }
  return groups;
}

/** แบ่งหน้าโดยไม่ตัดรุ่นกลางคัน (กลุ่มของแถวของรุ่นเดียวกัน) */
export function packGroups<T>(groups: T[][], avail: number, rowMin: number, gap: number, maxGroups = Infinity): T[][][] {
  const fits = (gs: T[][]) => gs.reduce((a, g) => a + g.length, 0) * rowMin + (gs.length - 1) * gap <= avail && gs.length <= maxGroups;
  const pack = (cap: number) => {
    const pages: T[][][] = [];
    let cur: T[][] = [];
    let curN = 0;
    for (const g of groups) {
      const next = [...cur, g];
      if (cur.length && (curN + g.length > cap || !fits(next))) {
        pages.push(cur);
        cur = [g];
        curN = g.length;
      } else {
        cur = next;
        curN += g.length;
      }
    }
    if (cur.length) pages.push(cur);
    return pages;
  };
  const total = groups.reduce((a, g) => a + g.length, 0);
  let pages = pack(Infinity);
  const balanced = pack(Math.max(Math.ceil(total / pages.length), ...groups.map((g) => g.length)));
  if (balanced.length <= pages.length) pages = balanced;
  return pages;
}
