import type { Brand, Poster, RowA, TableKind } from './types';
import { LOGO_KEY } from './logos';
import type { Page } from './render/layout';
import type { Report, Rect } from './render/report';

export interface Issue {
  page: number; // 0-based
  id?: string;
  text: string;
}
export interface Check {
  id: string;
  label: string;
  ok: boolean;
  issues: Issue[];
  warn?: boolean; // ✗ แต่เป็นคำเตือน (ไม่ใช่ข้อผิดพลาด)
}

const STD_COLS = ['รุ่น', 'ราคา', 'จำนวนเดือนผ่อน', 'สัดส่วนเงินดาวน์', 'ยอดดาวน์', 'ผ่อนต่อเดือน*'];

function parseDrawn(t: string): number | null {
  const s = t.replace(/ลด|ช่วยดาวน์|ผ่อน|ราคา|ดาวน์|บ\.|\/ด\.|\.-|%|,|\s/g, '');
  if (s === '' || s === '-') return null;
  const n = Number(s);
  return Number.isNaN(n) ? NaN : n;
}

const item = (id: string, label: string, issues: Issue[], warn = false): Check => ({ id, label, ok: issues.length === 0, issues, warn });
const nn = (v: number | null | undefined) => v != null;

export function rectsOf(reports: Report[], issues: Issue[]): { page: number; rect: Rect | null }[] {
  return issues.map((i) => ({ page: i.page, rect: i.id ? reports[i.page]?.rects[i.id] ?? null : null }));
}

