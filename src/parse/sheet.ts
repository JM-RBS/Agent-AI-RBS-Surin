import * as XLSX from 'xlsx';
import type { RowA, RowB, RowS } from '../types';

/** A = 3A โปรลดราคา · S = 3B ผ่อนปกติ · B = 3C ผ่อนมีโปร */
export type Format = 'A' | 'S' | 'B';
import { uid } from '../util';
import { parseNum, parsePct } from './numbers';

export type Grid = unknown[][];

export interface FieldDef {
  key: string;
  label: string;
}
export const FIELDS: Record<Format, FieldDef[]> = {
  A: [
    { key: 'model', label: 'รุ่น' },
    { key: 'code', label: 'รหัสรุ่น' },
    { key: 'normal', label: 'ราคาปกติ' },
    { key: 'promo', label: 'ราคาโปร' },
    { key: 'sdc', label: 'SDC' },
    { key: 'period', label: 'ระยะเวลา' },
  ],
  S: [
    { key: 'model', label: 'รุ่น' },
    { key: 'storage', label: 'ความจุ' },
    { key: 'price', label: 'ราคา' },
    { key: 'months', label: 'จำนวนเดือนผ่อน' },
    { key: 'downPct', label: 'ดาวน์ %' },
    { key: 'monthly', label: 'ผ่อนต่อเดือน' },
  ],
  B: [
    { key: 'model', label: 'รุ่น' },
    { key: 'storage', label: 'ความจุ' },
    { key: 'price', label: 'ราคา' },
    { key: 'downPct', label: 'ดาวน์ %' },
    { key: 'm12', label: 'ผ่อน 12' },
    { key: 'm18', label: 'ผ่อน 18' },
    { key: 'm24', label: 'ผ่อน 24' },
  ],
};

export type Mapping = Record<string, number>; // -1 = ไม่ใช้

export interface Analysis {
  headerRow: number;
  headers: string[];
  mapping: Mapping;
}

/* ---------- reading ---------- */

export function sheetsFromBuffer(buf: ArrayBuffer): { name: string; grid: Grid; merges: XLSX.Range[] }[] {
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '', blankrows: true });
    return { name, grid, merges: ws['!merges'] ?? [] };
  });
}

export function sheetsFromCsvText(text: string): { name: string; grid: Grid; merges: XLSX.Range[] }[] {
  return [{ name: 'CSV', grid: parseDelimited(text), merges: [] }];
}

