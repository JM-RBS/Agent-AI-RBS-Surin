export type DeviceKind = 'samsung' | 'android' | 'iphone' | 'ipad';
export type Mode = 'table' | 'poster';
/** 3A โปรลดราคา+SDC · 3B ตารางผ่อนปกติ (มาตรฐาน) · 3C ตารางผ่อนมีโปร */
export type TableKind = '3A' | '3B' | '3C';
export type SizeKey = 'fb' | 'sq' | 'a4';
export type SetKind = 'promo' | 'sdc' | 'inst';

export interface RowA {
  id: string;
  category: string;
  model: string;
  code: string;
  normal: number | null;
  promo: number | null;
  sdc: number | null;
  period: string;
  gift?: string; // ของแถม (เฉพาะกลุ่มรีเทล — ยังไม่วาดลงภาพ)
}

/** 3B: ผ่อนปกติ หนึ่งแถว = หนึ่งระดับดาวน์ */
export interface RowS {
  id: string;
  model: string;
  storage: string;
  price: number | null;
  months: number | null;
  downPct: number | null;
  monthly: number | null;
}

/** 3C: ผ่อนมีโปร หนึ่งแถว = หนึ่งระดับดาวน์ แยกคอลัมน์ตามเดือน */
export interface RowB {
  id: string;
  model: string;
  storage: string;
  price: number | null;
  downPct: number | null;
  m12: number | null;
  m18: number | null;
  m24: number | null;
}

export interface TitleSet {
  headline: string;
  highlight: string;
  subline: string;
}

export interface Brand {
  id: string;
  name: string; // ชื่อไฟแนนซ์ที่แสดงเป็นตัวหนังสือ (เมื่อไม่มีโลโก้)
  logo: string | null; // โลโก้อัปโหลดแทนของเดิม (null = ใช้โลโก้จริงในโปรเจกต์)
  ribbon1: string;
  ribbon2: string;
  interestNote: string; // 3B: ข้อความเงื่อนไขดอกเบี้ยใต้แถบ
  legal: string; // 3B: ข้อความกฎหมายแถบล่าง
  titles: Record<SetKind, TitleSet>;
  badge: string;
  primary: string;
  accent: string;
  footer: string; // 3A: ท้ายแถบล่าง (เงื่อนไข)
  promoText: string;
  tagline: string; // 3C: คำโปรยใต้ชิปมุมขวา
  subLines: string; // 3C: 2 บรรทัดรองใต้แถบเอียง
  features: { t: string; s: string }[]; // 3C: กล่องจุดเด่น 4 ช่อง
  aisPackage: string; // 3C: ชื่อแพ็กเกจ AIS
  legalC: string; // 3C: หมายเหตุแถบล่าง (ใช้ **คำ** = ตัวหนาเหลือง)
}

export interface Shop {
  name: string;
  branch: string;
}

export interface Settings {
  mode: Mode;
  brandId: string;
  tableKind: TableKind;
  size: SizeKey;
  scale: 1 | 2;
  series: string; // 3B ป้ายซีรีส์มุมขวา
  ais: boolean;
  aisAmount: number;
  months: number[]; // 3C
  giftText: string;
  helpDown: string;
  giftSub: string;
  monthText: string;
  device: DeviceKind;
  only: 'both' | 'promo' | 'sdc';
  audience: 'dealer' | 'retail'; // 3A: เดือนในบรรทัดรอง เช่น ธันวาคม 2569
  shop: Shop;
}

export type Provider = 'gemini' | 'openai';

export interface Variant {
  id: string;
  storage: string;
  price: number | null;
  receive: number | null; // รับเครื่องเพียง X.-
  helpDown: number | null; // ช่วยดาวน์ X บ.
  monthly: number | null; // ผ่อน X/ด.
  downPct: number | null; // ดาวน์ X%
}

export interface Product {
  id: string;
  name: string; // ยี่ห้อ + รุ่น
  image: string | null; // dataURL (ตัดพื้นหลังแล้ว)
  variants: Variant[];
  // ตำแหน่งรูปในกรอบ (ลากปรับได้) หน่วยสัมพัทธ์
  imgX: number;
  imgY: number;
  imgScale: number;
}

export type PosterLayout = 'L1' | 'L2' | 'L3' | 'L4';
export type PosterStyle = 'pink' | 'purple' | 'sky' | 'red' | 'brand';
export type FeatureKey = 'downFrom' | 'months24' | 'idCard' | 'fast' | 'noGuarantor';

export interface PosterInstRow {
  id: string;
  model: string;
  price: number | null;
  m12: number | null;
  m18: number | null;
  m24: number | null;
}

export interface Poster {
  headline: string;
  subhead: string;
  period: string;
  products: Product[];
  features: FeatureKey[];
  downFromPct: number | null;
  ais: { on: boolean; text: string; amount: number | null };
  gift: { on: boolean; name: string; value: number | null; image: string | null };
  service: { on: boolean; items: string[] };
  instTable: { on: boolean; rows: PosterInstRow[] };
  note: string;
  layout: PosterLayout;
  style: PosterStyle;
  provider: Provider | '';
  bg: string | null; // dataURL พื้นหลังจาก AI
  bgPrompt: string;
  seed: number;
  productSource: 'upload' | 'ref' | 'ai';
}
