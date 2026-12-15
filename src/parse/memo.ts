/** อ่านเมโม "แจ้งโปรโมชั่น" ของ Jaymart (Oppo/Vivo ฯลฯ) แล้วแปลงเป็นแถวตาราง 3A ตามกลุ่มผู้ใช้ */
import type { RowA } from '../types';
import { uid } from '../util';
import { parseNum } from './numbers';
import { cleanModel, type Grid } from './sheet';

export type Audience = 'dealer' | 'retail';
export const AUDIENCE_LABEL: Record<Audience, string> = { dealer: 'ดีลเลอร์ / Jaymart Network (JM Network)', retail: 'รีเทล / หน้าร้าน' };

const t = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

interface Cols { model: number; normal: number; price: number[]; period: number; sdc: number; code: number; gift: number; cond: number[]; flag: number }

export function findMemo(grid: Grid): { hr: number; cols: Cols } | null {
  let hr = -1;
  for (let r = 0; r < Math.min(grid.length, 30); r++) {
    if (grid[r].some((c) => t(c) === 'Model') && grid.slice(Math.max(0, r - 3), r + 1).some((row) => row.some((c) => /ชุดราคา/.test(t(c))))) { hr = r; break; }
  }
  if (hr < 0) return null;
  const head = grid[hr].map((_, i) => [hr - 2, hr - 1, hr].map((r) => t(grid[r]?.[i])).join(' '));
  const at = (re: RegExp) => head.findIndex((h) => re.test(h));
  const model = grid[hr].findIndex((c) => t(c) === 'Model');
  const period = at(/ระยะเวลา/);
  const set1 = grid[hr].findIndex((c) => /^Set 1$/i.test(t(c)));
  const stop = [at(/เฉพาะช่องทาง/), at(/ช่วยดาวน์/)].filter((i) => i > model).sort((a, b) => a - b)[0] ?? period;
  const price: number[] = [];
  for (let i = model + 1; i < stop; i++) price.push(i);
  const code = set1 > 1 ? set1 - 2 : -1;
  const sdc = grid[hr].findIndex((c) => t(c) === 'SDC');
  const cond: number[] = [];
  for (let i = stop; i < (code < 0 ? period + 1 : code); i++) if (i !== period && i !== sdc) cond.push(i);
  return { hr, cols: { model, normal: model + 1, price, period, sdc, code, gift: set1 - 1, cond, flag: 0 } };
}

export interface MemoResult {
  rows: RowA[];
  brand: string;
  total: number; // จำนวนแถวต้นทางที่ใช้ได้
  skipped: { dealerOnly: number; conditional: number; cancelled: number };
}

export function memoRows(grid: Grid, audience: Audience): MemoResult | null {
  const f = findMemo(grid);
  if (!f) return null;
  const { cols: c, hr } = f;
  const byModel = new Map<string, { raw: string; normal: number; period: string; sdc: number | null; prices: number[]; gifts: Set<string> }>();
  const skipped = { dealerOnly: 0, conditional: 0, cancelled: 0 };
  let total = 0;
  for (let r = hr + 1; r < grid.length; r++) {
    const row = grid[r];
    const raw = t(row[c.model]);
    if (!raw) continue;
    const normal = parseNum(row[c.normal]);
    if (normal == null) continue;
    if (/ยกเลิก/.test(t(row[0]))) { skipped.cancelled++; continue; }
    const cond = c.cond.map((i) => t(row[i])).filter(Boolean).join(' ');
    const e = byModel.get(raw) ?? { raw, normal, period: '', sdc: null, prices: [], gifts: new Set() };
    byModel.set(raw, e);
    e.period = e.period || t(row[c.period]);
    const sdc = c.sdc >= 0 ? parseNum(row[c.sdc]) : null;
    if (sdc && sdc > 0) e.sdc = Math.max(e.sdc ?? 0, sdc);
    if (audience === 'dealer' && /JM Network ห้ามใช้|เฉพาะ Brand Shop/.test(cond)) { skipped.dealerOnly++; continue; }
    if (/เฉพาะเปิดเบอร์|เฉพาะ.*ลูกค้า|ไม่ร่วม OnTop/.test(cond)) { skipped.conditional++; continue; }
    total++;
    for (const i of c.price) {
      if (i === c.normal) continue;
      const p = parseNum(row[i]);
      if (p != null && p > 1000 && p < normal) e.prices.push(p);
    }
    if (audience === 'retail') {
      const g = t(row[c.gift]);
      if (g) e.gifts.add(g);
    }
  }
  const rows: RowA[] = [];
  let brand = '';
  for (const e of byModel.values()) {
    const { model, code } = cleanModel(e.raw);
    brand = brand || model.split(' ')[0];
    rows.push({
      id: uid(), category: '', model, code, normal: e.normal, promo: e.prices.length ? Math.round(Math.min(...e.prices)) : null,
      sdc: e.sdc, period: e.period, gift: [...e.gifts][0] ?? '',
    });
  }
  return { rows, brand, total, skipped };
}
