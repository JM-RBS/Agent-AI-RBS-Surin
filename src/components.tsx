import { useEffect, useRef, useState } from 'react';
import type { Brand, RowA, RowB, RowS, TableKind } from './types';
import { parseNum } from './parse/numbers';
import { designH, DW, type Env, type Page } from './render/layout';
import { drawPage } from './render/draw';
import { drawPoster, type PosterEnv } from './render/poster';
import type { Rect } from './render/report';
import type { Check } from './checks';
import type { JobLog } from './log';

export function NumInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [t, setT] = useState(value == null ? '' : String(value));
  const focus = useRef(false);
  useEffect(() => {
    if (!focus.current) setT(value == null ? '' : String(value));
  }, [value]);
  return (
    <input
      inputMode="decimal"
      value={t}
      onFocus={() => (focus.current = true)}
      onBlur={() => {
        focus.current = false;
        setT(value == null ? '' : String(value));
      }}
      onChange={(e) => {
        setT(e.target.value);
        onChange(parseNum(e.target.value));
      }}
    />
  );
}

export function TextInput({ value, onChange, w, ph }: { value: string; onChange: (v: string) => void; w?: number; ph?: string }) {
  return <input style={w ? { minWidth: w } : undefined} placeholder={ph} value={value} onChange={(e) => onChange(e.target.value)} />;
}

