/** ประวัติงานล่าสุด 20 งาน เก็บใน IndexedDB (ฟอร์ม + ภาพย่อ + บันทึกการทำงาน) */
export interface Job {
  id: string;
  createdAt: number;
  title: string;
  state: unknown; // ฟอร์มทั้งหมด (JSON)
  thumbs: string[]; // ภาพย่อ dataURL
  log: string;
}

const DB = 'ptm-history';
const STORE = 'jobs';
const MAX = 20;

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const done = (tx: IDBTransaction) => new Promise<void>((res, rej) => ((tx.oncomplete = () => res()), (tx.onerror = () => rej(tx.error))));

export async function listJobs(): Promise<Job[]> {
  const db = await open();
  const all = await new Promise<Job[]>((res, rej) => {
    const q = db.transaction(STORE).objectStore(STORE).getAll();
    q.onsuccess = () => res(q.result as Job[]);
    q.onerror = () => rej(q.error);
  });
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveJob(job: Job) {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(job);
  await done(tx);
  const all = await listJobs();
  if (all.length > MAX) {
    const tx2 = db.transaction(STORE, 'readwrite');
    all.slice(MAX).forEach((j) => tx2.objectStore(STORE).delete(j.id));
    await done(tx2);
  }
}

export async function deleteJob(id: string) {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await done(tx);
}
