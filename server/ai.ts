/**
 * ตัวกลางเรียก AI สำหรับ "รันบนเครื่อง" (npm run dev) — คีย์อยู่ใน .env ฝั่ง server เท่านั้น
 * โปรโตคอลเดียวกับ gas/Code.gs ทุกประการ เพื่อให้หน้าเว็บสลับใช้ได้ทั้งสองทาง
 *   POST { action: 'status' | 'claude' | 'image', ... }
 */
import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

const CLAUDE_MODEL = 'claude-sonnet-5-5';
const GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';
const OPENAI_IMAGE_MODEL = 'gpt-image-1';

type Env = Record<string, string | undefined>;

async function j(res: Response) {
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) throw new Error(data?.error?.message ?? data?.error ?? `HTTP ${res.status} ${text.slice(0, 200)}`);
  return data;
}

export async function handleAction(env: Env, body: any) {
  const action = body?.action;
  if (action === 'status') {
    return { ok: true, claude: !!env.ANTHROPIC_API_KEY, gemini: !!env.GEMINI_API_KEY, openai: !!env.OPENAI_API_KEY, via: 'local' };
  }
  if (action === 'claude') {
    if (!env.ANTHROPIC_API_KEY) throw new Error('ยังไม่ได้ใส่ ANTHROPIC_API_KEY ในไฟล์ .env');
    const data = await j(
      await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: body.maxTokens ?? 8000, system: body.system, messages: body.messages }),
      }),
    );
    return { text: (data.content ?? []).map((b: any) => (b.type === 'text' ? b.text : '')).join('') };
  }
  if (action === 'image') {
    const { provider, prompt, aspect, refImage } = body as { provider: string; prompt: string; aspect: string; refImage?: { data: string; mime: string } };
    if (provider === 'gemini') {
      if (!env.GEMINI_API_KEY) throw new Error('ยังไม่ได้ใส่ GEMINI_API_KEY ในไฟล์ .env');
      const parts: any[] = [{ text: prompt }];
      if (refImage) parts.push({ inline_data: { mime_type: refImage.mime, data: refImage.data } });
      const data = await j(
        await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_IMAGE_MODEL}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: aspect } } }),
        }),
      );
      const part = (data.candidates?.[0]?.content?.parts ?? []).find((p: any) => p.inlineData || p.inline_data);
      const inl = part?.inlineData ?? part?.inline_data;
      if (!inl) throw new Error('Gemini ไม่ส่งภาพกลับมา (อาจถูกกรองเนื้อหา) ลองกดสุ่มใหม่');
      return { image: inl.data, mime: inl.mimeType ?? inl.mime_type ?? 'image/png' };
    }
    if (provider === 'openai') {
      if (!env.OPENAI_API_KEY) throw new Error('ยังไม่ได้ใส่ OPENAI_API_KEY ในไฟล์ .env');
      const size = aspect === '1:1' ? '1024x1024' : '1024x1536';
      let data: any;
      if (refImage) {
        const form = new FormData();
        form.append('model', OPENAI_IMAGE_MODEL);
        form.append('prompt', prompt);
        form.append('size', size);
        form.append('image', new Blob([Buffer.from(refImage.data, 'base64')], { type: refImage.mime }), 'ref.png');
        data = await j(await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: form }));
      } else {
        data = await j(
          await fetch('https://api.openai.com/v1/images/generations', {
            method: 'POST',
            headers: { 'content-type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
            body: JSON.stringify({ model: OPENAI_IMAGE_MODEL, prompt, size, n: 1 }),
          }),
        );
      }
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) throw new Error('OpenAI ไม่ส่งภาพกลับมา');
      return { image: b64, mime: 'image/png' };
    }
    throw new Error('ไม่รู้จักผู้ให้บริการสร้างภาพ: ' + provider);
  }
  throw new Error('ไม่รู้จัก action: ' + action);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function aiApi(env: Env): Plugin {
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/ai')) return next();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      if (req.method !== 'POST') throw new Error('ใช้ได้เฉพาะ POST');
      const out = await handleAction(env, JSON.parse(await readBody(req)));
      res.end(JSON.stringify(out));
    } catch (e) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    }
  };
  return {
    name: 'ptm-ai-api',
    configureServer: (s) => void s.middlewares.use(handler),
    configurePreviewServer: (s) => void s.middlewares.use(handler),
  };
}