type Col<T> = { h: string; w?: number; k: keyof T; num?: boolean };
function Grid<T extends { id: string }>({ rows, setRows, cols, mk, bad }: { rows: T[]; setRows: (r: T[]) => void; cols: Col<T>[]; mk: (last?: T) => T; bad: Set<string> }) {
  const upd = (id: string, p: Partial<T>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  return (
    <div className="tablewrap">
      <table className="grid">
        <thead>
          <tr>
            <th>#</th>
            {cols.map((c) => <th key={String(c.k)}>{c.h}</th>)}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={bad.has(r.id) ? 'bad' : ''}>
              <td className="idx">{i + 1}</td>
              {cols.map((c) => (
                <td key={String(c.k)}>
                  {c.num ? (
                    <NumInput value={r[c.k] as number | null} onChange={(v) => upd(r.id, { [c.k]: v } as Partial<T>)} />
                  ) : (
                    <TextInput w={c.w} value={String(r[c.k] ?? '')} onChange={(v) => upd(r.id, { [c.k]: v } as Partial<T>)} />
                  )}
                </td>
              ))}
              <td><button className="x" title="ลบแถว" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn ghost" onClick={() => setRows([...rows, mk(rows.at(-1))])}>+ เพิ่มแถว</button>
    </div>
  );
}

export function DataTable(p: {
  kind: TableKind;
  rowsA: RowA[]; setRowsA: (r: RowA[]) => void;
  rowsS: RowS[]; setRowsS: (r: RowS[]) => void;
  rowsB: RowB[]; setRowsB: (r: RowB[]) => void;
  mk: { a: () => RowA; s: () => RowS; b: () => RowB };
  bad: Set<string>;
}) {
  if (p.kind === '3A')
    return (
      <Grid rows={p.rowsA} setRows={p.setRowsA} bad={p.bad} mk={(l) => ({ ...p.mk.a(), category: l?.category ?? '' })}
        cols={[
          { h: 'หมวด', k: 'category', w: 100 }, { h: 'รุ่น', k: 'model', w: 190 }, { h: 'รหัสรุ่น', k: 'code', w: 80 },
          { h: 'ราคาปกติ', k: 'normal', num: true }, { h: 'ราคาโปร', k: 'promo', num: true }, { h: 'SDC', k: 'sdc', num: true }, { h: 'ระยะเวลา', k: 'period', w: 110 }, { h: 'ของแถม (รีเทล)', k: 'gift', w: 160 },
        ]} />
    );
  if (p.kind === '3B')
    return (
      <Grid rows={p.rowsS} setRows={p.setRowsS} bad={p.bad} mk={(l) => ({ ...p.mk.s(), model: l?.model ?? '', storage: l?.storage ?? '', price: l?.price ?? null, months: l?.months ?? 24 })}
        cols={[
          { h: 'รุ่น', k: 'model', w: 170 }, { h: 'ความจุ', k: 'storage', w: 80 }, { h: 'ราคา', k: 'price', num: true },
          { h: 'เดือนผ่อน', k: 'months', num: true }, { h: 'ดาวน์ %', k: 'downPct', num: true }, { h: 'ผ่อนต่อเดือน', k: 'monthly', num: true },
        ]} />
    );
  return (
    <Grid rows={p.rowsB} setRows={p.setRowsB} bad={p.bad} mk={(l) => ({ ...p.mk.b(), model: l?.model ?? '', storage: l?.storage ?? '', price: l?.price ?? null })}
      cols={[
        { h: 'รุ่น', k: 'model', w: 170 }, { h: 'ความจุ', k: 'storage', w: 80 }, { h: 'ราคา', k: 'price', num: true }, { h: 'ดาวน์ %', k: 'downPct', num: true },
        { h: 'ผ่อน 12', k: 'm12', num: true }, { h: 'ผ่อน 18', k: 'm18', num: true }, { h: 'ผ่อน 24', k: 'm24', num: true },
      ]} />
  );
}

/* ---------- พรีวิวหน้าตาราง ---------- */
export function PagePreview({ page, env, rects, onOpen, w = 1080 }: { page: Page; env: Env; rects?: Rect[]; onOpen?: () => void; w?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const H = designH(env.size);
  useEffect(() => {
    if (ref.current) drawPage(ref.current, page, env, w);
  }, [page, env, w]);
  return (
    <div className="pv" onClick={onOpen} style={{ aspectRatio: `${DW} / ${H}` }}>
      <canvas ref={ref} className="preview" />
      {rects?.map((r, i) => (
        <i key={i} className="hl" style={{ left: `${(r.x / DW) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / DW) * 100}%`, height: `${(r.h / H) * 100}%` }} />
      ))}
    </div>
  );
}

/* ---------- พรีวิวโปสเตอร์ (ลาก/ย่อขยายรูปเครื่องได้) ---------- */
export function PosterPreview({
  env, rects, onMove, onScale, w = 1080,
}: { env: PosterEnv; rects?: Rect[]; onMove?: (idx: number, dx: number, dy: number) => void; onScale?: (idx: number, f: number) => void; w?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frames = useRef<Record<string, Rect>>({});
  const H = designH(env.size);
  useEffect(() => {
    if (!ref.current) return;
    drawPoster(ref.current, env, w);
  }, [env, w]);
  useEffect(() => {
    // เก็บกรอบรูปเครื่อง (จาก report ตอนวาดล่าสุด) ไว้ใช้ลาก
    import('./render/report').then(({ newReport, withReport }) => {
      const r = newReport();
      withReport(r, () => drawPoster(document.createElement('canvas'), env, 270));
      frames.current = r.rects;
    });
  }, [env]);
  const drag = useRef<{ idx: number; x: number; y: number } | null>(null);
  const pos = (e: React.PointerEvent) => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { dx: ((e.clientX - b.left) / b.width) * DW, dy: ((e.clientY - b.top) / b.height) * H };
  };
  const hit = (x: number, y: number) => {
    for (const [k, r] of Object.entries(frames.current)) {
      if (!k.startsWith('img:')) continue;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return { idx: +k.slice(4), r };
    }
    return null;
  };
  return (
    <div
      className="pv drag"
      style={{ aspectRatio: `${DW} / ${H}` }}
      onPointerDown={(e) => {
        const { dx, dy } = pos(e);
        const h = hit(dx, dy);
        if (h) {
          drag.current = { idx: h.idx, x: dx, y: dy };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !onMove) return;
        const { dx, dy } = pos(e);
        const r = frames.current[`img:${d.idx}`];
        if (r) onMove(d.idx, (dx - d.x) / r.w, (dy - d.y) / r.h);
        d.x = dx;
        d.y = dy;
      }}
      onPointerUp={() => (drag.current = null)}
      onWheel={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        const h = hit(((e.clientX - b.left) / b.width) * DW, ((e.clientY - b.top) / b.height) * H);
        if (h && onScale) onScale(h.idx, e.deltaY < 0 ? 1.05 : 0.95);
      }}
    >
      <canvas ref={ref} className="preview" />
      {rects?.map((r, i) => (
        <i key={i} className="hl" style={{ left: `${(r.x / DW) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / DW) * 100}%`, height: `${(r.h / H) * 100}%` }} />
      ))}
    </div>
  );
}

/* ---------- เต็มจอ + ซูม ---------- */
export function Lightbox({ children, onClose, title }: { children: (zoom: number) => React.ReactNode; onClose: () => void; title: string }) {
  const [z, setZ] = useState(1);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="lb">
      <div className="lbbar">
        <b>{title}</b>
        <button className="btn sm ghost" onClick={() => setZ((v) => Math.max(0.5, v - 0.25))}>−</button>
        <span>{Math.round(z * 100)}%</span>
        <button className="btn sm ghost" onClick={() => setZ((v) => Math.min(4, v + 0.25))}>+</button>
        <button className="btn sm ghost" onClick={() => setZ(1)}>พอดีจอ</button>
        <button className="btn sm" onClick={onClose}>ปิด ✕</button>
      </div>
      <div className="lbbody">
        <div style={{ width: `${z * 100}%`, maxWidth: z * 900, margin: '0 auto' }}>{children(z)}</div>
      </div>
    </div>
  );
}