/** แยกข้อความแบบ TSV (วางจาก Excel) หรือ CSV; รองรับเครื่องหมายคำพูด */
export function parseDelimited(text: string): Grid {
  const t = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const first = t.split('\n', 1)[0] ?? '';
  const sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/* ---------- helpers ---------- */

const str = (v: unknown) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
const isEmpty = (v: unknown) => str(v) === '';
const colLetter = (i: number) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
export const colLabel = (headers: string[], i: number) => `${colLetter(i)}: ${headers[i] || '(ไม่มีหัว)'}`;

function width(grid: Grid) {
  return grid.reduce((m, r) => Math.max(m, r.length), 0);
}

function fillMerges(grid: Grid, merges: XLSX.Range[], maxColSpan = Infinity): Grid {
  const out = grid.map((r) => r.slice());
  for (const m of merges) {
    if (m.e.c - m.s.c + 1 > maxColSpan) continue;
    const v = out[m.s.r]?.[m.s.c];
    for (let r = m.s.r; r <= m.e.r; r++) {
      if (!out[r]) out[r] = [];
      for (let c = m.s.c; c <= m.e.c; c++) out[r][c] = v;
    }
  }
  return out;
}

/* ---------- analysis ---------- */

export function findHeaderRow(grid: Grid): number {
  const lim = Math.min(grid.length, 60);
  for (let r = 0; r < lim; r++) {
    const cells = grid[r].map(str);
    if (cells.filter(Boolean).length < 3) continue;
    if (cells.some((c) => c.length <= 40 && /^(model|รุ่น)/i.test(c))) return r;
  }
  for (let r = 0; r < lim; r++) if (grid[r].map(str).filter(Boolean).length >= 3) return r;
  return 0;
}

export function buildHeaders(grid: Grid, merges: XLSX.Range[], headerRow: number): string[] {
  const g = fillMerges(grid, merges, 6);
  const w = width(grid);
  const out: string[] = [];
  for (let c = 0; c < w; c++) {
    const parts: string[] = [];
    for (let r = Math.max(0, headerRow - 3); r <= headerRow; r++) {
      if (r < headerRow && (g[r] ?? []).filter((v) => !isEmpty(v)).length < 2) continue; // ข้ามแถวชื่อเรื่อง
      const t = str(g[r]?.[c]);
      if (t && !parts.includes(t)) parts.push(t);
    }
    out.push(parts.join(' '));
  }
  return out;
}

const find = (headers: string[], re: RegExp, skip: Set<number>) => {
  const i = headers.findIndex((h, idx) => !skip.has(idx) && re.test(h));
  return i;
};

export function guessMapping(headers: string[], format: Format): Mapping {
  const used = new Set<number>();
  const m: Mapping = {};
  const take = (key: string, re: RegExp) => {
    const i = find(headers, re, used);
    m[key] = i;
    if (i >= 0) used.add(i);
    return i;
  };
  if (format === 'A') {
    take('model', /model|รุ่น/i);
    take('code', /code|รหัส|sku/i);
    take('sdc', /sdc/i);
    take('period', /ระยะ|period|ช่วงเวลา|วันที่|date/i);
    const n = take('normal', /ปกติ|normal|regular|retail|ราคาป้าย/i);
    let p = find(headers, /ชำระได้ทุกประเภท/, used);
    if (p < 0) p = find(headers, /โปร|promo|พิเศษ|net/i, used);
    if (p < 0 && n >= 0 && !used.has(n + 1) && n + 1 < headers.length) p = n + 1;
    m.promo = p;
    if (p >= 0) used.add(p);
  } else if (format === 'S') {
    take('model', /model|รุ่น/i);
    take('storage', /ความจุ|storage|capacity|gb|rom/i);
    take('months', /จำนวน.*(เดือน|งวด)|months?|term|งวด/i);
    take('downPct', /ดาวน์|down|%|สัดส่วน/i);
    take('monthly', /ผ่อน|monthly|ต่อเดือน|ค่างวด/i);
    take('price', /ราคา|price/i);
  } else {
    take('model', /model|รุ่น/i);
    take('storage', /ความจุ|storage|capacity|gb|rom/i);
    take('downPct', /ดาวน์|down|%/i);
    take('m12', /(^|\D)12(\D|$)/);
    take('m18', /(^|\D)18(\D|$)/);
    take('m24', /(^|\D)24(\D|$)/);
    take('price', /ราคา|price/i);
  }
  for (const f of FIELDS[format]) if (m[f.key] == null) m[f.key] = -1;
  return m;
}

export function analyze(grid: Grid, merges: XLSX.Range[], format: Format): Analysis {
  const headerRow = findHeaderRow(grid);
  const headers = buildHeaders(grid, merges, headerRow);
  return { headerRow, headers, mapping: guessMapping(headers, format) };
}

/* ---------- name cleaning ---------- */

const COLORS =
  /\s+(black|white|silver|gold|blue|green|red|pink|purple|gray|grey|navy|titanium|graphite|lavender|mint|cream|ดำ|ขาว|เงิน|ทอง|น้ำเงิน|เขียว|แดง|ชมพู|ม่วง|เทา)(\s+\w+)?$/i;
export const stripColor = (s: string) => s.replace(COLORS, '').trim();

export function cleanModel(raw: string): { model: string; code: string } {
  let s = str(raw).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^SAM\s+/i, 'Galaxy ');
  let code = '';
  const p = s.match(/\(([^)]{2,14})\)/);
  if (p && /^[A-Za-z0-9\-]+$/.test(p[1].trim())) {
    code = p[1].trim();
    s = s.replace(p[0], '').replace(/\s+/g, ' ').trim();
  } else {
    const t = s.match(/\s+([A-Z]{1,2}\d{3,4}[A-Z]{0,2})$/);
    if (t && t.index! > 0) {
      code = t[1];
      s = s.slice(0, t.index).trim();
    }
  }
  return { model: s, code };
}

/* ---------- extraction ---------- */

