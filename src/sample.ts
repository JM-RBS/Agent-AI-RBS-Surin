import type { RowA, RowB } from './types';
import { uid } from './util';

const P = '1-31.12.69';
// [category, model, code, normal, promo, sdc, period]
const A: [string, string, string, number, number, number | null, string][] = [
  ['Smartphone', 'Galaxy Z Fold7', 'F966', 69900, 62900, 3000, P],
  ['Smartphone', 'Galaxy Z Flip7', 'F766', 39900, 34900, 2000, P],
  ['Smartphone', 'Galaxy Z Flip7 FE', 'F761', 29900, 24900, 1500, P],
  ['Smartphone', 'Galaxy S25 Ultra', 'S938', 46900, 39900, 2500, P],
  ['Smartphone', 'Galaxy S25+', 'S936', 37900, 32900, 2000, P],
  ['Smartphone', 'Galaxy S25', 'S931', 29900, 25900, 1500, P],
  ['Smartphone', 'Galaxy S25 FE', 'S731', 22900, 19900, 1000, '1-15.12.69'],
  ['Smartphone', 'Galaxy A57 5G', 'A576', 15999, 13999, null, P],
  ['Smartphone', 'Galaxy A37 5G', 'A376', 12999, 11999, 500, P],
  ['Smartphone', 'Galaxy A17 5G', 'A176', 7999, 7999, 300, P],
  ['Smartphone', 'Galaxy A07', 'A075', 4299, 3999, null, P],
  ['Galaxy Tab', 'Galaxy Tab S11 Ultra', 'X936', 42900, 38900, 2000, P],
  ['Galaxy Tab', 'Galaxy Tab S11', 'X736', 30900, 27900, 1500, P],
  ['Galaxy Tab', 'Galaxy Tab S10 FE+', 'X826', 22900, 19900, null, P],
  ['Galaxy Tab', 'Galaxy Tab S10 FE', 'X526', 17900, 15900, 1000, P],
  ['Galaxy Tab', 'Galaxy Tab A11+', 'X230', 9990, 8990, 500, P],
  ['Galaxy Tab', 'Galaxy Tab A11', 'X135', 6990, 6490, null, '1-15.12.69'],
  ['Galaxy Watch', 'Galaxy Watch8 Classic', 'L500', 15900, 13900, 1000, P],
  ['Galaxy Watch', 'Galaxy Watch8', 'L330', 12900, 10900, 800, P],
  ['Galaxy Watch', 'Galaxy Watch Ultra', 'L705', 24900, 21900, null, P],
  ['Galaxy Watch', 'Galaxy Fit3', 'R390', 1990, 1790, null, P],
];

export const sampleA = (): RowA[] =>
  A.map(([category, model, code, normal, promo, sdc, period]) => ({
    id: uid(),
    category,
    model,
    code,
    normal,
    promo,
    sdc,
    period,
  }));

// ผ่อนแบบดอกเบี้ยคงที่ 1%/เดือน: ยอดจัด × (1 + 0.01n) ÷ n  (iPhone 15 128GB 30,000 ดาวน์ 20% → 2,240 / 1,574 / 1,240)
const inst = (price: number, pct: number, n: number) =>
  Math.ceil((price * (1 - pct / 100) * (1 + 0.01 * n)) / n - 1e-6);

const B: [string, string, number][] = [
  ['iPhone 15', '128GB', 30000],
  ['iPhone 15', '256GB', 33900],
  ['iPhone 16', '128GB', 32900],
  ['iPhone 16 Plus', '128GB', 36900],
  ['iPhone 16 Pro', '256GB', 46900],
  ['iPhone 16 Pro Max', '256GB', 51900],
  ['iPhone 17 Pro Max', '512GB', 62900],
];

export const sampleB = (): RowB[] =>
  B.flatMap(([model, storage, price]) =>
    [20, 30, 40].map((d) => ({
      id: uid(),
      model,
      storage,
      price,
      downPct: d,
      m12: inst(price, d, 12),
      m18: inst(price, d, 18),
      m24: inst(price, d, 24),
    })),
  );

// ตัวอย่าง 3B (ตารางผ่อนปกติ Samsung Z-Series ตามภาพต้นแบบ)
const S: [string, string, number, number[]][] = [
  ['Galaxy Z Fold 8 Ultra', '12/256', 69900, [3514, 3163, 2811]],
  ['Galaxy Z Fold 8 Ultra', '12/512', 77900, [3916, 3524, 3133]],
  ['Galaxy Z Fold 8 Ultra', '16/1TB', 93900, [4720, 4248, 3776]],
  ['Galaxy Z Fold 8', '12/256', 61900, [3112, 2801, 2490]],
  ['Galaxy Z Fold 8', '12/512', 69900, [3514, 3163, 2811]],
  ['Galaxy Z Fold 8', '16/1TB', 85900, [4318, 3886, 3455]],
  ['Galaxy Z Flip 8', '12/256', 42900, [2157, 1941, 1726]],
  ['Galaxy Z Flip 8', '12/512', 50900, [2559, 2303, 2047]],
];
import type { RowS } from './types';
export const sampleS = (): RowS[] =>
  S.flatMap(([model, storage, price, ms]) =>
    [0, 10, 20].map((d, i) => ({ id: uid(), model, storage, price, months: 24, downPct: d, monthly: ms[i] })),
  );
