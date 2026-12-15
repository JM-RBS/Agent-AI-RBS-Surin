import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import type { Brand, DeviceKind, Poster, RowA, RowB, RowS, Settings, SizeKey, TableKind } from './types';
import { PRESET_BRANDS, loadBrands, saveBrands } from './brands';
import { sampleA, sampleB, sampleS } from './sample';
import { newProduct, newVariant, FEATURES, STYLES, defaultPoster, normalizePoster, samplePoster } from './poster';
import { uid } from './util';
import { parseNum } from './parse/numbers';
import { AUDIENCE_LABEL, findMemo, memoRows, type Audience } from './parse/memo';
import {
  FIELDS, analyze, buildHeaders, colLabel, extractRows, guessMapping, parseDelimited, sheetsFromBuffer, sheetsFromCsvText,
  type Analysis, type Format, type Grid,
} from './parse/sheet';
import { ApiError, askClaude, estimateCost, extractJson, genImage, getStatus, loadConn, saveConn, type Block, type Conn, type Status } from './api';
import { bgPromptSystem, bgPromptUser, posterPrompt, tablePrompt } from './ai/prompts';
import { downscale, removeBg } from './ai/bgremove';
import { useJobLog } from './log';
import { deleteJob, listJobs, saveJob, type Job } from './history';
import { PIXELS, designH } from './render/layout';
import { drawPoster } from './render/poster';
import { rectsOf, type Check } from './checks';
import { canvasBlob, downloadBlob, generatePoster, generateTable, KIND_LABEL, SIZE_LABEL, type Gen, type GenSet } from './gen';
import { drawPage } from './render/draw';
import { BrandPicker, ChecksPanel, DataTable, Lightbox, LogPanel, NumInput, PagePreview, PosterPreview, TextInput } from './components';
import type { Rect } from './render/report';

const SKEY = 'ptm.settings.v2';
const monthNow = () => new Date().toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
const defaultSettings = (): Settings => ({
  mode: 'table', brandId: 'samsung', tableKind: '3A', size: 'fb', scale: 2, series: 'iPhone', ais: false, aisAmount: 7000,
  months: [12, 18, 24], giftText: '', helpDown: '', giftSub: '', monthText: monthNow(), device: 'samsung', audience: 'retail', only: 'both', shop: { name: '', branch: '' },
});
const load = <T,>(k: string, d: T): T => {
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') };
  } catch {
    return d;
  }
};
const loadArr = (k: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '[]');
  } catch {
    return [];
  }
};
const FMT: Record<TableKind, Format> = { '3A': 'A', '3B': 'S', '3C': 'B' };
const mkA = (): RowA => ({ id: uid(), category: '', model: '', code: '', normal: null, promo: null, sdc: null, period: '' });
const mkS = (): RowS => ({ id: uid(), model: '', storage: '', price: null, months: 24, downPct: null, monthly: null });
const mkB = (): RowB => ({ id: uid(), model: '', storage: '', price: null, downPct: null, m12: null, m18: null, m24: null });
const ASPECT: Record<SizeKey, string> = { fb: '4:5', sq: '1:1', a4: '3:4' };
const KINDS: { k: TableKind; label: string }[] = [
  { k: '3A', label: 'A · โปรลดราคา + ช่วยดาวน์ SDC' },
  { k: '3B', label: 'B · ตารางผ่อนปกติ (มาตรฐาน)' },
  { k: '3C', label: 'C · ตารางผ่อน iPhone/iPad 12-18-24 เดือน' },
];

const DEVICES: { id: DeviceKind; icon: string; title: string; desc: string }[] = [
  { id: 'samsung', icon: '🟦', title: 'Samsung', desc: 'Galaxy ทุกรุ่น · ไฟแนนซ์ Samsung Finance+ เท่านั้น' },
  { id: 'android', icon: '🤖', title: 'Android', desc: 'OPPO / vivo / อื่นๆ · ไฟแนนซ์ SG Finance+ หรือ RocketBoost' },
  { id: 'iphone', icon: '📱', title: 'iPhone', desc: 'ไฟแนนซ์ RocketBoost เท่านั้น' },
  { id: 'ipad', icon: '⬜', title: 'iPad', desc: 'ไฟแนนซ์ RocketBoost เท่านั้น' },
];
const DEVICE_NAME: Record<DeviceKind, string> = { samsung: 'Samsung', android: 'Android', iphone: 'iPhone', ipad: 'iPad' };
/** ไฟแนนซ์ที่ใช้ได้ของแต่ละกลุ่มสินค้า (ตัวแรก = ค่าเริ่มต้น) */
const FINANCE: Record<DeviceKind, string[]> = { samsung: ['samsung'], android: ['sg', 'rocketboost'], iphone: ['rocketboost'], ipad: ['rocketboost'] };
const readDataUrl = (f: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = () => rej(new Error('อ่านไฟล์ไม่ได้'));
  r.readAsDataURL(f);
});
const splitUrl = (u: string) => ({ mime: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1) });
const str = (v: unknown) => (v == null ? '' : String(v));
const num = (v: unknown) => (v == null || v === '' ? null : parseNum(v));

