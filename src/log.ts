import { useCallback, useRef, useState } from 'react';

export type StepState = 'wait' | 'run' | 'done' | 'err';
export interface Step {
  id: number;
  label: string;
  state: StepState;
  t0?: number;
  t1?: number;
  detail?: string;
  hint?: string;
  progress?: number; // 0..1
}
export interface Line {
  t: number;
  level: 'info' | 'ok' | 'warn' | 'err';
  text: string;
}

export function useJobLog(initial?: { steps: Step[]; lines: Line[] }) {
  const [steps, setSteps] = useState<Step[]>(initial?.steps ?? []);
  const [lines, setLines] = useState<Line[]>(initial?.lines ?? []);
  const seq = useRef(1000);

  const add = useCallback((level: Line['level'], text: string) => setLines((l) => [...l.slice(-400), { t: Date.now(), level, text }]), []);
  const patch = useCallback((id: number, p: Partial<Step>) => setSteps((s) => s.map((x) => (x.id === id ? { ...x, ...p } : x))), []);

  const log = {
    steps,
    lines,
    note: add,
    /** เริ่มขั้นตอนใหม่ (สถานะ กำลังทำ) */
    begin(label: string): number {
      const id = ++seq.current;
      setSteps((s) => [...s.slice(-30), { id, label, state: 'run', t0: Date.now() }]);
      add('info', label);
      return id;
    },
    done(id: number, detail?: string) {
      patch(id, { state: 'done', t1: Date.now(), detail, progress: 1 });
      if (detail) add('ok', detail);
    },
    fail(id: number, message: string, hint?: string) {
      patch(id, { state: 'err', t1: Date.now(), detail: message, hint });
      add('err', `${message}${hint ? ` — วิธีแก้: ${hint}` : ''}`);
    },
    progress(id: number, p: number, detail?: string) {
      patch(id, { progress: p, ...(detail ? { detail } : {}) });
    },
    clear() {
      setSteps([]);
      setLines([]);
    },
    asText() {
      const f = (t: number) => new Date(t).toLocaleTimeString('th-TH');
      return lines.map((l) => `[${f(l.t)}] ${l.level === 'err' ? '✗' : l.level === 'ok' ? '✓' : l.level === 'warn' ? '!' : '·'} ${l.text}`).join('\n');
    },
  };
  return log;
}
export type JobLog = ReturnType<typeof useJobLog>;
