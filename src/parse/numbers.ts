export function parseNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/[,\s฿บาท.-]+$/g, '').replace(/[,\s฿]/g, '').replace(/บาท/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return parseFloat(s);
}

/** ดาวน์ % : 0.2 → 20, "20%" → 20, 20 → 20 */
export function parsePct(v: unknown): number | null {
  if (typeof v === 'string') {
    const t = v.trim();
    if (t.includes('%')) return parseNum(t.replace('%', ''));
    const n = parseNum(t);
    return n == null ? null : n <= 1 ? Math.round(n * 10000) / 100 : n;
  }
  const n = parseNum(v);
  if (n == null) return null;
  return n <= 1 ? Math.round(n * 10000) / 100 : n;
}

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const yy = (y: string) => (y.length > 2 ? y.slice(-2) : y);
const mon = (m: string) => MONTHS[Math.min(12, Math.max(1, +m)) - 1];

/** "1-31.12.69" → "1–31 ธ.ค. 69" */
export function formatPeriod(raw: string): string {
  const s = (raw ?? '').toString().trim();
  if (!s) return '';
  const dash = '\\s*[-–—]\\s*';
  let m = s.match(new RegExp(`^(\\d{1,2})${dash}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})$`));
  if (m) return `${+m[1]}–${+m[2]} ${mon(m[3])} ${yy(m[4])}`;
  m = s.match(new RegExp(`^(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})${dash}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})$`));
  if (m) {
    if (m[2] === m[5] && m[3] === m[6]) return `${+m[1]}–${+m[4]} ${mon(m[2])} ${yy(m[3])}`;
    return `${+m[1]} ${mon(m[2])} ${yy(m[3])} – ${+m[4]} ${mon(m[5])} ${yy(m[6])}`;
  }
  return s;
}
