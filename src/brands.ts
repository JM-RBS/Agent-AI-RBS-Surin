import type { Brand } from './types';

const FOOTER = 'เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด';
const FEATS = [
  { t: 'ดาวน์เริ่มต้น', s: '25%' },
  { t: 'ผ่อนนานสูงสุด', s: '24 เดือน' },
  { t: 'อนุมัติไว', s: 'รู้ผลเร็ว' },
  { t: 'ใช้บัตรประชาชน', s: 'ใบเดียว' },
];
const LEGAL_C =
  '* ยอดผ่อนต่อเดือน (บาท) อัตราดอกเบี้ยเริ่มต้น **1%** พิจารณาจาก Credit Scoring ของผู้ยื่นเช่าซื้อ\nมีค่าดำเนินการ 300 บาท | ** เงื่อนไขเป็นไปตามที่บริษัทฯ กำหนด (ตัวอย่างข้อความ กรุณาแก้เป็นข้อความจริง)';
const INTEREST =
  'กู้เท่าที่จำเป็นและชำระคืนไหว อัตราดอกเบี้ยเป็นไปตามเงื่อนไขของผู้ให้บริการสินเชื่อ\nโปรดสอบถามรายละเอียดกับพนักงานก่อนตัดสินใจ';
const LEGAL =
  'บริการให้สินเชื่อและเงื่อนไขเป็นไปตามที่ผู้ให้บริการสินเชื่อกำหนด • ยอดผ่อนต่อเดือนเป็นเพียงการประมาณการเบื้องต้น ขึ้นอยู่กับการอนุมัติ • ราคาและเงื่อนไขอาจเปลี่ยนแปลงได้โดยไม่ต้องแจ้งให้ทราบล่วงหน้า • (ตัวอย่างข้อความ กรุณาแก้ไขเป็นข้อความทางกฎหมายจริงของแบรนด์ในหน้าตั้งค่า)';

const TITLES = {
  promo: { headline: 'โปรลดราคา Galaxy', highlight: 'Galaxy', subline: 'ราคาพิเศษ เดือน{month} · ผ่อนกับ {finance}' },
  sdc: { headline: 'ช่วยดาวน์ SDC', highlight: 'SDC', subline: 'ราคาพิเศษ เดือน{month} · ผ่อนกับ {finance}' },
  inst: { headline: 'ตารางผ่อนรายเดือน', highlight: 'ผ่อน', subline: 'เลือกเงินดาวน์ได้ตามสะดวก ผ่อน 12 / 18 / 24 เดือน' },
};

export const PRESET_BRANDS: Brand[] = [
  {
    id: 'samsung',
    name: 'Samsung Finance+',
    logo: null,
    ribbon1: 'ผ่อนได้',
    ribbon2: 'ใช้บัตรประชาชน',
    interestNote: INTEREST,
    legal: LEGAL,
    titles: TITLES,
    badge: 'Galaxy',
    primary: '#1d36d6',
    accent: '#e3202a',
    footer: FOOTER,
    promoText: '',
    tagline: '',
    subLines: 'ผ่อนสบาย ที่เติมรัก ทุกสาขาใกล้บ้าน',
    features: FEATS,
    aisPackage: 'MOC Super KHUM ย้ายค่าย Pack 1,399',
    legalC: LEGAL_C,
  },
  {
    id: 'rocketboost',
    name: 'RocketBoost',
    logo: null,
    ribbon1: 'เป็นเจ้าของ [สินค้า] ได้ง่ายๆ',
    ribbon2: 'ผ่อนสบาย เลือกรุ่นที่ใช่ ในแบบคุณ',
    interestNote: INTEREST,
    legal: LEGAL,
    titles: TITLES,
    badge: 'iPhone',
    primary: '#7c3aed',
    accent: '#e0245e',
    footer: FOOTER,
    promoText: '',
    tagline: 'อัปเกรดชีวิตไปกับเรา ✦',
    subLines: 'อนุมัติไวใน 3 นาที · ผ่อนเริ่มต้นหลักร้อย · ดอกเบี้ยเริ่มต้น 1%\nผ่อนสบาย ที่เติมรัก ทุกสาขาใกล้บ้าน',
    features: [
      { t: 'ใช้แค่', s: 'บัตรประชาชน' },
      { t: 'อนุมัติไว', s: 'ใน 3 นาที' },
      { t: 'ผ่อนเริ่มต้น', s: 'หลักร้อย' },
      { t: 'ผ่อนสบาย', s: 'ที่เติมรัก ทุกสาขา' },
    ],
    aisPackage: 'MOC Super KHUM ย้ายค่าย Pack 1,399',
    legalC: LEGAL_C,
  },
  {
    id: 'sg',
    name: 'SG Finance+',
    logo: null,
    ribbon1: 'ใช้บัตรประชาชน ก็ผ่อนได้',
    ribbon2: 'ผ่อนน้อยหลักร้อยต่อเดือน',
    interestNote: INTEREST,
    legal: LEGAL,
    titles: TITLES,
    badge: 'iPhone',
    primary: '#1f4e9c',
    accent: '#e8303a',
    footer: FOOTER,
    promoText: '',
    tagline: '',
    subLines: 'ผ่อนสบาย ที่เติมรัก ทุกสาขาใกล้บ้าน',
    features: FEATS,
    aisPackage: 'MOC Super KHUM ย้ายค่าย Pack 1,399',
    legalC: LEGAL_C,
  },
];

const KEY = 'ptm.brands.v3';

export function loadBrands(): Brand[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Brand[];
      return PRESET_BRANDS.map((p) => {
        const s = saved.find((b) => b.id === p.id);
        return s ? { ...p, ...s, titles: { ...p.titles, ...s.titles } } : p;
      });
    }
  } catch {
    /* ignore */
  }
  return PRESET_BRANDS;
}

export function saveBrands(brands: Brand[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(brands));
  } catch {
    /* quota (โลโก้ใหญ่เกิน) */
  }
}