type SheetData = { name: string; grid: Grid; merges: import('xlsx').Range[] };
interface Imp { fileName: string; sheets: SheetData[]; sheet: number; analysis: Analysis }

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => load('ptm.settings.v2', defaultSettings()));
  const [brands, setBrands] = useState<Brand[]>(loadBrands);
  const [rowsA, setRowsA] = useState<RowA[]>(sampleA);
  const [rowsS, setRowsS] = useState<RowS[]>(sampleS);
  const [rowsB, setRowsB] = useState<RowB[]>(sampleB);
  const [poster, setPoster] = useState<Poster>(samplePoster);
  const [extras, setExtras] = useState<string[]>(() => loadArr('ptm.extras.v1'));
  const [giftImg, setGiftImg] = useState<string | null>(null);
  const [conn, setConn] = useState<Conn>(loadConn);
  const [status, setStatus] = useState<Status | null>(null);
  const [showConn, setShowConn] = useState(false);
  const [imp, setImp] = useState<Imp | null>(null);
  const [memo, setMemo] = useState<{ fileName: string; grid: Grid } | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const [view, setView] = useState<'home' | 'data' | 'check' | 'settings' | 'make'>('home');
  const [gen, setGen] = useState<Gen | null>(null);
  const [aiSource, setAiSource] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState('');
  const [cmd, setCmd] = useState('');
  const [cmdFiles, setCmdFiles] = useState<File[]>([]);
  const [cmdHist, setCmdHist] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [lb, setLb] = useState<{ set: number; page: number } | null>(null);
  const [hl, setHl] = useState<{ set: string; items: { page: number; rect: Rect | null }[] } | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dupBrand, setDupBrand] = useState('');
  const [dupAis, setDupAis] = useState('');
  const log = useJobLog();
  const fileRef = useRef<HTMLInputElement>(null);
  const cmdFileRef = useRef<HTMLInputElement>(null);

  const brand = brands.find((b) => b.id === settings.brandId) ?? brands[0];
  const { mode, tableKind, size } = settings;
  const setS = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));
  const setBrand = (p: Partial<Brand>) => setBrands((bs) => bs.map((b) => (b.id === brand.id ? { ...b, ...p } : b)));
  const hasKey = { claude: !!status?.claude, gemini: !!status?.gemini, openai: !!status?.openai };

  useEffect(() => saveBrands(brands), [brands]);
  useEffect(() => localStorage.setItem(SKEY, JSON.stringify(settings)), [settings]);
  useEffect(() => { try { localStorage.setItem('ptm.extras.v1', JSON.stringify(extras)); } catch { /* เต็ม */ } }, [extras]);
  const refreshStatus = useCallback(async () => {
    try { setStatus(await getStatus()); } catch { setStatus(null); }
  }, []);
  useEffect(() => { void refreshStatus(); void listJobs().then(setJobs).catch(() => undefined); }, [refreshStatus]);

  /* ---------- ลายเซ็นข้อมูล (ไว้ตรวจว่าข้อมูลเปลี่ยนหลังสร้าง) ---------- */
  const sig = useMemo(() => {
    if (mode === 'table') {
      return JSON.stringify([settings, brand, tableKind === '3A' ? rowsA : tableKind === '3B' ? rowsS : rowsB, extras.length, giftImg?.length ?? 0]);
    }
    const slim = { ...poster, bg: null, products: poster.products.map((p) => ({ ...p, image: p.image?.length ?? 0, imgX: 0, imgY: 0, imgScale: 0 })), gift: { ...poster.gift, image: poster.gift.image?.length ?? 0 } };
    return JSON.stringify([slim, brand, size, settings.shop, extras.length]);
  }, [mode, settings, brand, tableKind, rowsA, rowsS, rowsB, extras, giftImg, poster, size]);
  const stale = !!gen && gen.sig !== sig;
  const allChecks: Check[] = gen ? [...gen.sets.flatMap((s) => s.checks), ...(gen.poster?.checks ?? [])] : [];
  const failed = allChecks.filter((c) => !c.ok && !c.warn);
  const locked = stale || (failed.length > 0 && !confirmed);
  const badIds = useMemo(() => new Set(allChecks.flatMap((c) => c.issues.map((i) => i.id).filter(Boolean) as string[])), [gen]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- นำเข้าข้อมูล ---------- */
  const setRowsFor = (k: TableKind, rows: unknown[]) => {
    if (k === '3A') setRowsA(rows as RowA[]);
    else if (k === '3B') setRowsS(rows as RowS[]);
    else setRowsB(rows as RowB[]);
  };
  const applyImport = (sheets: SheetData[], idx: number, fileName: string, analysisIn?: Analysis) => {
    const fm = FMT[tableKind];
    const s = sheets[idx];
    const analysis = analysisIn ?? analyze(s.grid, s.merges, fm);
    const rows = extractRows(s.grid, s.merges, analysis.headerRow, analysis.mapping, fm);
    setImp({ fileName, sheets, sheet: idx, analysis });
    setRowsFor(tableKind, rows);
    setAiSource(false);
    setMsg(rows.length ? { type: 'ok', text: `นำเข้า ${rows.length} แถวจาก ${fileName} — โปรดตรวจข้อมูลในตารางก่อนสร้างภาพ` } : { type: 'warn', text: 'อ่านไฟล์ได้ แต่ไม่พบแถวข้อมูล — ลองเปลี่ยนแถวหัวตารางหรือการจับคู่คอลัมน์' });
  };

  const sheetText = (sh: SheetData) => sh.grid.slice(0, 160).map((r) => r.map((c) => str(c)).join('\t')).join('\n');

  const applyMemo = (m: { fileName: string; grid: Grid }, aud: Audience) => {
    const r = memoRows(m.grid, aud);
    if (!r) return;
    setRowsA(r.rows);
    setAiSource(false);
    const withPromo = r.rows.filter((x) => x.promo != null).length;
    setMsg({
      type: 'ok',
      text: `อ่านเมโมโปรโมชั่น ${m.fileName.replace(/^[0-9a-f]{8}-/, '')} → ${r.rows.length} รุ่น (มีราคาโปร ${withPromo} รุ่น) สำหรับ ${AUDIENCE_LABEL[aud]} · ตัดแถว: ห้ามใช้กับ JM/เฉพาะ Brand Shop ${aud === 'dealer' ? r.skipped.dealerOnly : 0}, มีเงื่อนไขเฉพาะ (เช่น เปิดเบอร์) ${r.skipped.conditional}, ยกเลิก ${r.skipped.cancelled} — โปรดตรวจก่อนสร้างภาพ`,
    });
    if (r.brand) {
      const ti = (k: 'promo' | 'sdc') => ({ ...brand.titles[k], headline: `${k === 'promo' ? 'โปรลดราคา' : 'ช่วยดาวน์ SDC'} ${r.brand}`, highlight: r.brand });
      setBrand({ titles: { ...brand.titles, promo: ti('promo'), sdc: ti('sdc') }, badge: r.brand });
    }
  };

  const onDataFile = async (file: File) => {
    setMsg(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    try {
      if (['xlsx', 'xls', 'xlsm'].includes(ext)) {
        const sheets = sheetsFromBuffer(await file.arrayBuffer());
        const ms = sheets.find((sh) => findMemo(sh.grid));
        if (ms) {
          const m = { fileName: file.name, grid: ms.grid };
          setMemo(m);
          setImp(null);
          setS({ tableKind: '3A' });
          applyMemo(m, settings.audience);
          setView('check');
          return;
        }
        setMemo(null);
        const best = Math.max(0, sheets.findIndex((s) => s.grid.some((r) => r.some((c) => /^(model|รุ่น)/i.test(str(c).trim())))));
        applyImport(sheets, best, file.name);
        setView('check');
      } else if (['csv', 'txt', 'tsv'].includes(ext)) { applyImport(sheetsFromCsvText(await file.text()), 0, file.name); setView('check'); }
      else if (file.type.startsWith('image/')) await runCommand('อ่านตารางจากรูปนี้ แล้วใส่ลงในตารางข้อมูลทั้งหมด (แทนที่ของเดิม)', [file]);
      else setMsg({ type: 'err', text: 'ไม่รองรับไฟล์ชนิดนี้ (รองรับ .xlsx .xls .csv .jpg .png)' });
    } catch (e) {
      setMsg({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const changeHeader = (row: number) => {
    if (!imp) return;
    const sh = imp.sheets[imp.sheet];
    const headers = buildHeaders(sh.grid, sh.merges, row);
    applyImport(imp.sheets, imp.sheet, imp.fileName, { headerRow: row, headers, mapping: guessMapping(headers, FMT[tableKind]) });
  };
  const useSample = () => {
    if (mode === 'poster') setPoster(samplePoster());
    else if (tableKind === '3A') setRowsA(sampleA());
    else if (tableKind === '3B') setRowsS(sampleS());
    else setRowsB(sampleB());
    setImp(null);
    setAiSource(false);
    setMsg({ type: 'ok', text: 'โหลดข้อมูลตัวอย่างแล้ว' });
  };

  /* ---------- ช่องสั่งงาน (Claude) ---------- */
  const applyAi = (raw: any) => {
    const st = raw?.settings ?? {};
    const patch: Partial<Settings> = {};
    if (st.brand && brands.some((b) => b.id === st.brand)) patch.brandId = st.brand;
    if (['fb', 'sq', 'a4'].includes(st.size)) patch.size = st.size;
    if (typeof st.series === 'string') patch.series = st.series;
    if (typeof st.ais === 'boolean') patch.ais = st.ais;
    if (num(st.aisAmount) != null) patch.aisAmount = num(st.aisAmount)!;
    if (Array.isArray(st.months) && st.months.length) patch.months = st.months.map(Number).filter((m: number) => [12, 18, 24].includes(m));
    if (typeof st.giftText === 'string') patch.giftText = st.giftText;
    if (typeof st.helpDown === 'string') patch.helpDown = st.helpDown;
    if (Object.keys(patch).length) setS(patch);
    if (mode === 'poster') {
      if (raw?.poster) setPoster((p) => normalizePoster(raw.poster, p));
    } else if (Array.isArray(raw?.rows) && raw.rowsMode !== 'none') {
      const mapRow = (r: any) =>
        tableKind === '3A' ? { id: uid(), category: str(r.category), model: str(r.model), code: str(r.code), normal: num(r.normal), promo: num(r.promo), sdc: num(r.sdc), period: str(r.period) }
        : tableKind === '3B' ? { id: uid(), model: str(r.model), storage: str(r.storage), price: num(r.price), months: num(r.months) ?? 24, downPct: num(r.downPct), monthly: num(r.monthly) }
        : { id: uid(), model: str(r.model), storage: str(r.storage), price: num(r.price), downPct: num(r.downPct), m12: num(r.m12), m18: num(r.m18), m24: num(r.m24) };
      const rows = raw.rows.map(mapRow);
      const cur = tableKind === '3A' ? rowsA : tableKind === '3B' ? rowsS : rowsB;
      setRowsFor(tableKind, raw.rowsMode === 'append' ? [...cur, ...rows] : rows);
    }
    setAiSource(true);
    setImp(null);
  };

  const runCommand = async (text: string, files: File[]) => {
    const id = log.begin('ส่งคำสั่งให้ Claude');
    setBusy('ai');
    try {
      if (!text.trim() && !files.length) throw new ApiError('ยังไม่ได้พิมพ์คำสั่ง', 'พิมพ์เป็นภาษาไทยธรรมดา เช่น "ตารางผ่อน iPhone 15 128GB 30,000 ดาวน์ 20%"');
      const blocks: Block[] = [{ type: 'text', text: text || 'อ่านข้อมูลจากไฟล์แนบ' }];
      for (const f of files) {
        const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
        if (f.type.startsWith('image/')) {
          const u = await downscale(f, 1800, 'image/jpeg');
          const s = splitUrl(u);
          blocks.push({ type: 'image', source: { type: 'base64', media_type: s.mime, data: s.data } });
        } else if (['xlsx', 'xls', 'xlsm'].includes(ext)) {
          const sh = sheetsFromBuffer(await f.arrayBuffer())[0];
          blocks.push({ type: 'text', text: `ไฟล์ ${f.name}:\n${sheetText(sh)}` });
        } else blocks.push({ type: 'text', text: `ไฟล์ ${f.name}:\n${(await f.text()).slice(0, 30000)}` });
      }
      const cur = mode === 'poster' ? poster : {
        brand: settings.brandId, series: settings.series, ais: settings.ais, aisAmount: settings.aisAmount, months: settings.months, giftText: settings.giftText, helpDown: settings.helpDown,
        rows: (tableKind === '3A' ? rowsA : tableKind === '3B' ? rowsS : rowsB).slice(0, 80).map(({ id: _i, ...r }) => r),
      };
      const system = mode === 'poster' ? posterPrompt(poster) : tablePrompt(tableKind, cur);
      const reply = await askClaude(system, blocks, cmdHist.slice(-6));
      const raw = extractJson<any>(reply);
      applyAi(raw);
      setCmdHist((h) => [...h, { role: 'user' as const, content: text }, { role: 'assistant' as const, content: reply.slice(0, 4000) }].slice(-8));
      const blank: string[] = raw.blank ?? [];
      const notes: string[] = raw.notes ?? [];
      log.done(id, `Claude กรอกฟอร์มแล้ว${blank.length ? ` · เว้นว่าง: ${blank.join(', ')}` : ''}${notes.length ? ` · ${notes.join(' / ')}` : ''}`);
      setMsg({ type: 'warn', text: 'กรอกฟอร์มให้แล้ว — ตัวเลขมาจาก AI ตรวจกับต้นฉบับก่อนใช้ แล้วแก้ในฟอร์มก่อนกดสร้างภาพ' });
      setCmd('');
      setCmdFiles([]);
    } catch (e) {
      const er = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e));
      log.fail(id, er.message, er.hint);
      setMsg({ type: 'err', text: `${er.message}${er.hint ? ` — ${er.hint}` : ''}` });
    } finally {
      setBusy('');
    }
  };

  /* ---------- สร้างภาพ ---------- */
  const saveHistory = async (g: Gen, thumb: string) => {
    try {
      await saveJob({
        id: uid(), createdAt: Date.now(), title: `${mode === 'poster' ? 'โปสเตอร์' : `ตาราง ${tableKind}`} · ${brand.name} · ${SIZE_LABEL[size]}`,
        state: { settings, rowsA, rowsS, rowsB, poster: { ...poster, bg: poster.bg }, giftImg, aiSource }, thumbs: thumb ? [thumb] : [], log: log.asText() + `\n(สร้างเมื่อ ${new Date(g.stamp).toLocaleString('th-TH')})`,
      });
      setJobs(await listJobs());
    } catch { /* เบราว์เซอร์ไม่อนุญาต IndexedDB */ }
  };

  const generate = async (both = false) => {
    setBusy('gen');
    setConfirmed(false);
    setHl(null);
    log.clear();
    const s1 = log.begin('ตรวจข้อมูลและโหลดฟอนต์/โลโก้');
    try {
      let g: Gen;
      if (mode === 'poster') {
        log.done(s1);
        const s2 = log.begin('วาดโปสเตอร์ (ตัวหนังสือ/ตัวเลข/โลโก้วาดด้วยโค้ด)');
        const gp = await generatePoster(poster, brand, size, extras, settings.shop);
        log.done(s2);
        g = { stamp: Date.now(), sig, sets: [], poster: gp, aiSource };
      } else {
        log.done(s1);
        const s2 = log.begin('จัดหน้าและวาดภาพ');
        const sets = await generateTable({ settings, brand, rowsA, rowsS, rowsB, extras, gift: giftImg }, both);
        if (!sets.length || sets.every((x) => !x.pages.length)) throw new ApiError('ไม่มีข้อมูลให้สร้างภาพ', 'ใส่ข้อมูลในตารางอย่างน้อย 1 แถว (โปรลดราคาต้องมีราคาปกติและราคาโปร / SDC ต้องมีตัวเลข SDC)');
        log.done(s2, `ได้ ${sets.reduce((a, x) => a + x.pages.length, 0)} หน้า`);
        g = { stamp: Date.now(), sig, sets, poster: null, aiSource };
      }
      const s3 = log.begin('ตรวจก่อนส่ง');
      const bad = [...g.sets.flatMap((x) => x.checks), ...(g.poster?.checks ?? [])].filter((c) => !c.ok && !c.warn);
      if (bad.length) log.fail(s3, `ไม่ผ่าน ${bad.length} ข้อ: ${bad.map((c) => c.label).join(' / ')}`, 'แก้ข้อมูลหรือกด “ยืนยันว่าถูกต้อง” หากแน่ใจ');
      else log.done(s3, 'ผ่านทุกข้อ');
      setGen(g);
      const c = document.createElement('canvas');
      if (g.sets[0]) drawPage(c, g.sets[0].pages[0], g.sets[0].env, 220);
      else if (g.poster) drawPoster(c, g.poster.env, 220);
      void saveHistory(g, c.toDataURL('image/jpeg', 0.7));
    } catch (e) {
      const er = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e));
      log.fail(s1, er.message, er.hint);
      setMsg({ type: 'err', text: `${er.message}${er.hint ? ` — ${er.hint}` : ''}` });
    } finally {
      setBusy('');
    }
  };

  const focusCheck = (setKey: string, c: Check) => {
    setHl({ set: setKey, items: rectsOf(gen?.sets.find((s) => s.key === setKey)?.reports ?? (gen?.poster ? [gen.poster.report] : []), c.issues) });
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
  };

  /* ---------- ดาวน์โหลด ---------- */
  const pxW = PIXELS[size].w * settings.scale;
  const baseName = (extra: string) => `${brand.name.replace(/[^A-Za-z0-9]+/g, '-')}_${extra}_${size}`;
  const withBusy = async (label: string, fn: () => Promise<void>) => {
    const id = log.begin(label);
    setBusy('dl');
    try { await fn(); log.done(id); } catch (e) { log.fail(id, e instanceof Error ? e.message : String(e)); } finally { setBusy(''); }
  };
  const canvasOf = (set: GenSet, i: number, w: number) => {
    const c = document.createElement('canvas');
    drawPage(c, set.pages[i], set.env, w);
    return c;
  };
  const posterCanvas = (w: number) => {
    const c = document.createElement('canvas');
    drawPoster(c, gen!.poster!.env, w);
    return c;
  };
  const dlPng = (set: GenSet, i: number) => withBusy('สร้างไฟล์ PNG', async () => downloadBlob(await canvasBlob(canvasOf(set, i, pxW)), `${baseName(`${set.key}_p${i + 1}`)}.png`));
  const dlZip = () => withBusy('สร้าง ZIP', async () => {
    const zip = new JSZip();
    if (gen?.poster) zip.file(`${baseName('poster')}.png`, await canvasBlob(posterCanvas(pxW)));
    for (const s of gen?.sets ?? []) for (let i = 0; i < s.pages.length; i++) zip.file(`${baseName(`${s.key}_p${i + 1}`)}.png`, await canvasBlob(canvasOf(s, i, pxW)));
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `${baseName('all')}.zip`);
  });
  const dlPdf = () => withBusy('สร้าง PDF A4', async () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    let first = true;
    const add = (c: HTMLCanvasElement) => {
      if (!first) pdf.addPage('a4', 'portrait');
      first = false;
      pdf.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    };
    if (gen?.poster) add(posterCanvas(PIXELS.a4.w));
    for (const s of gen?.sets ?? []) for (let i = 0; i < s.pages.length; i++) add(canvasOf(s, i, PIXELS.a4.w));
    downloadBlob(pdf.output('blob'), `${baseName('all')}.pdf`);
  });

  /* ---------- โปสเตอร์ ---------- */
  const setP = (p: Partial<Poster>) => setPoster((x) => ({ ...x, ...p }));
  const refreshVisual = (p: Poster) => {
    setPoster(p);
    if (gen?.poster) void generatePoster(p, brand, size, extras, settings.shop).then((gp) => setGen((g) => (g ? { ...g, poster: { ...gp, checks: g.poster?.checks ?? gp.checks } } : g)));
  };
  const providerOk = poster.provider === 'gemini' ? hasKey.gemini : poster.provider === 'openai' ? hasKey.openai : false;
  const makeBg = async (randomize: boolean) => {
    const p = randomize ? { ...poster, seed: Math.floor(Math.random() * 1e6) } : poster;
    if (!p.provider || !providerOk) { setMsg({ type: 'err', text: 'เลือกผู้ให้บริการสร้างภาพที่มีคีย์ก่อน (ตั้งคีย์ใน Google Apps Script ที่ปุ่ม ⚙)' }); return; }
    setBusy('bg');
    const s1 = log.begin('Claude เขียนพรอมต์พื้นหลัง');
    try {
      const prompt = await askClaude(bgPromptSystem, [{ type: 'text', text: bgPromptUser(p, ASPECT[size], `${brand.primary}, ${brand.accent}`) }], [], 700);
      log.done(s1, prompt.slice(0, 160));
      const s2 = log.begin(`สร้างพื้นหลังด้วย ${p.provider === 'gemini' ? 'Gemini' : 'OpenAI'} (ราว 15–60 วินาที)`);
      log.progress(s2, 0.3);
      const ref = p.productSource === 'ref' && p.products[0]?.image ? splitUrl(p.products[0].image) : undefined;
      const r = await genImage(p.provider, prompt, ASPECT[size], ref);
      log.done(s2, 'ได้พื้นหลังแล้ว');
      refreshVisual({ ...p, bg: `data:${r.mime};base64,${r.image}`, bgPrompt: prompt });
    } catch (e) {
      const er = e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : String(e));
      const cur = log.steps.at(-1);
      if (cur) log.fail(cur.id, er.message, er.hint);
      setMsg({ type: 'err', text: `${er.message}${er.hint ? ` — ${er.hint}` : ''}` });
    } finally { setBusy(''); }
  };
  const updProd = (id: string, patch: Partial<Poster['products'][0]>) => setP({ products: poster.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const updVar = (pid: string, vid: string, patch: Partial<ReturnType<typeof newVariant>>) =>
    setP({ products: poster.products.map((p) => (p.id === pid ? { ...p, variants: p.variants.map((v) => (v.id === vid ? { ...v, ...patch } : v)) } : p)) });
  const onProductFile = async (id: string, f: File | undefined, cut: boolean) => {
    if (!f) return;
    setBusy('cut');
    const s = log.begin(cut ? 'ตัดพื้นหลังรูปเครื่องในเบราว์เซอร์ (ครั้งแรกต้องโหลดโมเดล)' : 'ใส่รูปเครื่อง');
    try {
      const small = await downscale(f, 1600);
      const blob = await (await fetch(small)).blob();
      const url = cut ? await removeBg(blob, (p) => log.progress(s, p)) : small;
      updProd(id, { image: url });
      log.done(s);
    } catch (e) { log.fail(s, e instanceof Error ? e.message : String(e), 'ถ้าตัดพื้นหลังไม่ได้ ลองอัปโหลดรูปที่ตัดพื้นหลังแล้ว'); } finally { setBusy(''); }
  };

  /* ---------- ประวัติ ---------- */
  const openJob = (j: Job, o?: { brandId?: string; ais?: boolean }) => {
    const st = j.state as any;
    setSettings({ ...defaultSettings(), ...st.settings, ...(o?.brandId ? { brandId: o.brandId } : {}), ...(o?.ais != null ? { ais: o.ais } : {}) });
    setRowsA(st.rowsA ?? []); setRowsS(st.rowsS ?? []); setRowsB(st.rowsB ?? []); setPoster(st.poster ?? defaultPoster()); setGiftImg(st.giftImg ?? null);
    setAiSource(!!st.aiSource); setGen(null); setMsg({ type: 'ok', text: `เปิดงาน “${j.title}” แล้ว กดสร้างภาพใหม่เพื่อดูผล` });
  };
  const onLogos = async (fs: FileList | null) => {
    if (!fs) return;
    const urls = await Promise.all([...fs].map(async (f) => downscale(f, 600)));
    setExtras((x) => [...x, ...urls].slice(0, 4));
  };
  const onBrandLogo = async (f?: File) => { if (f) setBrand({ logo: await readDataUrl(f) }); };

  const est = poster.provider ? estimateCost(poster.provider, 1) : null;
  const hasOutput = !!gen && (gen.sets.length > 0 || !!gen.poster);
  const pageCount = gen?.sets.reduce((a, s) => a + s.pages.length, 0) ?? 0;

  const audienceUI = tableKind === '3A' && (
              <div className="field" style={{ marginBottom: 12 }}>
                <label>ทำโปรสำหรับ {memo ? '' : '(ใช้กับไฟล์เมโมโปรโมชั่น Jaymart)'}</label>
                <div className="seg">{(['dealer', 'retail'] as Audience[]).map((a) => <button key={a} className={settings.audience === a ? 'on' : ''} onClick={() => { setS({ audience: a }); if (memo) applyMemo(memo, a); }}>{AUDIENCE_LABEL[a]}</button>)}</div>
                <span className="hint">ดีลเลอร์/JM Network: ตัดแถวที่ “JM Network ห้ามใช้” และ “เฉพาะ Brand Shop”, ไม่แถม Premium · รีเทล/หน้าร้าน: รวมทุกแถวที่ไม่มีเงื่อนไขเฉพาะ และแสดงของแถมในตาราง</span>
              </div>
  );

  const [wiz, setWiz] = useState<{ device: DeviceKind | null; kind: 'sale' | 'inst' | null }>({ device: null, kind: null });
  const startPoster = () => {
    setGen(null); setImp(null); setMemo(null); setHl(null); setMsg(null);
    setS({ mode: 'poster', size: 'fb' });
    setView('data');
  };
  /** เริ่มงาน: ลดราคา (ไม่ถามไฟแนนซ์) หรือ ผ่อน (ถามไฟแนนซ์ก่อน) */
  const startTask = (device: DeviceKind, kind: 'sale' | 'inst', finance?: string) => {
    setGen(null); setImp(null); setMemo(null); setHl(null); setMsg(null);
    const fin = finance ?? FINANCE[device][0];
    const label = device === 'android' ? 'Android' : DEVICE_NAME[device];
    const badge = device === 'samsung' ? 'Galaxy' : label;
    setBrands((bs) => bs.map((b) => (b.id === fin ? { ...b, badge, titles: { ...b.titles, promo: { ...b.titles.promo, headline: `โปรลดราคา ${badge}`, highlight: badge }, sdc: { ...b.titles.sdc, headline: 'ช่วยดาวน์ SDC', highlight: 'SDC' } } } : b)));
    const base: Partial<Settings> = { mode: 'table', device, brandId: fin, series: badge };
    if (kind === 'sale') setS({ ...base, tableKind: '3A', only: 'both', size: 'fb' });
    else if (device === 'iphone' || device === 'ipad') setS({ ...base, tableKind: '3C', size: 'a4' });
    else setS({ ...base, tableKind: '3B', size: 'fb', series: '' });
    setView('data');
  };
  const taskName = mode === 'poster' ? 'โปสเตอร์โปรโมชัน' : `${DEVICE_NAME[settings.device]} · ${tableKind === '3A' ? 'ลดราคา' : `ผ่อน (${brand.name})`}`;
  const steps: { id: typeof view; label: string }[] = mode === 'poster'
    ? [{ id: 'data', label: 'ข้อมูล' }, { id: 'settings', label: 'ตั้งค่า' }, { id: 'make', label: 'สร้างภาพ & ดาวน์โหลด' }]
    : [{ id: 'data', label: 'อัปโหลด' }, { id: 'check', label: 'ตรวจข้อมูล' }, { id: 'settings', label: 'ตั้งค่า' }, { id: 'make', label: 'สร้างภาพ & ดาวน์โหลด' }];
  const nextView = steps[Math.min(steps.length - 1, steps.findIndex((x) => x.id === view) + 1)].id;

  /* ---------- UI ---------- */
  return (
    <div className="app">
      <header className="top">
        <div className="brandbar">
          <button className="logo" onClick={() => { setWiz({ device: null, kind: null }); setView('home'); }} title="กลับหน้าหลัก"><span className="cap"><i>Jaymart</i><b>MOBILE</b><u /><em>เครื่องมือทำภาพโปร</em></span></button>
          <div className="btns">
            {view !== 'home' && <button className="btn sm ghost" onClick={() => { setWiz({ device: null, kind: null }); setView('home'); }}>← หน้าหลัก</button>}
            <button className="btn sm ghost" onClick={() => setShowConn(true)} title="ตั้งค่าตัวกลาง AI">⚙ AI {status ? <span className={`dot ${status.claude ? 'g' : ''}`} /> : <span className="dot" />}</button>
          </div>
        </div>
      </header>

      {view === 'home' && (
        <section className="home">
          <h1>ทำโปรแบรนด์อะไร?</h1>
          <p className="sub">{!wiz.device ? 'ขั้น 1: เลือกแบรนด์สินค้า' : !wiz.kind ? `ขั้น 2: ${DEVICE_NAME[wiz.device]} — จะทำอะไร?` : `ขั้น 3: เลือกไฟแนนซ์ของ ${DEVICE_NAME[wiz.device]}`}</p>
          {!wiz.device && (
            <>
              <div className="tiles">
                {DEVICES.map((d) => (
                  <button key={d.id} className="tile" onClick={() => setWiz({ device: d.id, kind: null })}><span className="ti">{d.icon}</span><b>{d.title}</b><span>{d.desc}</span></button>
                ))}
              </div>
              <button className="btn ghost" onClick={startPoster}>🖼 หรือทำโปสเตอร์โปรโมชัน (พื้นหลังจาก AI)</button>
            </>
          )}
          {wiz.device && !wiz.kind && (
            <>
              <div className="tiles">
                <button className="tile" onClick={() => startTask(wiz.device!, 'sale')}><span className="ti">🏷</span><b>ลดราคา</b><span>ราคาปกติ vs ราคาโปร + ช่วยดาวน์ SDC</span><em>ได้ภาพโพสต์ Facebook 4:5</em></button>
                <button className="tile" onClick={() => setWiz({ ...wiz, kind: 'inst' })}><span className="ti">📋</span><b>ผ่อน</b><span>{wiz.device === 'iphone' || wiz.device === 'ipad' ? 'ตารางผ่อน 12/18/24 เดือน (มี/ไม่มีโปร AIS)' : 'ตารางผ่อนรายเดือนมาตรฐาน'}</span><em>จะถามไฟแนนซ์ต่อ</em></button>
              </div>
              <button className="btn ghost" onClick={() => setWiz({ device: null, kind: null })}>← เปลี่ยนแบรนด์</button>
            </>
          )}
          {wiz.device && wiz.kind === 'inst' && (
            <>
              <div className="tiles">
                {FINANCE[wiz.device].map((id) => {
                  const b = brands.find((x) => x.id === id)!;
                  return <button key={id} className="tile" onClick={() => startTask(wiz.device!, 'inst', id)}><span className="ti"><i className="sw" style={{ background: b.primary }} /><i className="sw" style={{ background: b.accent }} /></span><b>{b.name}</b><span>{FINANCE[wiz.device!].length === 1 ? `${DEVICE_NAME[wiz.device!]} ใช้ไฟแนนซ์นี้เท่านั้น` : 'เลือกไฟแนนซ์นี้'}</span></button>;
                })}
              </div>
              <button className="btn ghost" onClick={() => setWiz({ ...wiz, kind: null })}>← ย้อนกลับ</button>
            </>
          )}
        </section>
      )}

      {view !== 'home' && (
        <>
          <div className="taskname">{taskName}</div>
          <nav className="stepper">
            {steps.map((s, i) => <button key={s.id} className={view === s.id ? 'on' : ''} onClick={() => setView(s.id)}><i>{i + 1}</i><span>{s.label}</span></button>)}
          </nav>
        </>
      )}

      {view === 'data' && (
        <>
      <section className="card cmd">
        <h2>✨ สั่งงานด้วยข้อความ <small>พิมพ์เป็นภาษาไทย แล้ว Claude กรอกฟอร์มให้ — ตรวจและแก้ได้ก่อนสร้างภาพ</small></h2>
        <textarea
          value={cmd}
          placeholder={mode === 'poster' ? 'เช่น โปสเตอร์ vivo V80 Lite 6/128 รับเครื่อง 2,000 สีม่วง' : 'เช่น ตารางผ่อน iPhone 15 128GB ราคา 30,000 ดาวน์ 20% แบบมี AIS · หรือแก้: เพิ่มรุ่น 8/256 ราคา 1,500'}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void runCommand(cmd, cmdFiles); }}
        />
        <div className="chips">{cmdFiles.map((f, i) => <span className="chip" key={i}>{f.name} <a onClick={() => setCmdFiles(cmdFiles.filter((_, k) => k !== i))} style={{ cursor: 'pointer' }}>×</a></span>)}</div>
        <div className="btns">
          <input ref={cmdFileRef} type="file" hidden multiple accept=".xlsx,.xls,.csv,.txt,image/*" onChange={(e) => { setCmdFiles([...cmdFiles, ...(e.target.files ?? [])]); e.target.value = ''; }} />
          <button className="btn ghost" onClick={() => cmdFileRef.current?.click()}>📎 แนบไฟล์ (Excel/CSV/รูปตาราง/โปสเตอร์เก่า)</button>
          <button className="btn primary" disabled={busy === 'ai' || !hasKey.claude} title={hasKey.claude ? '' : 'ยังไม่มีคีย์ Claude (ตั้งที่ปุ่ม ⚙)'} onClick={() => void runCommand(cmd, cmdFiles)}>{busy === 'ai' ? 'กำลังส่ง…' : 'ส่งคำสั่ง (Ctrl+Enter)'}</button>
          {cmdHist.length > 0 && <button className="btn sm ghost" onClick={() => setCmdHist([])}>เริ่มบทสนทนาใหม่</button>}
          {!hasKey.claude && <span className="busy">ส่วนนี้ต้องมีคีย์ Claude — ส่วนอื่นใช้ได้โดยไม่ใช้ AI</span>}
        </div>
        {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
        {aiSource && <div className="warnai">⚠ ตัวเลขมาจาก AI ตรวจกับต้นฉบับก่อนใช้</div>}
      </section>
          {mode === 'table' ? (
            <>
          <section className="card">
            <h2>อัปโหลดไฟล์ / ใส่ข้อมูล</h2>
            {audienceUI}
            <div className="row">
              <div className="drop" onClick={() => fileRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void onDataFile(f); }}>
                <b>ลากไฟล์มาวาง หรือกดเลือก</b><span>Excel (.xlsx .xls) · CSV · รูปตาราง (ให้ Claude อ่าน)</span>
                <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.xlsm,.csv,.tsv,.txt,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onDataFile(f); }} />
              </div>
              <div className="pastebox"><textarea rows={5} placeholder="หรือวางข้อมูลที่คัดลอกจาก Excel/Google Sheets ที่นี่" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
                <div className="btns"><button className="btn" onClick={() => pasteText.trim() && applyImport([{ name: 'วางข้อมูล', grid: parseDelimited(pasteText), merges: [] }], 0, 'ข้อมูลที่วาง')}>นำเข้าข้อมูลที่วาง</button><button className="btn ghost" onClick={useSample}>ใช้ข้อมูลตัวอย่าง</button></div></div>
            </div>
            {imp && (
              <div className="mapping"><h3>การจับคู่คอลัมน์ <small>({imp.fileName})</small></h3>
                <div className="mrow">
                  {imp.sheets.length > 1 && <label>ชีต<select value={imp.sheet} onChange={(e) => applyImport(imp.sheets, +e.target.value, imp.fileName)}>{imp.sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>}
                  <label>แถวหัวตาราง<input type="number" min={1} value={imp.analysis.headerRow + 1} onChange={(e) => changeHeader(Math.max(0, +e.target.value - 1))} /></label>
                  {FIELDS[FMT[tableKind]].map((f) => (
                    <label key={f.key}>{f.label}<select value={imp.analysis.mapping[f.key] ?? -1} onChange={(e) => applyImport(imp.sheets, imp.sheet, imp.fileName, { ...imp.analysis, mapping: { ...imp.analysis.mapping, [f.key]: +e.target.value } })}>
                      <option value={-1}>— ไม่ใช้ —</option>{imp.analysis.headers.map((_, i) => <option key={i} value={i}>{colLabel(imp.analysis.headers, i)}</option>)}</select></label>))}
                </div></div>
            )}
          </section>
            </>
          ) : (
            <>
        <section className="card">
          <h2>ข้อมูลโปสเตอร์ <button className="btn sm ghost" onClick={useSample}>ใช้ตัวอย่าง</button></h2>
          <div className="formgrid">
            <label>หัวข้อใหญ่<input value={poster.headline} onChange={(e) => setP({ headline: e.target.value })} /></label>
            <label>บรรทัดรอง<input value={poster.subhead} onChange={(e) => setP({ subhead: e.target.value })} /></label>
            <label>ช่วงโปร<input value={poster.period} onChange={(e) => setP({ period: e.target.value })} /></label>
            <label>หมายเหตุท้ายภาพ<input value={poster.note} onChange={(e) => setP({ note: e.target.value })} /></label>
          </div>
          <div className="plist">
            {poster.products.map((p) => (
              <div className="pbox" key={p.id}>
                <div className="btns"><label className="inl">ยี่ห้อ+รุ่น <input value={p.name} onChange={(e) => updProd(p.id, { name: e.target.value })} /></label>
                  <label className="btn sm ghost">อัปโหลดรูป<input hidden type="file" accept="image/*" onChange={(e) => void onProductFile(p.id, e.target.files?.[0], false)} /></label>
                  <label className="btn sm">อัปโหลด + ตัดพื้นหลัง<input hidden type="file" accept="image/*" onChange={(e) => void onProductFile(p.id, e.target.files?.[0], true)} /></label>
                  {p.image && <img src={p.image} style={{ height: 44 }} />}
                  {poster.products.length > 1 && <button className="x" onClick={() => setP({ products: poster.products.filter((x) => x.id !== p.id) })}>× ลบรุ่น</button>}</div>
                {p.variants.map((v) => (
                  <div className="vrow" key={v.id}>
                    <label>ความจุ<input value={v.storage} onChange={(e) => updVar(p.id, v.id, { storage: e.target.value })} /></label>
                    <label>ราคาเครื่อง<NumInput value={v.price} onChange={(x) => updVar(p.id, v.id, { price: x })} /></label>
                    <label>รับเครื่องเพียง<NumInput value={v.receive} onChange={(x) => updVar(p.id, v.id, { receive: x })} /></label>
                    <label>ช่วยดาวน์ (บ.)<NumInput value={v.helpDown} onChange={(x) => updVar(p.id, v.id, { helpDown: x })} /></label>
                    <label>ผ่อน/ด.<NumInput value={v.monthly} onChange={(x) => updVar(p.id, v.id, { monthly: x })} /></label>
                    <label>ดาวน์ %<NumInput value={v.downPct} onChange={(x) => updVar(p.id, v.id, { downPct: x })} /></label>
                    {p.variants.length > 1 && <button className="x" onClick={() => updProd(p.id, { variants: p.variants.filter((x) => x.id !== v.id) })}>×</button>}
                  </div>))}
                <button className="btn sm ghost" onClick={() => updProd(p.id, { variants: [...p.variants, newVariant()] })}>+ ความจุ</button>
              </div>))}
            <button className="btn ghost" onClick={() => setP({ products: [...poster.products, newProduct()] })}>+ เพิ่มรุ่น</button>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="field"><label>จุดเด่น</label><div className="seg">{FEATURES.map((f) => <button key={f.key} className={poster.features.includes(f.key) ? 'on' : ''} onClick={() => setP({ features: poster.features.includes(f.key) ? poster.features.filter((x) => x !== f.key) : [...poster.features, f.key] })}>{f.label(poster)}</button>)}</div></div>
            <label className="inl">ดาวน์เริ่มต้น % <NumInput value={poster.downFromPct} onChange={(v) => setP({ downFromPct: v })} /></label>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="field"><label className="chk"><input type="checkbox" checked={poster.ais.on} onChange={(e) => setP({ ais: { ...poster.ais, on: e.target.checked } })} /> ส่วนลด AIS</label>
              {poster.ais.on && <span className="inl"><input value={poster.ais.text} onChange={(e) => setP({ ais: { ...poster.ais, text: e.target.value } })} /><NumInput value={poster.ais.amount} onChange={(v) => setP({ ais: { ...poster.ais, amount: v } })} /></span>}</div>
            <div className="field"><label className="chk"><input type="checkbox" checked={poster.gift.on} onChange={(e) => setP({ gift: { ...poster.gift, on: e.target.checked } })} /> ของแถม</label>
              {poster.gift.on && <span className="inl"><input placeholder="ชื่อของแถม" value={poster.gift.name} onChange={(e) => setP({ gift: { ...poster.gift, name: e.target.value } })} /><NumInput value={poster.gift.value} onChange={(v) => setP({ gift: { ...poster.gift, value: v } })} /><input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setP({ gift: { ...poster.gift, image: await downscale(f, 600) } }); }} /></span>}</div>
            <div className="field"><label className="chk"><input type="checkbox" checked={poster.service.on} onChange={(e) => setP({ service: { ...poster.service, on: e.target.checked } })} /> บริการ/ข้อเสนอพิเศษ</label>
              {poster.service.on && <textarea rows={3} placeholder="บรรทัดละ 1 ข้อ" value={poster.service.items.join('\n')} onChange={(e) => setP({ service: { ...poster.service, items: e.target.value.split('\n') } })} />}</div>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="field"><label className="chk"><input type="checkbox" checked={poster.instTable.on} onChange={(e) => setP({ instTable: { ...poster.instTable, on: e.target.checked } })} /> ตารางผ่อน (ตารางเล็กใต้ภาพ)</label>
              {poster.instTable.on && (
                <div className="tablewrap"><table className="grid"><thead><tr><th>รุ่น</th><th>ราคา</th><th>12</th><th>18</th><th>24</th><th /></tr></thead><tbody>
                  {poster.instTable.rows.map((r) => { const u = (pt: Partial<typeof r>) => setP({ instTable: { ...poster.instTable, rows: poster.instTable.rows.map((x) => (x.id === r.id ? { ...x, ...pt } : x)) } }); return (
                    <tr key={r.id}><td><TextInput value={r.model} onChange={(v) => u({ model: v })} /></td><td><NumInput value={r.price} onChange={(v) => u({ price: v })} /></td><td><NumInput value={r.m12} onChange={(v) => u({ m12: v })} /></td><td><NumInput value={r.m18} onChange={(v) => u({ m18: v })} /></td><td><NumInput value={r.m24} onChange={(v) => u({ m24: v })} /></td><td><button className="x" onClick={() => setP({ instTable: { ...poster.instTable, rows: poster.instTable.rows.filter((x) => x.id !== r.id) } })}>×</button></td></tr>); })}
                </tbody></table><button className="btn ghost" onClick={() => setP({ instTable: { ...poster.instTable, rows: [...poster.instTable.rows, { id: uid(), model: poster.products[0]?.name ?? '', price: null, m12: null, m18: null, m24: null }] } })}>+ เพิ่มแถว</button></div>)}</div>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="field"><label>เลย์เอาต์</label><div className="seg">{([['L1', 'L1 ฮีโร่ 1 รุ่น'], ['L2', 'L2 กริด 2×2'], ['L3', 'L3 ฮีโร่ + ตาราง'], ['L4', 'L4 สองคอลัมน์']] as const).map(([k, l]) => <button key={k} className={poster.layout === k ? 'on' : ''} onClick={() => refreshVisual({ ...poster, layout: k })}>{l}</button>)}</div></div>
            <div className="field"><label>สไตล์</label><div className="seg">{(Object.keys(STYLES) as (keyof typeof STYLES)[]).map((k) => <button key={k} className={poster.style === k ? 'on' : ''} onClick={() => refreshVisual({ ...poster, style: k })}>{STYLES[k].label}</button>)}</div></div>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="field"><label>รูปเครื่อง</label><div className="seg">{([['upload', 'อัปโหลดเอง'], ['ref', 'ส่งเป็นภาพอ้างอิงให้ AI'], ['ai', 'ให้ AI วาด']] as const).map(([k, l]) => <button key={k} className={poster.productSource === k ? 'on' : ''} onClick={() => setP({ productSource: k })}>{l}</button>)}</div>
              {poster.productSource === 'ai' && <div className="warnai">⚠ AI วาดเครื่องเอง อาจไม่ตรงกับรุ่นจริง ควรใช้รูปจริงถ้ามี</div>}</div>
            <div className="field"><label>สร้างพื้นหลังด้วย</label>
              <select value={poster.provider} onChange={(e) => setP({ provider: e.target.value as Poster['provider'] })}>
                <option value="">— ไม่ใช้ AI (พื้นหลังไล่สีจากโค้ด) —</option>
                <option value="gemini" disabled={!hasKey.gemini}>Gemini{hasKey.gemini ? '' : ' (ยังไม่มีคีย์)'}</option>
                <option value="openai" disabled={!hasKey.openai}>OpenAI gpt-image{hasKey.openai ? '' : ' (ยังไม่มีคีย์)'}</option></select></div>
            <div className="field"><label>&nbsp;</label><div className="btns">
              <button className="btn" disabled={!providerOk || !!busy} onClick={() => void makeBg(false)}>สร้างพื้นหลัง AI</button>
              <button className="btn ghost" disabled={!providerOk || !!busy} onClick={() => void makeBg(true)}>🎲 สุ่มพื้นหลังใหม่</button>
              {poster.bg && <button className="btn sm ghost" onClick={() => refreshVisual({ ...poster, bg: null })}>ลบพื้นหลัง AI</button>}</div>
              {est && <span className="hint">ประมาณค่าใช้จ่ายต่อภาพ ≈ ${est.usd.toFixed(2)} (≈ {est.thb.toFixed(1)} บาท) — ราคาจริงตามผู้ให้บริการ</span>}</div>
          </div>
        </section>
            </>
          )}
        </>
      )}
      {view === 'check' && mode === 'table' && (
        <>
          <section className="card">
            {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
            {audienceUI}
            <h2>ตรวจและแก้ไขข้อมูล <small>แก้ได้ทุกช่อง · แถวสีแดง = ตรวจเจอปัญหา</small></h2>
            {tableKind === '3A' && <div className="row" style={{ marginBottom: 10 }}><label className="inl">เดือนในบรรทัดรอง <input style={{ width: 160 }} value={settings.monthText} onChange={(e) => setS({ monthText: e.target.value })} /></label></div>}
            {tableKind === '3B' && <div className="row" style={{ marginBottom: 10 }}><label className="inl">ป้ายมุมขวา <input style={{ width: 160 }} value={settings.series} onChange={(e) => setS({ series: e.target.value })} placeholder="Z-Series" /></label></div>}
            {tableKind === '3C' && (
              <div className="row" style={{ marginBottom: 12, alignItems: 'end' }}>
                <label className="inl">สินค้า <input style={{ width: 130 }} value={settings.series} onChange={(e) => setS({ series: e.target.value })} placeholder="iPhone / iPad" /></label>
                <label className="inl chk"><input type="checkbox" checked={settings.ais} onChange={(e) => setS({ ais: e.target.checked })} /> แบบมีโปร AIS</label>
                <label className="inl">ส่วนลดดาวน์ AIS <NumInput value={settings.aisAmount} onChange={(v) => setS({ aisAmount: v ?? 0 })} /> บาท</label>
                <div className="inl">เดือน {[12, 18, 24].map((m) => <label key={m} className="chk"><input type="checkbox" checked={settings.months.includes(m)} onChange={(e) => setS({ months: (e.target.checked ? [...settings.months, m] : settings.months.filter((x) => x !== m)).sort() })} />{m}</label>)}</div>
                <label className="inl">ของแถม <input style={{ width: 200 }} value={settings.giftText} placeholder="เช่น เคส + ฟิล์มกระจก" onChange={(e) => setS({ giftText: e.target.value })} /></label>
                <label className="inl">ข้อความรองของแถม (2 บรรทัด) <textarea rows={2} style={{ width: 220 }} value={settings.giftSub} onChange={(e) => setS({ giftSub: e.target.value })} /></label>
                <label className="inl">รูปของแถม <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setGiftImg(await downscale(f, 800)); }} />{giftImg && <button className="btn sm ghost" onClick={() => setGiftImg(null)}>ลบรูป</button>}</label>
              </div>
            )}
            <DataTable kind={tableKind} rowsA={rowsA} setRowsA={setRowsA} rowsS={rowsS} setRowsS={setRowsS} rowsB={rowsB} setRowsB={setRowsB} mk={{ a: mkA, s: mkS, b: mkB }} bad={badIds} />
          </section>
        </>
      )}
      {view === 'settings' && (
        <>
      <section className="card">
        <h2>ตั้งค่าแบรนด์ ขนาดภาพ ร้านค้า</h2>
        <div className="row">
          <div className="field"><label>ไฟแนนซ์ {mode === 'table' ? `(${DEVICE_NAME[settings.device]} ใช้ได้เฉพาะที่แสดง)` : ''}</label><BrandPicker brands={mode === 'poster' ? brands : brands.filter((b) => FINANCE[settings.device].includes(b.id))} id={brand.id} onPick={(id) => setS({ brandId: id })} /></div>
          <div className="field"><label>ขนาดภาพ</label>
            <div className="seg">{(Object.keys(PIXELS) as SizeKey[]).map((k) => <button key={k} className={size === k ? 'on' : ''} onClick={() => setS({ size: k })}>{PIXELS[k].label}</button>)}</div></div>
          <div className="field"><label>ความละเอียด</label>
            <div className="seg"><button className={settings.scale === 1 ? 'on' : ''} onClick={() => setS({ scale: 1 })}>1×</button><button className={settings.scale === 2 ? 'on' : ''} onClick={() => setS({ scale: 2 })}>2× (คมชัด)</button></div></div>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <label className="inl">ชื่อร้าน <TextInput w={180} value={settings.shop.name} onChange={(v) => setS({ shop: { ...settings.shop, name: v } })} ph="ร้าน …" /></label>
          <label className="inl">สาขา <TextInput w={140} value={settings.shop.branch} onChange={(v) => setS({ shop: { ...settings.shop, branch: v } })} /></label>
          <div className="inl">โลโก้เพิ่ม (ร้าน/ยี่ห้อมือถือ) <input type="file" accept="image/*" multiple onChange={(e) => void onLogos(e.target.files)} />
            {extras.map((u, i) => <span key={i} className="logorow"><img src={u} /><button className="x" onClick={() => setExtras(extras.filter((_, k) => k !== i))}>×</button></span>)}</div>
        </div>
        <details className="brandbox">
          <summary>แก้ไขรายละเอียดแบรนด์ “{brand.name}” (สี โลโก้ ข้อความทุกอย่าง)</summary>
          <div className="formgrid">
            <label>ชื่อแบรนด์<input value={brand.name} onChange={(e) => setBrand({ name: e.target.value })} /></label>
            <div className="lf color"><span>สี (หลัก / เน้น)</span><span><input type="color" value={brand.primary} onChange={(e) => setBrand({ primary: e.target.value })} /><input type="color" value={brand.accent} onChange={(e) => setBrand({ accent: e.target.value })} /></span></div>
            <div className="lf wide"><span>โลโก้ (ใช้โลโก้จริงของโปรเจกต์ หรืออัปโหลดแทน)</span><div className="logorow"><input type="file" accept="image/*" onChange={(e) => void onBrandLogo(e.target.files?.[0])} />{brand.logo && <><img src={brand.logo} /><button className="btn sm ghost" onClick={() => setBrand({ logo: null })}>ใช้โลโก้จริง</button></>}</div></div>
            <label>แถบเอียง 1<input value={brand.ribbon1} onChange={(e) => setBrand({ ribbon1: e.target.value })} /></label>
            <label>แถบเอียง 2<input value={brand.ribbon2} onChange={(e) => setBrand({ ribbon2: e.target.value })} /></label>
            <label>ป้ายสินค้า (มุมขวา) <input value={brand.badge} onChange={(e) => setBrand({ badge: e.target.value })} /></label>
            <label>คำโปรย (3C ใต้ชิปมุมขวา)<input value={brand.tagline} onChange={(e) => setBrand({ tagline: e.target.value })} /></label>
            <label className="wide">ข้อความรอง 2 บรรทัด (3C)<textarea rows={2} value={brand.subLines} onChange={(e) => setBrand({ subLines: e.target.value })} /></label>
            <fieldset><legend>จุดเด่น 4 ช่อง (3C)</legend>{brand.features.map((f, i) => (
              <span key={i} className="vrow"><input value={f.t} onChange={(e) => setBrand({ features: brand.features.map((x, k) => (k === i ? { ...x, t: e.target.value } : x)) })} /><input value={f.s} onChange={(e) => setBrand({ features: brand.features.map((x, k) => (k === i ? { ...x, s: e.target.value } : x)) })} /></span>))}</fieldset>
            <label className="wide">ชื่อแพ็กเกจ AIS (3C)<input value={brand.aisPackage} onChange={(e) => setBrand({ aisPackage: e.target.value })} /></label>
            <label className="wide">ข้อความเงื่อนไขท้ายภาพ 3C (ใช้ **คำ** = ตัวหนาเหลือง)<textarea rows={3} value={brand.legalC} onChange={(e) => setBrand({ legalC: e.target.value })} /></label>
            <label className="wide">เงื่อนไขดอกเบี้ย (3B ใต้หัว)<textarea rows={2} value={brand.interestNote} onChange={(e) => setBrand({ interestNote: e.target.value })} /></label>
            <label className="wide">ข้อความกฎหมายท้ายภาพ 3B<textarea rows={3} value={brand.legal} onChange={(e) => setBrand({ legal: e.target.value })} /></label>
            <label className="wide">แถบล่าง 3A (เงื่อนไข)<input value={brand.footer} onChange={(e) => setBrand({ footer: e.target.value })} /></label>
            {(['promo', 'sdc'] as const).map((k) => (
              <fieldset key={k}><legend>หัวเรื่อง 3A — {KIND_LABEL[k]}</legend>
                <label>หัวเรื่อง<input value={brand.titles[k].headline} onChange={(e) => setBrand({ titles: { ...brand.titles, [k]: { ...brand.titles[k], headline: e.target.value } } })} /></label>
                <label>คำที่เน้นสี<input value={brand.titles[k].highlight} onChange={(e) => setBrand({ titles: { ...brand.titles, [k]: { ...brand.titles[k], highlight: e.target.value } } })} /></label>
                <label>บรรทัดรอง ({'{month} {finance}'})<input value={brand.titles[k].subline} onChange={(e) => setBrand({ titles: { ...brand.titles, [k]: { ...brand.titles[k], subline: e.target.value } } })} /></label></fieldset>))}
          </div>
          <button className="btn sm ghost" onClick={() => { const p = PRESET_BRANDS.find((b) => b.id === brand.id); if (p) setBrands(brands.map((b) => (b.id === brand.id ? p : b))); }}>รีเซ็ตแบรนด์นี้เป็นค่าเริ่มต้น</button>
        </details>
      </section>
        </>
      )}
      {view === 'make' && (
        <>
      <section className="card" id="results">
        <h2>สร้างภาพ → ตรวจ → ดาวน์โหลด</h2>
        <div className="btns">
          <button className="btn primary" disabled={!!busy} onClick={() => void generate(false)}>{busy === 'gen' ? 'กำลังสร้าง…' : mode === 'table' && tableKind === '3C' ? `สร้างภาพ (${settings.ais ? 'แบบมี AIS' : 'แบบไม่มี AIS'})` : 'สร้างภาพ'}</button>
          {mode === 'table' && tableKind === '3C' && <button className="btn" disabled={!!busy} onClick={() => void generate(true)}>สร้างทั้ง 2 แบบ (มี/ไม่มี AIS)</button>}
          <span className="busy">{busy === 'gen' ? 'กำลังทำงาน ดูสถานะด้านล่าง' : ''}</span>
        </div>
        {stale && <div className="stale">⚠ ข้อมูลเปลี่ยน กดสร้างใหม่ — ภาพด้านล่างเป็นของข้อมูลเก่า จึงปิดการดาวน์โหลดไว้</div>}
        {gen?.aiSource && <div className="warnai">⚠ ตัวเลขมาจาก AI ตรวจกับต้นฉบับก่อนใช้</div>}
        {gen && (
          <>
            {gen.sets.map((s) => <ChecksPanel key={s.key} title={`ผลตรวจก่อนส่ง — ${s.label}`} checks={s.checks} onFocus={(c) => focusCheck(s.key, c)} />)}
            {gen.poster && <ChecksPanel title="ผลตรวจก่อนส่ง — โปสเตอร์" checks={gen.poster.checks} onFocus={(c) => focusCheck('poster', c)} />}
            {failed.length > 0 && !stale && (
              <div className="msg warn">มี {failed.length} ข้อที่ไม่ผ่าน — แก้ข้อมูลแล้วสร้างใหม่ หรือถ้าตรวจแล้วว่าถูกต้อง{' '}
                <label className="chk" style={{ display: 'inline-flex' }}><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> <b>ยืนยันว่าถูกต้อง</b></label></div>)}
            <div className="btns" style={{ margin: '12px 0' }}>
              {pageCount + (gen.poster ? 1 : 0) > 1 && <button className="btn" disabled={locked || !!busy} onClick={() => void dlZip()}>ดาวน์โหลดทั้งหมด (ZIP)</button>}
              {size === 'a4' && <button className="btn" disabled={locked || !!busy} onClick={() => void dlPdf()}>ดาวน์โหลด PDF A4</button>}
              {gen.poster && <button className="btn primary" disabled={locked || !!busy} onClick={() => void withBusy('สร้าง PNG', async () => downloadBlob(await canvasBlob(posterCanvas(pxW)), `${baseName('poster')}.png`))}>ดาวน์โหลด PNG</button>}
              {locked && <span className="busy">{stale ? 'ปิดอยู่เพราะข้อมูลเปลี่ยน' : 'ปิดอยู่จนกว่าจะแก้หรือยืนยันผลตรวจ'}</span>}
            </div>
            {gen.sets.map((s, si) => (
              <div className="set" key={s.key}>
                <h3>{s.label} <small>{s.pages.length} หน้า · {SIZE_LABEL[size]}</small></h3>
                <div className="pages">
                  {s.pages.map((p, i) => (
                    <figure key={i}>
                      <PagePreview page={p} env={s.env} w={720} onOpen={() => setLb({ set: si, page: i })} rects={hl?.set === s.key ? hl.items.filter((x) => x.page === i && x.rect).map((x) => x.rect!) : undefined} />
                      <figcaption><span>หน้า {i + 1}/{s.pages.length}</span><button className="btn sm" disabled={locked || !!busy} onClick={() => void dlPng(s, i)}>PNG</button><button className="btn sm ghost" onClick={() => setLb({ set: si, page: i })}>เต็มจอ</button></figcaption>
                    </figure>))}
                </div>
              </div>))}
            {gen.poster && (
              <div className="set"><h3>โปสเตอร์ <small>ลากรูปเครื่องเพื่อเลื่อน · เลื่อนเมาส์เพื่อย่อ/ขยาย</small></h3>
                <div style={{ maxWidth: 520 }}>
                  <PosterPreview env={gen.poster.env} w={720}
                    rects={hl?.set === 'poster' ? hl.items.filter((x) => x.rect).map((x) => x.rect!) : undefined}
                    onMove={(idx, dx, dy) => refreshVisual({ ...poster, products: poster.products.map((p, i) => (i === idx ? { ...p, imgX: p.imgX + dx, imgY: p.imgY + dy } : p)) })}
                    onScale={(idx, f) => refreshVisual({ ...poster, products: poster.products.map((p, i) => (i === idx ? { ...p, imgScale: Math.min(3, Math.max(0.3, p.imgScale * f)) } : p)) })} /></div>
                <button className="btn sm ghost" onClick={() => setLb({ set: -1, page: 0 })}>เต็มจอ</button></div>)}
          </>
        )}
        {!hasOutput && !busy && <p className="hint">ยังไม่ได้สร้างภาพ — ต้องเห็นพรีวิวก่อนจึงจะดาวน์โหลดได้เสมอ</p>}
      </section>
      <LogPanel log={log} />
        </>
      )}
      {view !== 'home' && view !== 'make' && (
        <div className="next"><button className="btn primary" onClick={() => setView(nextView)}>ถัดไป →</button></div>
      )}
      {view === 'home' && (
        <div className="homewrap">
      <section className="card">
        <h2>ประวัติ 20 งานล่าสุด <small>เก็บในเบราว์เซอร์นี้เท่านั้น</small></h2>
        {!jobs.length && <p className="hint">ยังไม่มีประวัติ</p>}
        <div className="hist">
          {jobs.map((j) => (
            <div key={j.id}>
              {j.thumbs[0] && <img src={j.thumbs[0]} />}
              <b>{j.title}</b><br /><small>{new Date(j.createdAt).toLocaleString('th-TH')}</small>
              <div className="btns" style={{ marginTop: 6 }}>
                <button className="btn sm" onClick={() => openJob(j)}>เปิด</button>
                <button className="btn sm ghost" onClick={() => void navigator.clipboard?.writeText(j.log)}>คัดลอกบันทึก</button>
                <button className="x" onClick={async () => { await deleteJob(j.id); setJobs(await listJobs()); }}>×</button>
              </div>
              <div className="btns" style={{ marginTop: 6 }}>
                <select value={dupBrand} onChange={(e) => setDupBrand(e.target.value)}><option value="">แบรนด์เดิม</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                <select value={dupAis} onChange={(e) => setDupAis(e.target.value)}><option value="">AIS เดิม</option><option value="1">เปิด AIS</option><option value="0">ปิด AIS</option></select>
                <button className="btn sm ghost" onClick={() => openJob(j, { brandId: dupBrand || undefined, ais: dupAis ? dupAis === '1' : undefined })}>ทำสำเนาเป็นงานใหม่</button>
              </div>
            </div>))}
        </div>
      </section>
        </div>
      )}

      {lb && gen && (
        <Lightbox title={lb.set >= 0 ? `${gen.sets[lb.set].label} หน้า ${lb.page + 1}` : 'โปสเตอร์'} onClose={() => setLb(null)}>
          {() => lb.set >= 0 ? <PagePreview page={gen.sets[lb.set].pages[lb.page]} env={gen.sets[lb.set].env} w={1600} /> : <PosterPreview env={gen.poster!.env} w={1600} />}
        </Lightbox>
      )}

      {showConn && (
        <div className="dlg" onClick={() => setShowConn(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3>ตัวกลาง AI (Google Apps Script)</h3>
            <p className="hint">คีย์ AI เก็บใน Script properties ของ GAS เท่านั้น — ไม่อยู่ใน Git และไม่ถูกส่งมาที่เบราว์เซอร์ ดูขั้นตอนใน <code>gas/README.md</code> เว้นว่าง = ใช้ตัวกลางบนเครื่อง (npm run dev + ไฟล์ .env)</p>
            <label>Web app URL (ลงท้าย /exec)<input value={conn.url} onChange={(e) => setConn({ ...conn, url: e.target.value })} placeholder="https://script.google.com/macros/s/…/exec" /></label>
            <label>รหัสเข้าใช้ (APP_TOKEN)<input type="password" value={conn.token} onChange={(e) => setConn({ ...conn, token: e.target.value })} /></label>
            <div className="btns"><button className="btn primary" onClick={async () => { saveConn(conn); await refreshStatus(); }}>บันทึกและทดสอบ</button><button className="btn ghost" onClick={() => setShowConn(false)}>ปิด</button></div>
            {status ? <div className="msg ok">เชื่อมต่อได้ ({status.via === 'gas' ? 'GAS' : 'เครื่องนี้'}) · Claude {status.claude ? '✓' : '✗'} · Gemini {status.gemini ? '✓' : '✗'} · OpenAI {status.openai ? '✓' : '✗'}</div> : <div className="msg err">ยังเชื่อมต่อไม่ได้ — ตรวจ URL และว่า Deploy เป็น Web app แบบ “Anyone”</div>}
          </div>
        </div>
      )}
    </div>
  );
}
