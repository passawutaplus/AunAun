import { tx } from "./words";

/** What a buyer asks about each sort of work. Stored in English; Thai readers see the Thai beside it. */
export type Option = [en: string, th: string];
export type Spec = {
  key: string; label: string; th: string;
  type: "size" | "pick" | "many" | "num" | "text" | "yes";
  options?: Option[]; unit?: string; min?: number; max?: number;
  /** Has to be there before it can be sold. */
  need?: boolean;
  /** Only the choices given, nothing typed. */
  only?: boolean;
  hint?: Option; example?: string;
  /** Asked only when another answer is one of these. */
  when?: [key: string, ...is: string[]];
};
export type Specs = Record<string, string | number | boolean | string[]>;
export type Category = { key: string; kind: "original" | "print" | "digital"; label: string; th: string; deep?: boolean; specs: Spec[] };

const pick = (key: string, label: string, th: string, options: Option[], more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "pick", options, ...more });
const num = (key: string, label: string, th: string, unit: string, min: number, max: number, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "num", unit, min, max, ...more });
const yes = (key: string, label: string, th: string, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "yes", ...more });
const text = (key: string, label: string, th: string, example: string, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "text", example, ...more });
const need = { need: true };

const SIZE: Spec = { key: "size", label: "Size", th: "ขนาด", type: "size", need: true };
const PAPER = pick("paper", "Paper", "กระดาษ", [["Cotton paper", "กระดาษคอตตอน"], ["Fine art paper", "กระดาษไฟน์อาร์ต"], ["Art card", "กระดาษอาร์ตการ์ด"], ["Uncoated paper", "กระดาษปอนด์"], ["Watercolour paper", "กระดาษสีน้ำ"], ["Photo paper", "กระดาษโฟโต้"], ["Japanese paper", "กระดาษญี่ปุ่น"], ["Mulberry paper", "กระดาษสา"], ["Recycled paper", "กระดาษรีไซเคิล"], ["Canvas", "ผ้าใบ"]], need);
const GSM = num("gsm", "Paper weight", "ความหนากระดาษ", "gsm", 30, 1200, { hint: ["โปสเตอร์ 150–200 งานอาร์ต 250–310", "Posters 150–200, art prints 250–310"] });
const FINISH = pick("finish", "Surface", "ผิวงาน", [["Matte", "ด้าน"], ["Satin", "กึ่งเงา"], ["Gloss", "เงา"], ["Textured", "มีเนื้อสัมผัส"], ["Metallic", "เมทัลลิก"]]);
const INK = pick("ink", "Ink", "หมึก", [["Pigment", "พิกเมนต์ สีไม่ซีดง่าย"], ["Dye", "ดาย"], ["UV", "ยูวี"], ["Water-based", "สูตรน้ำ"], ["Oil-based", "สูตรน้ำมัน"], ["Soy", "ถั่วเหลือง"], ["Toner", "โทนเนอร์"]]);
const COLOURS = num("colours", "Ink colours", "จำนวนสีที่พิมพ์", "", 1, 30);
const BORDER = num("border", "White border", "ขอบขาว", "cm", 0, 30, { hint: ["พิมพ์เต็มขอบใส่ 0", "0 = printed to the edge"] });
const SIGNED = pick("signed", "Signature", "ลายเซ็น", [["By hand, on the front", "เซ็นมือ ด้านหน้า"], ["By hand, on the back", "เซ็นมือ ด้านหลัง"], ["Printed", "พิมพ์มากับงาน"], ["On the certificate only", "เซ็นบนใบรับรองเท่านั้น"], ["Not signed", "ไม่มี"]], { only: true });
const NUMBERED = yes("numbered", "Number written on it", "เขียนเลขบนงาน");
const FRAME = pick("frame", "Frame", "กรอบ", [["Not framed", "ไม่มีกรอบ"], ["Framed", "ใส่กรอบแล้ว"], ["With a hanger", "มีไม้แขวน"], ["Mounted on board", "ผนึกบอร์ด"]]);
const FRAMED = text("frame_about", "About the frame", "กรอบเป็นแบบไหน", "Oak, 32 × 45 cm, acrylic glass", { when: ["frame", "Framed", "With a hanger"] });
const YEAR = num("year", "Year made", "ปีที่ทำ", "", 1900, 2100, { hint: ["ค.ศ. เช่น 2026", "For example 2026"] });
const MADE = pick("made_in", "Made in", "ผลิตที่", [["Thailand", "ไทย"], ["Japan", "ญี่ปุ่น"], ["South Korea", "เกาหลีใต้"], ["China", "จีน"]]);
const SUBJECT = pick("subject", "Subject", "ภาพเกี่ยวกับ", [["Abstract", "นามธรรม"], ["Landscape", "ทิวทัศน์"], ["Portrait", "คน"], ["Animal", "สัตว์"], ["Botanical", "ต้นไม้ ดอกไม้"], ["City", "เมือง สถาปัตยกรรม"], ["Character", "ตัวละคร"], ["Still life", "หุ่นนิ่ง"], ["Typography", "ตัวอักษร"], ["Thai culture", "วัฒนธรรมไทย"], ["Food", "อาหาร"]]);
const CARE = text("care", "Care", "วิธีดูแล", "Keep out of direct sun");
const HANG = yes("ready_to_hang", "Ready to hang", "แขวนได้เลย");
const SURFACE = pick("surface", "Painted on", "วาดบน", [["Canvas", "ผ้าใบ"], ["Linen", "ผ้าลินิน"], ["Paper", "กระดาษ"], ["Wood panel", "แผ่นไม้"], ["Board", "กระดานแข็ง"], ["Metal", "โลหะ"]], need);
const CONDITION = pick("condition", "Condition", "สภาพ", [["New", "ใหม่"], ["Very good", "ดีมาก"], ["Small marks, see photos", "มีรอยเล็กน้อย ดูรูป"]]);
const WEIGHT = num("weight_kg", "Weight of the work", "น้ำหนักตัวงาน", "kg", 0.01, 500);
const PLACE = pick("place", "Where it can live", "วางที่ไหนได้", [["Indoors only", "ในบ้านเท่านั้น"], ["Outdoors too", "กลางแจ้งได้"]], { only: true });
const PIECES = num("pieces", "Pieces in a set", "จำนวนชิ้นในชุด", "", 1, 1000, need);

