import { WHO } from "./people.js";

/** @type {{ by: string, kind: string, title: string, medium: string, size?: string, baht: number, ship?: number, more?: number, g?: number, parcel?: string, of?: number, img: string, file?: string, ai?: string, story: string }[]} */
const WORKS = [
  { by: WHO.nok, kind: "original", title: "Low Tide, Morning", medium: "Acrylic on canvas", size: "60 × 80 cm", baht: 12500, ship: 350, g: 4200, parcel: "70 × 90 × 8 cm", img: "tide", story: "ทะเลตอนน้ำลง วาดจากความทรงจำที่ประจวบฯ มีเท็กซ์เจอร์สีหนาช่วงขอบฟ้า\nLow tide in Prachuap, painted from memory, with thick paint along the horizon. Signed, unframed." },
  { by: WHO.nok, kind: "print", title: "Seven Suns", medium: "Giclée on cotton paper 310 gsm", size: "A3 · 29.7 × 42 cm", baht: 1290, ship: 80, more: 20, g: 350, parcel: "Tube 45 cm", of: 30, img: "suns", story: "พิมพ์จำกัด 30 ใบ เซ็นและใส่เลขด้วยมือทุกใบ\nThirty prints, each signed and numbered by hand. Unframed." },
  { by: WHO.nok, kind: "print", title: "Quiet Hills", medium: "Giclée on cotton paper 310 gsm", size: "A4 · 21 × 29.7 cm", baht: 690, ship: 60, more: 15, g: 200, parcel: "Tube 32 cm", of: 50, img: "hills", story: "เนินเขาซ้อนกันห้าชั้น จากสมุดสเก็ตช์ทริปน่าน\nFive layers of hills from a Nan sketchbook. Signed, unframed." },
  { by: WHO.nok, kind: "digital", title: "Paper Grain Pack", medium: "12 textures · PNG 6000 px", baht: 190, img: "grain", file: "paper-grain-pack.zip", story: "พื้นผิวกระดาษ 12 แบบ สแกนเอง ใช้กับงานลูกค้าได้\nTwelve scanned paper textures. Client work is fine, reselling the files is not." },
  { by: WHO.ton, kind: "print", title: "Bangkok Grid No. 4", medium: "2-colour risograph", size: "A3 · 29.7 × 42 cm", baht: 850, ship: 80, more: 20, g: 300, parcel: "Flat 32 × 45 cm", of: 100, img: "grid", story: "ริโซสองสี แต่ละใบสีเหลื่อมไม่เท่ากัน\nTwo-colour riso. The colours shift a little, so no two are the same." },
  { by: WHO.ton, kind: "original", title: "Vessel Study", medium: "Gouache on paper", size: "30 × 40 cm", baht: 4800, ship: 150, g: 1800, parcel: "40 × 50 × 6 cm", img: "vessel", story: "งานศึกษารูปทรงภาชนะ ใส่กรอบไม้โอ๊กพร้อมแขวน\nA study of vessels, framed in oak and ready to hang. Signed." },
  { by: WHO.ton, kind: "print", title: "Night Garden", medium: "Screen print, 4 colours", size: "50 × 70 cm", baht: 2400, ship: 120, more: 30, g: 450, parcel: "Tube 55 cm", of: 25, img: "garden", story: "ซิลก์สกรีน 4 สี พิมพ์มือที่สตูดิโอ\nFour-colour screen print, pulled by hand in our studio. Signed, unframed." },
  { by: WHO.ton, kind: "digital", title: "Loop Poster File", medium: "Print-ready PDF · A2", baht: 250, img: "loop", file: "loop-poster-a2.pdf", ai: "assisted", story: "ไฟล์พร้อมพิมพ์ ใช้ส่วนตัวเท่านั้น\nReady to print at A2, for personal use only." },
];

/** @param {import("./market.js").Market} m */
export async function seed(m) {
  for (const [uid, name, handle, role] of [
    [WHO.buyer, "Mina", "mina", "member"],
    [WHO.nok, "Nok Studio", "nokstudio", "member"],
    [WHO.ton, "Ton Press", "tonpress", "member"],
    [WHO.ploy, "Ploy", "ploy", "member"],
    [WHO.admin, "SAMECOR", "samecor", "admin"],
  ]) await m.q("service", "insert into people values ($1, $2, $3, $4)", [uid, name, handle, role]);

  for (const [uid, name, bio, bank, account] of [
    [WHO.nok, "Nok Studio", "จิตรกรสีอะคริลิก ทะเลและภูเขา\nAcrylic painter. Sea and mountains", "KBank", "0123454821"],
    [WHO.ton, "Ton Press", "ริโซและซิลก์สกรีน พิมพ์มือที่กรุงเทพฯ\nRisograph and screen prints, made by hand in Bangkok", "SCB", "0009870937"],
  ]) {
    await m.call(uid, "shop_apply", { name, bio, legal_name: name, card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", bank, account_name: name, account_no: account });
    await m.call(WHO.admin, "shop_decide", uid, true, "");
  }
  await m.call(WHO.admin, "reserve_add", 1_000_000);
  // Newest first on the page, so the last one listed shows first: alternate the two artists.
  for (const i of [7, 3, 6, 2, 5, 1, 4, 0]) {
    const w = WORKS[i];
    await m.call(w.by, "listing_save", null, {
      kind: w.kind, title: w.title, story: w.story, medium: w.medium, size: w.size ?? "", image: `/images/market/${w.img}.webp`, file_name: w.file ?? "",
      ai_use: w.ai ?? "none", price_satang: w.baht * 100, shipping_satang: (w.ship ?? 0) * 100, shipping_extra_satang: w.more ? w.more * 100 : null, weight_g: w.g ?? null, parcel: w.parcel ?? "", edition_total: w.of ?? null,
    });
  }
  await m.call(WHO.admin, "code_save", "SHIP20", 2000, 30000, null, 90);
  await m.call(WHO.admin, "code_save", "SHIP30", 3000, 50000, null, 90);
  await m.q("service", "delete from notices where true");
  await m.q("service", "delete from outbox where sent_at is null");
}