/* ---------- ตารางราคา ---------- */
export function checkTable(a: { kind: TableKind; pages: Page[]; reports: Report[]; brand: Brand; logoKeyExpected: string; selMonths: number[] }): Check[] {
  const { kind, pages, reports } = a;
  const out: Check[] = [];

  // 1) ตัวเลขในภาพ = ข้อมูลฟอร์ม
  const num: Issue[] = [];
  reports.forEach((r, p) =>
    r.nums.forEach((n) => {
      const got = parseDrawn(n.text);
      const ok = n.expect == null ? got == null : got != null && !Number.isNaN(got) && Math.abs(got - n.expect) < 0.5;
      if (!ok) num.push({ page: p, id: n.id, text: `หน้า ${p + 1}: ช่อง ${n.field} ในภาพ “${n.text}” ไม่ตรงกับข้อมูล (${n.expect ?? 'ว่าง'})` });
    }),
  );
  out.push(item('nums', 'ตัวเลขทุกช่องในภาพตรงกับข้อมูลในฟอร์ม', num));

  // 2) คำนวณ
  const math: Issue[] = [];
  pages.forEach((pg, p) => {
    const nums = reports[p].nums;
    const drawn = (id: string, f: string) => {
      const n = nums.find((x) => x.id === id && x.field === f);
      return n ? parseDrawn(n.text) : undefined;
    };
    if (pg.kind === 'promo') {
      pg.rows.forEach((r) => {
        const d = drawn(r.id, 'discount');
        const nm = drawn(r.id, 'normal');
        const pr = drawn(r.id, 'promo');
        if (d == null || nm == null || pr == null || d !== nm - pr) math.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ส่วนลดในภาพไม่เท่ากับ ราคาปกติ − ราคาโปร` });
      });
    } else if (pg.kind === 'std' || pg.kind === 'inst') {
      (pg.groups as { id: string; model: string; price: number | null; downPct: number | null }[][]).flat().forEach((r) => {
        const d = drawn(r.id, 'down');
        const exp = r.price != null && r.downPct ? (r.price * r.downPct) / 100 : null;
        if ((d ?? null) !== (exp == null ? null : Math.round(exp))) math.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ยอดดาวน์ในภาพไม่เท่ากับ ราคา × %` });
      });
    }
  });
  out.push(item('math', kind === '3A' ? 'ส่วนลด = ราคาปกติ − ราคาโปร ถูกต้องทุกแถว' : 'ยอดดาวน์ = ราคา × % ถูกต้องทุกแถว', math));

  // 3) ค่าผิดปกติ
  const odd: Issue[] = [];
  const blank: Issue[] = [];
  const dup: Issue[] = [];
  const seen = new Set<string>();
  pages.forEach((pg, p) => {
    if (pg.kind === 'promo' || pg.kind === 'sdc') {
      pg.rows.forEach((r: RowA) => {
        if (pg.kind === 'promo' && nn(r.promo) && nn(r.normal) && r.promo! >= r.normal!) odd.push({ page: p, id: r.id, text: `${r.model}: ราคาโปรต้องน้อยกว่าราคาปกติ` });
        if (pg.kind === 'promo' && (!nn(r.normal) || !nn(r.promo))) blank.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ขาดราคาปกติ/ราคาโปร` });
        if (pg.kind === 'sdc' && !nn(r.sdc)) blank.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ขาดตัวเลข SDC` });
        if (!r.model.trim()) blank.push({ page: p, id: r.id, text: `หน้า ${p + 1}: มีแถวไม่มีชื่อรุ่น` });
        const k = `${pg.kind}|${r.category}|${r.model}|${r.code}`;
        if (seen.has(k)) dup.push({ page: p, id: r.id, text: `รุ่นซ้ำ: ${r.model} ${r.code}` });
        seen.add(k);
      });
      return;
    }
    const groups = (pg as { groups: unknown }).groups as any[][];
    groups.forEach((g) => {
      const sorted = [...g].sort((x, y) => (x.downPct ?? 0) - (y.downPct ?? 0));
      const cols = pg.kind === 'std' ? ['monthly'] : ['m12', 'm18', 'm24'].filter((c) => a.selMonths.includes(+c.slice(1)));
      for (const c of cols) {
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1][c];
          const cur = sorted[i][c];
          if (nn(prev) && nn(cur) && cur >= prev) odd.push({ page: p, id: sorted[i].id, text: `หน้า ${p + 1}: ${sorted[i].model} ${sorted[i].storage} ผ่อนไม่ลดลงเมื่อดาวน์เพิ่ม (${sorted[i].downPct}%)` });
        }
      }
      if (pg.kind === 'inst') {
        g.forEach((r) => {
          const vs = a.selMonths.map((m) => r[`m${m}`]);
          for (let i = 1; i < vs.length; i++) if (nn(vs[i - 1]) && nn(vs[i]) && vs[i] >= vs[i - 1]) odd.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ผ่อนไม่ลดลงเมื่อจำนวนเดือนเพิ่ม` });
        });
      }
      g.forEach((r) => {
        const need = pg.kind === 'std' ? [r.price, r.months, r.monthly, r.downPct] : [r.price, r.downPct, ...a.selMonths.map((m) => r[`m${m}`])];
        if (need.some((v) => !nn(v))) blank.push({ page: p, id: r.id, text: `หน้า ${p + 1}: ${r.model} ${r.storage} มีช่องที่ควรมีตัวเลขแต่ว่าง` });
        const k = `${r.model}|${r.storage}|${r.price}|${r.downPct}|${r.months ?? ''}`;
        if (seen.has(k)) dup.push({ page: p, id: r.id, text: `แถวซ้ำ: ${r.model} ${r.storage} ดาวน์ ${r.downPct}%` });
        seen.add(k);
      });
    });
  });
  out.push(item('odd', 'ค่าผิดปกติ: ผ่อนต่อเดือนลดลงเมื่อดาวน์/เดือนเพิ่ม · ราคาโปร < ราคาปกติ', odd));
  out.push(item('blank', 'ไม่มีช่องว่างที่ควรมีตัวเลข', blank));
  out.push(item('dup', 'ไม่มีรุ่นซ้ำ', dup));

  out.push(...layoutChecks(reports, a.brand, a.logoKeyExpected));
  if (kind === '3B') {
    const bad: Issue[] = [];
    reports.forEach((r, p) => {
      if (JSON.stringify(r.cols) !== JSON.stringify(STD_COLS)) bad.push({ page: p, text: `หน้า ${p + 1}: คอลัมน์ไม่ตรงมาตรฐาน (${r.cols.join(' | ')})` });
    });
    out.push(item('cols', 'ตารางผ่อนปกติมีครบ 6 คอลัมน์ตามลำดับมาตรฐาน', bad));
  }
  return out;
}

export function layoutChecks(reports: Report[], brand: Brand, logoKeyExpected: string): Check[] {
  const fit: Issue[] = [];
  const foot: Issue[] = [];
  const logo: Issue[] = [];
  reports.forEach((r, p) => {
    r.overflow.forEach((o) => fit.push({ page: p, text: `หน้า ${p + 1}: “${o.text}” ล้นกล่อง` }));
    r.squeezed.forEach((o) => fit.push({ page: p, text: `หน้า ${p + 1}: “${o.text}” ถูกบีบจาก ${o.start} เหลือ ${o.size}px (เล็กเกินไป)` }));
    if (r.cardBottom > r.footerTop - 4) foot.push({ page: p, text: `หน้า ${p + 1}: เนื้อหาทับแถบล่าง` });
    if (r.logoUsed !== logoKeyExpected) logo.push({ page: p, text: `หน้า ${p + 1}: โลโก้ที่วาด (${r.logoUsed ?? 'ไม่มี'}) ไม่ตรงกับไฟแนนซ์ ${brand.name}` });
  });
  if (!/^#[0-9a-f]{6}$/i.test(brand.primary) || !/^#[0-9a-f]{6}$/i.test(brand.accent)) logo.push({ page: 0, text: 'รหัสสีของแบรนด์ไม่ถูกต้อง' });
  return [
    item('fit', 'ตัวหนังสือไม่ล้นกล่อง ไม่ถูกบีบเล็กกว่าขนาดขั้นต่ำ', fit),
    item('footer', 'ไม่มีอะไรทับแถบล่าง', foot),
    item('logo', 'โลโก้และสีตรงกับไฟแนนซ์ที่เลือก', logo),
  ];
}

export const expectedLogoKey = (brand: Brand) => (brand.logo ? 'custom' : LOGO_KEY[brand.id] ?? 'custom');

/* ---------- โปสเตอร์ ---------- */
export function checkPoster(a: { poster: Poster; report: Report; brand: Brand }): Check[] {
  const { poster, report, brand } = a;
  const out: Check[] = [];
  const num: Issue[] = [];
  report.nums.forEach((n) => {
    const got = parseDrawn(n.text);
    const ok = n.expect == null ? got == null : got != null && !Number.isNaN(got) && Math.abs(got - n.expect) < 0.5;
    if (!ok) num.push({ page: 0, id: n.id, text: `ช่อง ${n.field} ในภาพ “${n.text}” ไม่ตรงกับข้อมูล` });
  });
  out.push(item('nums', 'ตัวเลขทุกช่องในภาพตรงกับข้อมูลในฟอร์ม', num));

  const blank: Issue[] = [];
  const odd: Issue[] = [];
  const dup: Issue[] = [];
  const names = new Set<string>();
  poster.products.forEach((p) => {
    if (!p.name.trim()) blank.push({ page: 0, text: 'มีรุ่นที่ยังไม่ใส่ชื่อ' });
    if (names.has(p.name.trim())) dup.push({ page: 0, text: `รุ่นซ้ำ: ${p.name}` });
    names.add(p.name.trim());
    p.variants.forEach((v) => {
      if (v.receive == null && v.monthly == null && v.price == null) blank.push({ page: 0, id: v.id, text: `${p.name} ${v.storage}: ยังไม่มีราคา/ป้ายราคาที่แสดง` });
      const seen = new Set<string>();
      if (seen.has(v.storage)) dup.push({ page: 0, text: `ความจุซ้ำ ${v.storage}` });
      seen.add(v.storage);
    });
  });
  if (poster.ais.on && poster.ais.amount == null) blank.push({ page: 0, text: 'เปิดส่วนลด AIS แต่ไม่ได้ใส่จำนวนเงิน' });
  if (poster.gift.on && !poster.gift.name.trim()) blank.push({ page: 0, text: 'เปิดของแถมแต่ไม่ได้ใส่ชื่อ' });
  if (poster.features.includes('downFrom') && poster.downFromPct == null) blank.push({ page: 0, text: 'เลือก “ดาวน์เริ่มต้น X%” แต่ไม่ได้ใส่ X' });
  if (poster.productSource === 'upload' && report.missingImage) blank.push({ page: 0, text: 'ยังไม่ได้ใส่รูปเครื่อง (อัปโหลด หรือเปลี่ยนเป็นให้ AI วาด)' });
  poster.instTable.rows.forEach((r) => {
    const vs = [r.m12, r.m18, r.m24];
    for (let i = 1; i < 3; i++) if (nn(vs[i - 1]) && nn(vs[i]) && vs[i]! >= vs[i - 1]!) odd.push({ page: 0, id: r.id, text: `${r.model}: ผ่อนไม่ลดลงเมื่อจำนวนเดือนเพิ่ม` });
    if (nn(r.price) && nn(r.m12) && r.m12! * 12 < r.price! * 0.5) odd.push({ page: 0, id: r.id, text: `${r.model}: ยอดผ่อนต่ำผิดปกติเมื่อเทียบกับราคา` });
  });
  out.push(item('odd', 'ค่าผิดปกติ: ผ่อนต่อเดือนลดลงเมื่อจำนวนเดือนเพิ่ม', odd));
  out.push(item('blank', 'ไม่มีช่องว่างที่ควรมีข้อมูล', blank));
  out.push(item('dup', 'ไม่มีรุ่นซ้ำ', dup));
  const lc = layoutChecks([{ ...report, cardBottom: 0 }], brand, expectedLogoKey(brand));
  out.push(...lc);
  return out;
}
