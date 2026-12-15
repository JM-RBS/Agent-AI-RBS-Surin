/** เก็บผลระหว่างวาด เพื่อใช้ตรวจก่อนส่ง (ตรวจจากสิ่งที่วาดจริง ไม่ใช่เดา) */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Report {
  squeezed: { text: string; size: number; start: number }[];
  overflow: { text: string }[];
  nums: { id: string; field: string; expect: number | null; text: string }[];
  rects: Record<string, Rect>; // id แถว → ตำแหน่งในภาพ (ไว้ไฮไลต์)
  cols: string[];
  logoUsed: string | null;
  cardBottom: number;
  footerTop: number;
  shopMissing: boolean;
  missingImage: boolean;
}

let cur: Report | null = null;

export const newReport = (): Report => ({
  squeezed: [],
  overflow: [],
  nums: [],
  rects: {},
  cols: [],
  logoUsed: null,
  cardBottom: 0,
  footerTop: 0,
  shopMissing: false,
  missingImage: false,
});

export function withReport<T>(r: Report, fn: () => T): T {
  const prev = cur;
  cur = r;
  try {
    return fn();
  } finally {
    cur = prev;
  }
}

export const report = () => cur;

export function noteFit(text: string, start: number, size: number, min: number, tooWide: boolean) {
  if (!cur) return;
  if (tooWide) cur.overflow.push({ text });
  else if (size < Math.max(12, start * 0.55) && size < start) cur.squeezed.push({ text, size: Math.round(size), start: Math.round(start) });
  void min;
}

export function rec(id: string, field: string, expect: number | null, text: string) {
  cur?.nums.push({ id, field, expect, text });
}
