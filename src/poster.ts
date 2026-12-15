import type { FeatureKey, Poster, PosterStyle, Product, Variant } from './types';
import { parseNum } from './parse/numbers';
import { uid } from './util';

export const newVariant = (p: Partial<Variant> = {}): Variant => ({
  id: uid(), storage: '', price: null, receive: null, helpDown: null, monthly: null, downPct: null, ...p,
});
export const newProduct = (p: Partial<Product> = {}): Product => ({
  id: uid(), name: '', image: null, variants: [newVariant()], imgX: 0, imgY: 0, imgScale: 1, ...p,
});

export const FEATURES: { key: FeatureKey; label: (p: Poster) => string }[] = [
  { key: 'downFrom', label: (p) => `ดาวน์เริ่มต้น ${p.downFromPct ?? '…'}%` },
  { key: 'months24', label: () => 'ผ่อนนานสูงสุด 24 เดือน' },
  { key: 'idCard', label: () => 'ใช้แค่บัตรประชาชน' },
  { key: 'fast', label: () => 'อนุมัติไว' },
  { key: 'noGuarantor', label: () => 'ไม่ต้องมีคนค้ำ' },
];

export interface StyleDef {
  label: string;
  from: string;
  to: string;
  ink: string;
  accent: string;
  accent2: string;
  prompt: string;
}
export const STYLES: Record<PosterStyle, StyleDef> = {
  pink: { label: 'ชมพูสดใสวิบวับ', from: '#ff6fae', to: '#ffd0e6', ink: '#6d0a3c', accent: '#ff2d87', accent2: '#ffb703', prompt: 'vivid bright pink, glittery sparkles, soft bokeh, glossy and festive' },
  purple: { label: 'ม่วงพาสเทล', from: '#b9a2ff', to: '#f1e9ff', ink: '#35197f', accent: '#7c3aed', accent2: '#f59e0b', prompt: 'soft pastel purple and lavender, dreamy gradients, gentle light flares' },
  sky: { label: 'ฟ้าขาวสะอาด', from: '#a9dcff', to: '#ffffff', ink: '#0b3b6f', accent: '#1677ff', accent2: '#ff7a1a', prompt: 'clean sky blue and white, airy, minimal soft clouds, fresh and bright' },
  red: { label: 'แดงขาวพรีเมียม', from: '#a1081c', to: '#ffeef0', ink: '#4f0711', accent: '#d90429', accent2: '#1f2937', prompt: 'premium deep red and white, elegant luxurious gradient, subtle gold light streaks' },
  brand: { label: 'ใช้สีแบรนด์ไฟแนนซ์', from: '#cccccc', to: '#ffffff', ink: '#111827', accent: '#000000', accent2: '#f59e0b', prompt: 'brand-colored gradient background' },
};

export function defaultPoster(): Poster {
  return {
    headline: '', subhead: '', period: '',
    products: [newProduct()],
    features: [], downFromPct: null,
    ais: { on: false, text: 'ลูกค้า AIS ลดเงินดาวน์', amount: null },
    gift: { on: false, name: '', value: null, image: null },
    service: { on: false, items: [] },
    instTable: { on: false, rows: [] },
    note: '', layout: 'L1', style: 'pink', provider: '', bg: null, bgPrompt: '', seed: 1, productSource: 'upload',
  };
}

export function samplePoster(): Poster {
  return {
    ...defaultPoster(),
    headline: 'ดาวน์เริ่มต้น 10%',
    subhead: 'ผ่อนง่าย ใช้แค่บัตรประชาชน',
    period: 'ถึง 31 ธ.ค. 69',
    products: [
      newProduct({
        name: 'vivo V80 Lite',
        variants: [
          newVariant({ storage: '6/128', receive: 2000, downPct: 10 }),
          newVariant({ storage: '6/256', receive: 2200, downPct: 10 }),
        ],
      }),
    ],
    features: ['downFrom', 'months24', 'idCard', 'fast'],
    downFromPct: 10,
    ais: { on: true, text: 'ลูกค้า AIS ลดเงินดาวน์', amount: 2500 },
    gift: { on: true, name: 'Booster Pro', value: 3000, image: null },
    note: '* เงื่อนไขเป็นไปตามที่บริษัทกำหนด ตัวอย่างข้อมูลสำหรับทดสอบ',
    style: 'pink',
  };
}

/** ทำให้ JSON จาก Claude เป็น Poster ที่ใช้ได้ (เติมค่าที่ขาด, แปลงตัวเลข) */
export function normalizePoster(raw: any, base: Poster): Poster {
  const n = (v: unknown) => (v == null || v === '' ? null : parseNum(v));
  const out: Poster = { ...base };
  const str = (k: 'headline' | 'subhead' | 'period' | 'note') => {
    if (typeof raw?.[k] === 'string') out[k] = raw[k];
  };
  (['headline', 'subhead', 'period', 'note'] as const).forEach(str);
  if (Array.isArray(raw?.products)) {
    out.products = raw.products.map((p: any, i: number) => {
      const old = base.products.find((b) => b.name === p?.name) ?? base.products[i];
      return newProduct({
        name: String(p?.name ?? ''),
        image: old?.image ?? null, imgX: old?.imgX ?? 0, imgY: old?.imgY ?? 0, imgScale: old?.imgScale ?? 1,
        variants: (Array.isArray(p?.variants) && p.variants.length ? p.variants : [{}]).map((v: any) =>
          newVariant({ storage: String(v?.storage ?? ''), price: n(v?.price), receive: n(v?.receive), helpDown: n(v?.helpDown), monthly: n(v?.monthly), downPct: n(v?.downPct) }),
        ),
      });
    });
  }
  if (Array.isArray(raw?.features)) out.features = raw.features.filter((f: string) => FEATURES.some((x) => x.key === f));
  if ('downFromPct' in (raw ?? {})) out.downFromPct = n(raw.downFromPct);
  if (raw?.ais) out.ais = { on: !!raw.ais.on, text: String(raw.ais.text ?? base.ais.text), amount: n(raw.ais.amount) };
  if (raw?.gift) out.gift = { on: !!raw.gift.on, name: String(raw.gift.name ?? ''), value: n(raw.gift.value), image: base.gift.image };
  if (raw?.service) out.service = { on: !!raw.service.on, items: (raw.service.items ?? []).map(String) };
  if (raw?.instTable) {
    out.instTable = {
      on: !!raw.instTable.on,
      rows: (raw.instTable.rows ?? []).map((r: any) => ({ id: uid(), model: String(r.model ?? ''), price: n(r.price), m12: n(r.m12), m18: n(r.m18), m24: n(r.m24) })),
    };
  }
  if (['L1', 'L2', 'L3', 'L4'].includes(raw?.layout)) out.layout = raw.layout;
  if (raw?.style in STYLES) out.style = raw.style;
  return out;
}