const FORMATS: Spec = { key: "formats", label: "File formats", th: "ชนิดไฟล์", type: "many", need: true, options: ["PDF", "PNG", "JPG", "TIFF", "SVG", "AI", "PSD", "EPS", "Procreate", "ABR", "OTF", "TTF", "WOFF2", "MP4"].map((x) => [x, ""]) };
const LICENCE = pick("licence", "You may use it for", "ใช้ทำอะไรได้", [["Personal use only", "ใช้ส่วนตัวเท่านั้น"], ["Personal and small business", "ส่วนตัวและธุรกิจเล็ก"], ["Any commercial work", "งานเชิงพาณิชย์ทุกแบบ"]], { need: true, only: true, hint: ["ทุกแบบห้ามขายต่อไฟล์", "Reselling the file is never allowed"] });
const PIXELS = text("pixels", "Pixel size", "ขนาดพิกเซล", "4961 × 7016 px");
const DPI = num("dpi", "Resolution", "ความละเอียด", "dpi", 72, 2400, { hint: ["งานพิมพ์ใช้ 300", "300 for print"] });
const COLOUR_MODE = pick("colour_mode", "Colour mode", "โหมดสี", [["RGB", "จอ"], ["CMYK", "งานพิมพ์"], ["Black and white", "ขาวดำ"]], { only: true });
const FILES = num("files", "Number of files", "จำนวนไฟล์", "", 1, 5000);
const MB = num("mb", "Download size", "ขนาดดาวน์โหลด", "MB", 0.01, 20000);
const SOFTWARE = text("software", "Works with", "ใช้กับโปรแกรม", "Photoshop 2022 or newer, Procreate 5");
const HELP = yes("guide", "Instructions included", "มีวิธีใช้แนบมา");
const CLEAR = yes("transparent", "Transparent background", "พื้นหลังโปร่งใส");
const LAYERS = yes("layers", "Layers kept", "แยกเลเยอร์");

