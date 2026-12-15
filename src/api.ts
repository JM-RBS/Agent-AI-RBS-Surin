import type { Provider } from './types';

export interface Conn {
  url: string; // Google Apps Script web app URL (ว่าง = ใช้ตัวกลางบนเครื่อง /api/ai)
  token: string;
}
const KEY = 'ptm.conn.v1';
export const loadConn = (): Conn => {
  try {
    return { url: '', token: '', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { url: '', token: '' };
  }
};
export const saveConn = (c: Conn) => localStorage.setItem(KEY, JSON.stringify(c));

export interface Status {
  ok: boolean;
  claude: boolean;
  gemini: boolean;
  openai: boolean;
  via: 'gas' | 'local';
  error?: string;
}

export class ApiError extends Error {
  hint?: string;
  constructor(message: string, hint?: string) {
    super(message);
    this.hint = hint;
  }
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const c = loadConn();
  const useGas = !!c.url.trim();
  let resp: Response;
  try {
    resp = useGas
      ? await fetch(c.url.trim(), {
          method: 'POST',
          // text/plain = ไม่ต้อง preflight (GAS ไม่รองรับ OPTIONS)
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ token: c.token, action, ...payload }),
        })
      : await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  } catch {
    throw new ApiError(
      'เชื่อมต่อตัวกลาง AI ไม่ได้',
      useGas ? 'ตรวจ URL ของ Google Apps Script ที่ปุ่ม ⚙ และว่า Deploy เป็น Web app แบบ "Anyone" แล้ว' : 'รัน npm run dev อยู่หรือไม่ หรือไปตั้งค่า Google Apps Script ที่ปุ่ม ⚙',
    );
  }
  const text = await resp.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(
      'ตัวกลางตอบกลับในรูปแบบที่ไม่ใช่ข้อมูล',
      useGas ? 'URL อาจไม่ใช่ Web app ที่ Deploy แล้ว (ต้องลงท้าย /exec)' : 'ตรวจว่ามี server เปิดอยู่',
    );
  }
  if (data.error) {
    const e = String(data.error);
    const hint = /KEY|key|APP_TOKEN/.test(e)
      ? useGas
        ? 'ไปที่ Apps Script → Project Settings → Script properties แล้วใส่ค่าที่ขาด'
        : 'ใส่คีย์ในไฟล์ .env แล้วรีสตาร์ท npm run dev'
      : /token/i.test(e)
        ? 'รหัส (token) ไม่ตรงกับ APP_TOKEN ใน Script properties — แก้ที่ปุ่ม ⚙'
        : undefined;
    throw new ApiError(e, hint);
  }
  return data as T;
}

export const getStatus = () => call<Status>('status');

export type Block = { type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } };

export async function askClaude(system: string, content: Block[], history: { role: 'user' | 'assistant'; content: string }[] = [], maxTokens = 8000) {
  const r = await call<{ text: string }>('claude', { system, messages: [...history, { role: 'user', content }], maxTokens });
  return r.text;
}

export async function genImage(provider: Provider, prompt: string, aspect: string, refImage?: { data: string; mime: string }) {
  return call<{ image: string; mime: string }>('image', { provider, prompt, aspect, refImage });
}

export function extractJson<T = unknown>(text: string): T {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e < s) throw new ApiError('Claude ตอบกลับโดยไม่มีข้อมูลที่อ่านได้', 'ลองพิมพ์คำสั่งใหม่ให้ชัดขึ้น');
  try {
    return JSON.parse(text.slice(s, e + 1)) as T;
  } catch {
    throw new ApiError('อ่านคำตอบของ Claude ไม่ได้ (JSON เสีย)', 'กดส่งคำสั่งอีกครั้ง');
  }
}

/* ---------- ประมาณค่าใช้จ่าย (ราคาโดยประมาณ ตรวจราคาจริงกับผู้ให้บริการ) ---------- */
export const USD_THB = 35;
export function estimateCost(provider: Provider, count: number) {
  const perImage = provider === 'gemini' ? 0.039 : 0.063; // gemini-2.5-flash-image / gpt-image-1 medium 1024x1536
  const claude = 0.01; // เขียนพรอมต์ด้วย Claude
  const usd = (perImage + claude) * count;
  return { usd, thb: usd * USD_THB };
}
