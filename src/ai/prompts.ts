import type { Poster, TableKind } from '../types';
import { STYLES } from '../poster';

const RULES = `กติกา: ห้ามเดาตัวเลข ถ้าไม่มีข้อมูลให้ใส่ null (ข้อความให้ใส่ "") ตอบเป็น JSON อย่างเดียว ไม่มี markdown ไม่มีคำอธิบายนอก JSON
ตัวเลขทุกช่องเป็น number ไม่มีเครื่องหมายจุลภาคหรือหน่วย ดาวน์เป็นเปอร์เซ็นต์ เช่น 20
ถ้าคำสั่งเป็นการแก้ของเดิม ให้แก้เฉพาะที่สั่ง และคงข้อมูลอื่นไว้ตามที่ให้มา`;

const BRANDS = `brand ใช้ได้เฉพาะ "samsung" (Samsung Finance+) | "rocketboost" (RocketBoost) | "sg" (SG Finance+) หรือ null ถ้าไม่ได้ระบุ`;

export function tablePrompt(kind: TableKind, current: unknown) {
  const rowShape =
    kind === '3A'
      ? '{"category":"","model":"","code":"","normal":null,"promo":null,"sdc":null,"period":""}'
      : kind === '3B'
        ? '{"model":"","storage":"","price":null,"months":24,"downPct":null,"monthly":null}'
        : '{"model":"","storage":"","price":null,"downPct":null,"m12":null,"m18":null,"m24":null}';
  return `คุณช่วยกรอกฟอร์ม "ตารางราคา" (โหมด ${kind}) จากคำสั่งภาษาไทยและไฟล์แนบ (Excel/CSV/รูปตาราง/รูปโปสเตอร์เก่า)
${RULES}
${BRANDS}
รูปแบบคำตอบ:
{"settings":{"brand":null,"series":null,"ais":null,"aisAmount":null,"months":null,"giftText":null,"helpDown":null},
 "rowsMode":"replace|append|none","rows":[${rowShape}],
 "blank":["ชื่อช่องที่เว้นว่างเพราะไม่มีข้อมูล"],"notes":["สิ่งที่ควรให้ผู้ใช้ตรวจ"]}
- settings: ใส่เฉพาะค่าที่ผู้ใช้สั่ง ที่เหลือ null (months เป็นอาร์เรย์จาก 12,18,24)
- rowsMode: replace = แทนที่ตารางทั้งหมด, append = เพิ่มแถว, none = ไม่แตะตาราง
${kind === '3B' ? '- 3B: รุ่นเดียวมีหลายแถวตามระดับดาวน์ (เช่น 0, 10, 20) ซ้ำชื่อรุ่น ความจุ ราคา จำนวนเดือน ในทุกแถว ห้ามคิดยอดผ่อนเอง ถ้าไม่มีในต้นทางให้ null\n' : ''}${kind === '3A' ? '- 3A: ถ้ามีหัวข้อหมวด (Tablet/Watch) ใส่ใน category ของแถวใต้หัวข้อนั้น\n' : ''}ข้อมูลฟอร์มปัจจุบัน:
${JSON.stringify(current)}`;
}

export function posterPrompt(current: Poster) {
  const slim = { ...current, bg: undefined, products: current.products.map((p) => ({ ...p, image: undefined })), gift: { ...current.gift, image: undefined } };
  return `คุณช่วยกรอกฟอร์ม "โปสเตอร์โปรโมชันมือถือ" จากคำสั่งภาษาไทยและไฟล์แนบ
${RULES}
${BRANDS}
ตอบเป็น {"settings":{"brand":null|...,"size":null|"fb"|"sq"|"a4"},"poster":{...ฉบับเต็มหลังแก้...},"blank":[],"notes":[]}
โครง poster:
{"headline":"","subhead":"","period":"",
 "products":[{"name":"ยี่ห้อ+รุ่น","variants":[{"storage":"6/128","price":null,"receive":2000,"helpDown":null,"monthly":null,"downPct":10}]}],
 "features":[ได้เฉพาะ "downFrom","months24","idCard","fast","noGuarantor"],"downFromPct":null,
 "ais":{"on":false,"text":"","amount":null},"gift":{"on":false,"name":"","value":null},
 "service":{"on":false,"items":[]},"instTable":{"on":false,"rows":[{"model":"","price":null,"m12":null,"m18":null,"m24":null}]},
 "note":"","layout":"L1|L2|L3|L4","style":"${Object.keys(STYLES).join('|')}"}
- receive = "รับเครื่องเพียง X.-" · helpDown = "ช่วยดาวน์ X บ." · monthly = "ผ่อน X/ด." · downPct = "ดาวน์ X%"
- style: pink=ชมพูสดใส, purple=ม่วงพาสเทล, sky=ฟ้าขาว, red=แดงขาวพรีเมียม, brand=สีแบรนด์ไฟแนนซ์
- layout: L1 รุ่นเดียว, L2 หลายรุ่น 2x2, L3 ฮีโร่+ตารางผ่อน, L4 สองรุ่นเคียงกัน
ฟอร์มปัจจุบัน:
${JSON.stringify(slim)}`;
}

const LAYOUT_BG: Record<string, string> = {
  L1: 'Leave the top 25% calm and uncluttered for a headline, the center 40% open for a smartphone, and the bottom 35% calm for price boxes.',
  L2: 'Keep the whole frame fairly even and uncluttered, because four product cards in a 2x2 grid will be placed over it; decorate mainly the edges.',
  L3: 'Leave the top 20% calm for a headline, the upper-middle left 55% open for a smartphone, and the bottom 40% calm for a price table.',
  L4: 'Keep the middle 70% calm and even because two side-by-side product cards will be placed over it; decorate the corners and edges.',
};

export const bgPromptSystem = `You write prompts for an AI image generator that makes ONLY a promotional poster BACKGROUND.
Output just the prompt in English (no quotes, no preamble, under 140 words).
Always include: "no text, no letters, no numbers, no logos, no watermarks, no UI".
Describe the scene, lighting, palette and decorative elements. Reserve empty areas exactly as instructed.`;

export function bgPromptUser(p: Poster, aspect: string, brandColors: string) {
  const st = STYLES[p.style];
  const phone =
    p.productSource === 'ai'
      ? `Include one realistic smartphone (${p.products[0]?.name || 'modern smartphone'}) floating in the central open area, screen glowing, no text on screen. The phone may not match the real model.`
      : p.productSource === 'ref'
        ? 'Use the provided reference image of the phone as the hero product and build the scene around it, keeping the phone unchanged.'
        : 'Do NOT draw any phone or device; leave the central area open for a separately placed product photo.';
  return `Aspect ratio ${aspect}. Style: ${p.style === 'brand' ? `${st.prompt} using these colors: ${brandColors}` : st.prompt}.
Layout: ${LAYOUT_BG[p.layout]}
${phone}
Variation seed: ${p.seed}. Product being promoted: ${p.products.map((x) => x.name).filter(Boolean).join(', ') || 'a smartphone'}.`;
}