export const CATEGORIES: Category[] = [
  { key: "painting", kind: "original", label: "Painting", th: "ภาพวาดสี", deep: true, specs: [SIZE,
    pick("technique", "Paint", "ชนิดสี", [["Acrylic", "อะคริลิก"], ["Oil", "สีน้ำมัน"], ["Watercolour", "สีน้ำ"], ["Gouache", "สีโปสเตอร์ กัวช"], ["Spray paint", "สีสเปรย์"], ["Tempera", "สีฝุ่น"], ["Mixed paint", "หลายชนิด"]], need), SURFACE,
    FRAME, FRAMED, HANG, pick("varnish", "Varnish", "เคลือบ", [["None", "ไม่เคลือบ"], ["Matte", "ด้าน"], ["Satin", "กึ่งเงา"], ["Gloss", "เงา"]]), SIGNED, YEAR, SUBJECT, CONDITION, WEIGHT, CARE] },
  { key: "drawing", kind: "original", label: "Drawing", th: "ภาพวาดเส้น", specs: [SIZE,
    pick("technique", "Drawn with", "วาดด้วย", [["Pencil", "ดินสอ"], ["Ink", "หมึก"], ["Charcoal", "ชาร์โคล"], ["Pastel", "ชอล์กสี"], ["Coloured pencil", "สีไม้"], ["Marker", "มาร์กเกอร์"], ["Pen", "ปากกา"]], need), PAPER, GSM, FRAME, FRAMED, SIGNED, YEAR, SUBJECT, CONDITION, yes("fixed", "Sealed with fixative", "พ่นเคลือบกันเลอะ"), CARE] },
  { key: "mixed_media", kind: "original", label: "Mixed media", th: "สื่อผสม คอลลาจ", deep: true, specs: [SIZE,
    text("technique", "Made of", "ทำจากอะไร", "Paper, thread and acrylic", need), SURFACE, FRAME, FRAMED, HANG, SIGNED, YEAR, SUBJECT, CONDITION, WEIGHT, CARE] },
  { key: "monoprint", kind: "original", label: "One-off print", th: "ภาพพิมพ์ใบเดียว", specs: [SIZE,
    pick("technique", "Technique", "เทคนิค", [["Monotype", "โมโนไทป์"], ["Monoprint", "โมโนพริ้นต์"], ["Cyanotype", "ไซยาโนไทป์"], ["Hand-coloured print", "พิมพ์แล้วลงสีมือ"]], need), PAPER, GSM, INK, FRAME, FRAMED, SIGNED, YEAR, SUBJECT, CONDITION, CARE] },
  { key: "sculpture", kind: "original", label: "Sculpture", th: "ประติมากรรม", deep: true, specs: [SIZE,
    pick("material", "Material", "วัสดุ", [["Wood", "ไม้"], ["Bronze", "สำริด"], ["Stone", "หิน"], ["Resin", "เรซิน"], ["Metal", "โลหะ"], ["Plaster", "ปูนปลาสเตอร์"], ["PLA", "พลาสติกพิมพ์ 3 มิติ"], ["Paper", "กระดาษ"]], need),
    pick("technique", "Technique", "เทคนิค", [["Carved", "แกะสลัก"], ["Cast", "หล่อ"], ["Modelled by hand", "ปั้นมือ"], ["3D printed", "พิมพ์ 3 มิติ"], ["Assembled", "ประกอบ"], ["Welded", "เชื่อม"]], need), WEIGHT, FINISH, PLACE, yes("stand", "Stand included", "มีฐานตั้ง"), SIGNED, YEAR, CONDITION, CARE] },
  { key: "ceramic", kind: "original", label: "Ceramic", th: "เซรามิก", deep: true, specs: [SIZE,
    pick("material", "Clay", "เนื้อดิน", [["Stoneware", "สโตนแวร์"], ["Porcelain", "พอร์ซเลน"], ["Earthenware", "เอิร์ธเทนแวร์"], ["Terracotta", "ดินเผา"]], need), pick("technique", "Made by", "ขึ้นรูปด้วย", [["Wheel-thrown", "แป้นหมุน"], ["Hand-built", "ปั้นมือ"], ["Slip-cast", "หล่อน้ำดิน"]], need),
    text("glaze", "Glaze", "เคลือบ", "Celadon, matte"), pick("use", "Use", "ใช้งาน", [["Decoration only", "ตกแต่งเท่านั้น"], ["Safe for food", "ใส่อาหารได้"]], { only: true, need: true }), yes("holds_water", "Holds water", "ใส่น้ำได้ไม่ซึม"), yes("dishwasher", "Dishwasher safe", "เข้าเครื่องล้างจานได้"), yes("microwave", "Microwave safe", "เข้าไมโครเวฟได้"), num("ml", "Holds", "ความจุ", "ml", 1, 100000), WEIGHT, SIGNED, YEAR, CONDITION, CARE] },
  { key: "textile", kind: "original", label: "Textile", th: "งานผ้า", specs: [SIZE,
    pick("material", "Material", "วัสดุ", [["Cotton", "ฝ้าย"], ["Silk", "ไหม"], ["Wool", "ขนแกะ"], ["Linen", "ลินิน"], ["Hemp", "กัญชง"], ["Mixed yarn", "เส้นใยผสม"]], need), pick("technique", "Technique", "เทคนิค", [["Weaving", "ทอ"], ["Embroidery", "ปัก"], ["Batik", "บาติก"], ["Tie-dye", "มัดย้อม"], ["Tufting", "ทัฟติ้ง"], ["Quilting", "ควิลต์"]], need), pick("dye", "Dye", "การย้อม", [["Natural dye", "สีธรรมชาติ"], ["Chemical dye", "สีเคมี"], ["Not dyed", "ไม่ย้อม"]]), HANG, SIGNED, YEAR, SUBJECT, CONDITION, WEIGHT, { ...CARE, example: "Hand wash cold, dry in shade" }] },

  { key: "art_print", kind: "print", label: "Art print", th: "ภาพพิมพ์ศิลปะ", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Giclée", "จีเคล"], ["Digital print", "พิมพ์ดิจิทัล"], ["Offset", "ออฟเซ็ต"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]], need), PAPER, GSM, FINISH, INK, COLOURS, BORDER, SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, text("printer", "Printed by", "พิมพ์โดย", "Me, in my studio"), MADE, CARE] },
  { key: "handmade_print", kind: "print", label: "Handmade print", th: "ภาพพิมพ์มือ", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Screen print", "ซิลค์สกรีน"], ["Linocut", "แกะยาง"], ["Woodcut", "แกะไม้"], ["Etching", "กัดกรด"], ["Lithograph", "ภาพพิมพ์หิน"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]], need), PAPER, GSM, INK, COLOURS, BORDER, SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, text("printer", "Printed by", "พิมพ์โดย", "Me, in my studio"), MADE, CARE] },
  { key: "poster", kind: "print", label: "Poster", th: "โปสเตอร์", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Offset", "ออฟเซ็ต"], ["Digital print", "พิมพ์ดิจิทัล"], ["Risograph", "รีโซกราฟ"], ["Screen print", "ซิลค์สกรีน"]], need), PAPER, GSM, FINISH, COLOURS, BORDER, pick("folded", "Sent as", "ส่งแบบ", [["Rolled", "ม้วน"], ["Flat", "แผ่นเรียบ"], ["Folded", "พับ"]], { only: true }), SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, MADE, CARE] },
  { key: "photo_print", kind: "print", label: "Photo print", th: "ภาพถ่าย", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Pigment inkjet", "อิงก์เจ็ตพิกเมนต์"], ["C-print", "อัดภาพสี"], ["Silver gelatin", "อัดภาพขาวดำ"], ["Cyanotype", "ไซยาโนไทป์"], ["Digital print", "พิมพ์ดิจิทัล"]], need), PAPER, GSM, FINISH, BORDER, text("taken", "Taken in", "ถ่ายที่ไหน เมื่อไร", "Chiang Mai, 2024"), pick("camera", "Shot on", "ถ่ายด้วย", [["Digital", "ดิจิทัล"], ["Film 35 mm", "ฟิล์ม 35"], ["Medium format film", "ฟิล์มกลาง"], ["Phone", "มือถือ"]]), SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, MADE, CARE] },
  { key: "card", kind: "print", label: "Postcard or card", th: "โปสต์การ์ด การ์ด", specs: [SIZE, PIECES, { ...PAPER, need: false }, GSM, FINISH, pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Digital print", "พิมพ์ดิจิทัล"], ["Offset", "ออฟเซ็ต"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]]), pick("fold", "Shape", "แบบ", [["Flat", "แผ่นเดียว"], ["Folded", "พับ"]], { only: true }), yes("envelope", "Envelopes included", "มีซอง"), text("back", "On the back", "ด้านหลัง", "Lines for an address"), SUBJECT, MADE] },
  { key: "sticker", kind: "print", label: "Sticker", th: "สติกเกอร์", specs: [SIZE, PIECES, pick("material", "Material", "วัสดุ", [["Vinyl", "ไวนิล"], ["Paper", "กระดาษ"], ["Clear PET", "PET ใส"], ["Holographic", "โฮโลแกรม"], ["Washi", "วาชิ"]], need), FINISH, pick("cut", "Cut", "การตัด", [["Die-cut", "ไดคัตทีละชิ้น"], ["Kiss-cut sheet", "ลอกจากแผ่น"], ["Not cut", "ไม่ตัด"]], { only: true }), yes("waterproof", "Waterproof", "กันน้ำ"), yes("removable", "Comes off cleanly", "ลอกไม่ทิ้งคราบ"), SUBJECT, MADE] },
  { key: "book", kind: "print", label: "Zine or art book", th: "ซีน หนังสือศิลปะ", specs: [SIZE, num("pages", "Pages", "จำนวนหน้า", "", 2, 2000, need), pick("binding", "Binding", "เข้าเล่ม", [["Saddle stitch", "เย็บมุงหลังคา"], ["Perfect bound", "ไสกาว"], ["Hardcover", "ปกแข็ง"], ["Japanese stitch", "เย็บแบบญี่ปุ่น"], ["Spiral", "ห่วง"], ["Folded", "พับ"]], need), { ...PAPER, label: "Inside paper", th: "กระดาษเนื้อใน", need: false }, GSM, text("cover", "Cover", "ปก", "Art card 300 gsm, matte"), pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Offset", "ออฟเซ็ต"], ["Digital print", "พิมพ์ดิจิทัล"], ["Risograph", "รีโซกราฟ"]]), pick("colour_mode", "Colour", "สี", [["Full colour", "สี่สี"], ["Black and white", "ขาวดำ"], ["Spot colours", "สีพิเศษ"]]), { key: "language", label: "Language", th: "ภาษา", type: "many", options: [["Thai", "ไทย"], ["English", "อังกฤษ"], ["Chinese", "จีน"], ["Japanese", "ญี่ปุ่น"], ["No words", "ไม่มีตัวหนังสือ"]] }, SIGNED, NUMBERED, SUBJECT, YEAR, text("isbn", "ISBN", "ISBN", "978-…"), MADE] },

  { key: "printable", kind: "digital", label: "Printable art", th: "ไฟล์พิมพ์เอง", specs: [FORMATS, LICENCE, { ...SIZE, label: "Prints up to", th: "พิมพ์ได้ใหญ่สุด" }, DPI, PIXELS, COLOUR_MODE, FILES, MB, HELP, SUBJECT] },
  { key: "wallpaper", kind: "digital", label: "Wallpaper", th: "วอลเปเปอร์", specs: [FORMATS, LICENCE, { key: "devices", label: "Made for", th: "ใช้กับ", type: "many", need: true, options: [["Phone", "มือถือ"], ["Tablet", "แท็บเล็ต"], ["Computer", "คอมพิวเตอร์"], ["Watch", "นาฬิกา"]] }, PIXELS, FILES, MB, SUBJECT] },
  { key: "brushes", kind: "digital", label: "Brushes and textures", th: "แปรง พื้นผิว", specs: [FORMATS, LICENCE, SOFTWARE, FILES, PIXELS, DPI, yes("seamless", "Repeats without a seam", "ต่อกันไร้รอยต่อ"), CLEAR, MB, HELP] },
  { key: "graphics", kind: "digital", label: "Graphics", th: "กราฟิก ภาพประกอบ", specs: [FORMATS, LICENCE, FILES, SOFTWARE, PIXELS, COLOUR_MODE, CLEAR, LAYERS, MB, HELP, SUBJECT] },
  { key: "template", kind: "digital", label: "Template", th: "เทมเพลต ม็อกอัป", specs: [FORMATS, LICENCE, { ...SOFTWARE, need: true }, FILES, PIXELS, DPI, COLOUR_MODE, LAYERS, text("fonts", "Fonts used", "ฟอนต์ที่ใช้", "Free Google fonts, links inside"), MB, HELP] },
  { key: "font", kind: "digital", label: "Font", th: "ฟอนต์", specs: [FORMATS, LICENCE, { key: "language", label: "Letters", th: "ตัวอักษร", type: "many", need: true, options: [["Thai", "ไทย"], ["Latin", "อังกฤษ"], ["Numbers", "ตัวเลข"], ["Symbols", "สัญลักษณ์"]] }, num("styles", "Styles", "จำนวนน้ำหนัก", "", 1, 200), yes("variable", "Variable font", "ปรับน้ำหนักได้"), yes("webfont", "May be used on websites", "ใช้บนเว็บได้"), MB, HELP] },
];

export const categoryOf = (key: string) => CATEGORIES.find((c) => c.key === key);
export const catName = (c: Category) => tx(`${c.label} · ${c.th}`, c.label);

/** Paper sizes people know by name, in centimetres. */
export const SHEETS: [string, number, number][] = [["A6", 10.5, 14.8], ["A5", 14.8, 21], ["A4", 21, 29.7], ["A3", 29.7, 42], ["A2", 42, 59.4], ["A1", 59.4, 84.1], ["30 × 40", 30, 40], ["50 × 70", 50, 70]];
export const size = (s: Specs) => [s.w, s.h, s.d].map(Number);
export const sizeText = (s: Specs) => {
  const [w, h, d] = size(s);
  if (!(w > 0 && h > 0)) return "";
  const sheet = d > 0 ? undefined : SHEETS.find(([n, a, b]) => n[0] === "A" && ((a === w && b === h) || (a === h && b === w)));
  return `${sheet ? `${sheet[0]} · ` : ""}${w} × ${h}${d > 0 ? ` × ${d}` : ""} cm`;
};
export const filled = (spec: Spec, s: Specs) => {
  if (spec.type === "size") return !!sizeText(s);
  const v = s[spec.key];
  return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== "";
};
export const asked = (c: Category, s: Specs) => c.specs.filter((x) => !x.when || x.when.slice(1).includes(String(s[x.when[0]] ?? "")));

/** One line that names the work's making, for certificates and lists: "Giclée on cotton paper, 310 gsm". */
export function mediumText(c: Category, s: Specs) {
  const say = (k: string) => String(s[k] ?? "").trim();
  // Our own words read on in small letters; what the artist typed may be a name.
  const ours = new Set(c.specs.flatMap((x) => x.options?.map(([en]) => en) ?? []));
  const small = (v: string) => (ours.has(v) && !/^(Japanese|C-|3D|PLA)/.test(v) ? v[0].toLowerCase() + v.slice(1) : v);
  if (c.kind === "digital") return [c.label, (s.formats as string[] | undefined)?.join(", ")].filter(Boolean).join(" · ");
  const how = say("technique"), on = say("surface") || say("paper") || "", of = say("material");
  const first = [of && how && c.key !== "sticker" ? `${of}, ${small(how)}` : how || of || c.label, on && `on ${small(on)}`].filter(Boolean).join(" ");
  return [first, s.gsm && `${s.gsm} gsm`, s.pieces && Number(s.pieces) > 1 && `set of ${s.pieces}`, s.pages && `${s.pages} pages`].filter(Boolean).join(", ").slice(0, 160);
}

/** What the buyer reads. A "no" is said only where it matters to them. */
export function told(spec: Spec, s: Specs): string {
  if (spec.type === "size") return sizeText(s);
  const v = s[spec.key];
  const word = (x: string) => { const o = spec.options?.find(([en]) => en === x); return o?.[1] ? tx(`${x} · ${o[1]}`, x) : x; };
  if (Array.isArray(v)) return v.map(word).join(", ");
  if (typeof v === "boolean") return v ? tx("ใช่", "Yes") : tx("ไม่", "No");
  return v === undefined || v === "" ? "" : spec.type === "num" ? [spec.key === "year" ? v : Number(v).toLocaleString("en"), spec.unit].filter(Boolean).join(" ") : word(String(v));
}

/** What is wrong with an answer, or "". */
export function wrong(spec: Spec, s: Specs, deep?: boolean): string {
  if (spec.type === "size") {
    const all = size(s).slice(0, deep ? 3 : 2);
    if (!all.some((n) => n > 0) && !spec.need) return "";
    if (!(all[0] > 0 && all[1] > 0)) return tx("ใส่กว้างและสูง", "Add width and height");
    return all.some((n) => n > 2000) ? tx("หน่วยเป็นเซนติเมตร", "In centimetres") : "";
  }
  if (!filled(spec, s)) return spec.need ? tx("ต้องเลือก", "Needed") : "";
  if (spec.type === "num") { const n = Number(s[spec.key]); return n >= spec.min! && n <= spec.max! ? "" : `${spec.min!.toLocaleString("en")} – ${spec.max!.toLocaleString("en")}`; }
  return "";
}

/** Only answers that belong to the category, numbers as numbers, nothing empty. */
export function clean(c: Category, s: Specs): Specs {
  const out: Specs = {};
  for (const x of asked(c, s)) {
    if (x.type === "size") { for (const k of c.deep ? ["w", "h", "d"] : ["w", "h"]) if (Number(s[k]) > 0) out[k] = Number(s[k]); }
    else if (filled(x, s)) out[x.key] = x.type === "num" ? Number(s[x.key]) : typeof s[x.key] === "string" ? String(s[x.key]).trim().slice(0, 200) : s[x.key];
  }
  return out;
}
