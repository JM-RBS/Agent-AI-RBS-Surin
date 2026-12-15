/** สร้างภาพ + ตรวจก่อนส่ง (ไม่ผูกกับ React) */
import type { Brand, Poster, RowA, RowB, RowS, Settings, SetKind, SizeKey } from './types';
import { builtinLogo, LOGO_KEY } from './logos';
import { ensureFonts, loadImage } from './render/kit';
import { drawPage } from './render/draw';
import { paginateA, PIXELS, shopLineOf, type Assets, type Env, type Options, type Page } from './render/layout';
import { paginateS } from './render/inst';
import { paginateC } from './render/inst3c';
import { drawPoster, type PosterEnv } from './render/poster';
import { newReport, withReport, type Report } from './render/report';
import { checkPoster, checkTable, expectedLogoKey, type Check } from './checks';

export const SIZE_LABEL: Record<SizeKey, string> = { fb: 'Facebook 4:5', sq: 'สี่เหลี่ยม 1:1', a4: 'A4' };
export const KIND_LABEL: Record<SetKind, string> = { promo: 'โปรลดราคา', sdc: 'ช่วยดาวน์ SDC', inst: 'ตารางผ่อน' };

export interface GenSet {
  key: string;
  label: string;
  kind: SetKind;
  env: Env;
  pages: Page[];
  reports: Report[];
  checks: Check[];
}
export interface GenPoster {
  env: PosterEnv;
  report: Report;
  checks: Check[];
}
export interface Gen {
  stamp: number;
  sig: string;
  sets: GenSet[];
  poster: GenPoster | null;
  aiSource: boolean;
}

export const optsOf = (s: Settings, brand: Brand, ais = s.ais): Options => ({
  ais,
  aisAmount: s.aisAmount,
  months: s.months.length ? s.months : [12, 18, 24],
  giftText: s.giftText,
  helpDown: s.helpDown,
  series: s.series,
  aisPackage: brand.aisPackage,
  shop: s.shop,
  giftSub: s.giftSub,
  monthText: s.monthText,
  device: s.device,
});

export async function loadAssets(brand: Brand, extras: string[], gift: string | null): Promise<Assets> {
  await ensureFonts();
  const key = LOGO_KEY[brand.id];
  const built = key ? builtinLogo(key) : { color: null, white: null };
  const custom = brand.logo ? await loadImage(brand.logo).catch(() => null) : null;
  const logo = custom ?? (built.color ? await loadImage(built.color).catch(() => null) : null);
  const logoWhite = custom ?? (built.white ? await loadImage(built.white).catch(() => null) : null);
  return {
    logo,
    logoWhite,
    logoKey: logo ? (custom ? 'custom' : key) : 'none',
    extras: (await Promise.all(extras.map((u) => loadImage(u).catch(() => null)))).filter(Boolean) as HTMLImageElement[],
    gift: gift ? await loadImage(gift).catch(() => null) : null,
  };
}

const DUMMY = () => document.createElement('canvas').getContext('2d')!;

function renderReports(pages: Page[], env: Env): Report[] {
  const c = document.createElement('canvas');
  return pages.map((p) => {
    const r = newReport();
    r.shopMissing = !shopLineOf(env.opts.shop);
    withReport(r, () => drawPage(c, p, env, 540));
    return r;
  });
}

export interface TableInput {
  settings: Settings;
  brand: Brand;
  rowsA: RowA[];
  rowsS: RowS[];
  rowsB: RowB[];
  extras: string[];
  gift: string | null;
}

export async function generateTable(inp: TableInput, both = false): Promise<GenSet[]> {
  const { settings: s, brand } = inp;
  const assets = await loadAssets(brand, inp.extras, inp.gift);
  const sc = DUMMY();
  const logoKeyExpected = expectedLogoKey(brand);
  const out: GenSet[] = [];
  const build = (key: string, label: string, kind: SetKind, opts: Options, pages: Page[]) => {
    if (!pages.length) return;
    const env: Env = { brand, size: s.size, opts, assets };
    const reports = renderReports(pages, env);
    const checks = checkTable({ kind: s.tableKind, pages, reports, brand, logoKeyExpected, selMonths: opts.months });
    out.push({ key, label, kind, env, pages, reports, checks });
  };
  if (s.tableKind === '3A') {
    const o = optsOf(s, brand, false);
    if (s.only !== 'sdc') build('promo', 'ชุดโปรลดราคา', 'promo', o, paginateA(inp.rowsA, 'promo', brand, s.size, o));
    if (s.only !== 'promo') build('sdc', 'ชุดช่วยดาวน์ SDC', 'sdc', o, paginateA(inp.rowsA, 'sdc', brand, s.size, o));
  } else if (s.tableKind === '3B') {
    const o = optsOf(s, brand, false);
    build('std', 'ตารางผ่อนปกติ', 'inst', o, paginateS(inp.rowsS, sc, brand, s.size, o));
  } else {
    const variants = both ? [false, true] : [s.ais];
    for (const ais of variants) {
      const o = optsOf(s, brand, ais);
      build(ais ? 'ais' : 'noais', ais ? 'แบบมี AIS' : 'แบบไม่มี AIS', 'inst', o, paginateC(inp.rowsB, sc, brand, s.size, o));
    }
  }
  return out;
}

export async function generatePoster(poster: Poster, brand: Brand, size: SizeKey, extras: string[], shop: Settings['shop']): Promise<GenPoster> {
  const assets = await loadAssets(brand, extras, poster.gift.image);
  const env: PosterEnv = {
    poster, brand, size, assets,
    bg: poster.bg ? await loadImage(poster.bg).catch(() => null) : null,
    products: await Promise.all(poster.products.map((p) => (p.image ? loadImage(p.image).catch(() => null) : Promise.resolve(null)))),
    shopLine: shopLineOf(shop),
  };
  const report = newReport();
  withReport(report, () => drawPoster(document.createElement('canvas'), env, 540));
  return { env, report, checks: checkPoster({ poster, report, brand }) };
}

export function renderTo(canvas: HTMLCanvasElement, page: Page, env: Env, pxW: number) {
  drawPage(canvas, page, env, pxW);
}

export const canvasBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('สร้างไฟล์ภาพไม่ได้'))), type, q));

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const pxWOf = (size: SizeKey, scale: number) => PIXELS[size].w * scale;