/* ---------- สถานะ / บันทึก ---------- */
export function LogPanel({ log }: { log: JobLog }) {
  const [open, setOpen] = useState(false);
  const f = (t?: number) => (t ? new Date(t).toLocaleTimeString('th-TH') : '');
  const ico = { wait: '○', run: '◔', done: '✓', err: '✗' } as const;
  return (
    <section className="card log">
      <h2>สถานะการทำงาน {log.steps.length > 0 && <button className="btn sm ghost" onClick={log.clear}>ล้าง</button>}</h2>
      {!log.steps.length && <p className="hint">ยังไม่มีงาน — เมื่อกดสร้างภาพหรือส่งคำสั่ง ขั้นตอนจะแสดงที่นี่</p>}
      <ul className="steps">
        {log.steps.slice(-8).map((s) => (
          <li key={s.id} className={s.state}>
            <span className="ic">{ico[s.state]}</span>
            <div>
              <b>{s.label}</b> <small>{f(s.t0)}{s.t1 ? ` → ${f(s.t1)} (${((s.t1 - (s.t0 ?? s.t1)) / 1000).toFixed(1)} วิ)` : ''}</small>
              {s.state === 'run' && <div className="bar"><i style={{ width: `${Math.round((s.progress ?? 0.05) * 100)}%` }} /></div>}
              {s.detail && <div className="det">{s.detail}</div>}
              {s.hint && <div className="fix">วิธีแก้: {s.hint}</div>}
            </div>
          </li>
        ))}
      </ul>
      <div className="btns">
        <button className="btn sm ghost" onClick={() => setOpen((v) => !v)}>{open ? 'ซ่อน' : 'ดู'}บันทึกเต็ม</button>
        <button className="btn sm ghost" onClick={() => void navigator.clipboard?.writeText(log.asText())}>คัดลอกบันทึก</button>
      </div>
      {open && <pre className="logtext">{log.asText() || '(ว่าง)'}</pre>}
    </section>
  );
}

/* ---------- ตรวจก่อนส่ง ---------- */
export function ChecksPanel({ checks, onFocus, title }: { checks: Check[]; onFocus: (c: Check) => void; title: string }) {
  return (
    <div className="checks">
      <h4>{title}</h4>
      {checks.map((c) => (
        <div key={c.id} className={`ck ${c.ok ? 'ok' : c.warn ? 'warn' : 'no'}`}>
          <div className="ckh" onClick={() => !c.ok && onFocus(c)}>
            <span>{c.ok ? '✓' : c.warn ? '!' : '✗'}</span> {c.label}
          </div>
          {!c.ok && (
            <ul>
              {c.issues.slice(0, 6).map((i, k) => <li key={k}>{i.text}</li>)}
              {c.issues.length > 6 && <li>…และอีก {c.issues.length - 6} รายการ</li>}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

export function BrandPicker({ brands, id, onPick }: { brands: Brand[]; id: string; onPick: (id: string) => void }) {
  return (
    <div className="seg">
      {brands.map((b) => (
        <button key={b.id} className={b.id === id ? 'on' : ''} onClick={() => onPick(b.id)}>
          <i style={{ background: b.primary }} /><i style={{ background: b.accent }} /> {b.name}
        </button>
      ))}
    </div>
  );
}
