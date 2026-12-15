/** ตัดพื้นหลังรูปสินค้าในเบราว์เซอร์ (@imgly/background-removal) — โหลดโมเดลครั้งแรกจากอินเทอร์เน็ต */
export async function removeBg(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  const mod = await import('@imgly/background-removal');
  const out = await mod.removeBackground(file, {
    progress: (_key: string, current: number, total: number) => onProgress?.(total ? current / total : 0),
  });
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('อ่านผลลัพธ์ไม่ได้'));
    r.readAsDataURL(out);
  });
}

/** ย่อรูปก่อนส่ง/เก็บ (ไม่เกิน max px ด้านยาว) คืน dataURL */
export async function downscale(file: Blob, max: number, type = 'image/png'): Promise<string> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('เปิดรูปไม่ได้'));
    i.src = url;
  });
  const r = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * r);
  c.height = Math.round(img.height * r);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL(type, 0.9);
}