export function extractRows(
  grid: Grid,
  merges: XLSX.Range[],
  headerRow: number,
  mapping: Mapping,
  format: Format,
): (RowA | RowB | RowS)[] {
  const filled = fillMerges(grid, merges);
  const cell = (r: number, k: string) => {
    const c = mapping[k];
    return c == null || c < 0 ? '' : filled[r]?.[c];
  };
  const rawCell = (r: number, k: string) => {
    const c = mapping[k];
    return c == null || c < 0 ? '' : grid[r]?.[c];
  };
  const numKeys = format === 'A' ? ['normal', 'promo', 'sdc'] : format === 'S' ? ['price', 'downPct', 'monthly'] : ['price', 'downPct', 'm12', 'm18', 'm24'];
  const out: (RowA | RowB | RowS)[] = [];
  let category = '';
  let lastModel = '';
  let lastStorage = '';
  let lastNormal: unknown = '';
  let lastPrice: unknown = '';

  for (let r = headerRow + 1; r < grid.length; r++) {
    const rawRow = grid[r] ?? [];
    const nonEmpty = rawRow.filter((v) => !isEmpty(v));
    if (!nonEmpty.length) continue;
    const hasNum = numKeys.some((k) => parseNum(cell(r, k)) != null);
    // แถวหมวด: มีแต่ข้อความ ไม่มีตัวเลข
    const anyNumber = rawRow.some((v) => typeof v === 'number' || parseNum(v) != null);
    if (!anyNumber && nonEmpty.length <= 2) {
      category = str(nonEmpty[0]);
      continue;
    }
    if (!hasNum) continue;

    let modelRaw = str(rawCell(r, 'model'));
    const carried = !modelRaw;
    if (carried) modelRaw = lastModel;
    else lastModel = modelRaw;
    if (!modelRaw) continue;

    if (format === 'A') {
      const promo = parseNum(cell(r, 'promo'));
      if (promo == null) continue; // ว่าง หรือ "-"
      let normalV = cell(r, 'normal');
      if (isEmpty(normalV) && carried) normalV = lastNormal;
      if (!isEmpty(normalV)) lastNormal = normalV;
      const { model, code } = cleanModel(modelRaw);
      const codeCol = str(cell(r, 'code'));
      out.push({
        id: uid(),
        category,
        model,
        code: codeCol || code,
        normal: parseNum(normalV),
        promo,
        sdc: parseNum(cell(r, 'sdc')),
        period: str(cell(r, 'period')),
      } as RowA);
    } else {
      let storage = str(cell(r, 'storage'));
      if (!storage && carried) storage = lastStorage;
      lastStorage = storage || lastStorage;
      let priceV = cell(r, 'price');
      if (isEmpty(priceV) && carried) priceV = lastPrice;
      if (!isEmpty(priceV)) lastPrice = priceV;
      if (format === 'S') {
        out.push({
          id: uid(),
          model: cleanModel(modelRaw).model,
          storage,
          price: parseNum(priceV),
          months: parseNum(cell(r, 'months')),
          downPct: parsePct(cell(r, 'downPct')),
          monthly: parseNum(cell(r, 'monthly')),
        } as RowS);
        continue;
      }
      out.push({
        id: uid(),
        model: cleanModel(modelRaw).model,
        storage,
        price: parseNum(priceV),
        downPct: parsePct(cell(r, 'downPct')),
        m12: parseNum(cell(r, 'm12')),
        m18: parseNum(cell(r, 'm18')),
        m24: parseNum(cell(r, 'm24')),
      } as RowB);
    }
  }
  return dedupe(out as (RowA | RowB | RowS)[], format);
}

function dedupe<T extends { id: string; model: string }>(rows: T[], format: Format): T[] {
  const seen = new Map<string, number>();
  const out: T[] = [];
  const strippedCount = new Map<string, number>();
  const keyOf = (r: T) => {
    const base = { ...r, id: '', model: stripColor(r.model) };
    return JSON.stringify(base);
  };
  for (const r of rows) {
    const k = keyOf(r);
    strippedCount.set(k, (strippedCount.get(k) ?? 0) + 1);
  }
  for (const r of rows) {
    const k = keyOf(r);
    if (seen.has(k)) continue;
    seen.set(k, out.length);
    // ถ้ารวมหลายสี ให้ตัดชื่อสีออก
    out.push(strippedCount.get(k)! > 1 ? ({ ...r, model: stripColor(r.model) } as T) : r);
  }
  void format;
  return out;
}
