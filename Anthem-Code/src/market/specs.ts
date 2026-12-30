import { KIND, tx } from "./words";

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
export type Category = { key: string; kind: "original" | "print" | "digital"; label: string; th: string; deep?: boolean; /** Can be made as an edition too: a cast, a run of cups. */ runs?: boolean; /** Not on paper: an edition of it is not called a print. */ thing?: boolean; specs: Spec[] };

const pick = (key: string, label: string, th: string, options: Option[], more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "pick", options, ...more });
const num = (key: string, label: string, th: string, unit: string, min: number, max: number, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "num", unit, min, max, ...more });
const yes = (key: string, label: string, th: string, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "yes", ...more });
const text = (key: string, label: string, th: string, example: string, more: Partial<Spec> = {}): Spec => ({ key, label, th, type: "text", example, ...more });
const need = { need: true };

const SIZE: Spec = { key: "size", label: "Size", th: "ขนาด", type: "size", need: true };
const PAPER = pick("paper", "Paper", "กระดาษ", [["Cotton paper", "กระดาษคอตตอน"], ["Fine art paper", "กระดาษไฟน์อาร์ต"], ["Art card", "กระดาษอาร์ตการ์ด"], ["Uncoated paper", "กระดาษปอนด์"], ["Watercolour paper", "กระดาษสีน้ำ"], ["Photo paper", "กระดาษโฟโต้"], ["Japanese paper", "กระดาษญี่ปุ่น"], ["Mulberry paper", "กระดาษสา"], ["Recycled paper", "กระดาษรีไซเคิล"], ["Canvas", "ผ้าใบ"]], need);
const GSM = num("gsm", "Paper weight", "ความหนากระดาษ", "gsm", 30, 1200, { hint: ["งานอาร์ต 250–310", "Art prints 250–310"] });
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
const COUNT = (label: string, th: string, more: Partial<Spec> = {}) => num("count", label, th, "", 1, 5000, more);
const LANGS: Spec = { key: "language", label: "Language", th: "ภาษา", type: "many", options: [["Thai", "ไทย"], ["English", "อังกฤษ"], ["Chinese", "จีน"], ["Japanese", "ญี่ปุ่น"]] };
const PIECES = num("pieces", "Pieces in a set", "จำนวนชิ้นในชุด", "", 1, 1000, need);

const FORMATS: Spec = { key: "formats", label: "File formats", th: "ชนิดไฟล์", type: "many", need: true, options: ["PDF", "PNG", "JPG", "TIFF", "SVG", "AI", "PSD", "EPS", "Procreate", "ABR", "OTF", "TTF", "WOFF2", "MP4", "GIF", "Brush", "Brushset", "Swatches", "Canva link", "Figma link", "Notion link"].map((x) => [x, ""]) };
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
    text("technique", "Made of", "ทำจากอะไร", "Paper, thread and acrylic", need), SURFACE, pick("gold", "Gold", "ทอง", [["None", "ไม่มี"], ["Real gold leaf", "ทองคำเปลวแท้"], ["Imitation gold leaf", "ทองวิทยาศาสตร์"], ["Gold paint", "สีทอง"]], { only: true }), FRAME, FRAMED, HANG, SIGNED, YEAR, SUBJECT, CONDITION, WEIGHT, CARE] },
  { key: "monoprint", kind: "original", label: "One-off print", th: "ภาพพิมพ์ใบเดียว", specs: [SIZE,
    pick("technique", "Technique", "เทคนิค", [["Monotype", "โมโนไทป์"], ["Monoprint", "โมโนพริ้นต์"], ["Cyanotype", "ไซยาโนไทป์"], ["Hand-coloured print", "พิมพ์แล้วลงสีมือ"]], need), PAPER, GSM, INK, FRAME, FRAMED, SIGNED, YEAR, SUBJECT, CONDITION, CARE] },
  { key: "sculpture", kind: "original", label: "Sculpture", th: "ประติมากรรม", deep: true, runs: true, specs: [SIZE,
    pick("material", "Material", "วัสดุ", [["Wood", "ไม้"], ["Bronze", "สำริด"], ["Stone", "หิน"], ["Resin", "เรซิน"], ["Metal", "โลหะ"], ["Plaster", "ปูนปลาสเตอร์"], ["PLA", "พลาสติกพิมพ์ 3 มิติ"], ["Paper", "กระดาษ"]], need),
    pick("technique", "Technique", "เทคนิค", [["Carved", "แกะสลัก"], ["Cast", "หล่อ"], ["Modelled by hand", "ปั้นมือ"], ["3D printed", "พิมพ์ 3 มิติ"], ["Assembled", "ประกอบ"], ["Welded", "เชื่อม"]], need), WEIGHT, FINISH, PLACE, yes("stand", "Stand included", "มีฐานตั้ง"), SIGNED, YEAR, CONDITION, CARE] },
  { key: "ceramic", kind: "original", label: "Ceramic", th: "เซรามิก", deep: true, runs: true, specs: [SIZE,
    pick("material", "Clay", "เนื้อดิน", [["Stoneware", "สโตนแวร์"], ["Porcelain", "พอร์ซเลน"], ["Earthenware", "เอิร์ธเทนแวร์"], ["Terracotta", "ดินเผา"]], need), pick("technique", "Made by", "ขึ้นรูปด้วย", [["Wheel-thrown", "แป้นหมุน"], ["Hand-built", "ปั้นมือ"], ["Slip-cast", "หล่อน้ำดิน"]], need),
    text("glaze", "Glaze", "เคลือบ", "Celadon, matte"), pick("use", "Use", "ใช้งาน", [["Decoration only", "ตกแต่งเท่านั้น"], ["Safe for food", "ใส่อาหารได้"]], { only: true, need: true }), yes("lead_free", "Lead-free glaze", "เคลือบไร้สารตะกั่ว", { when: ["use", "Safe for food"] }), num("mouth_cm", "Mouth width", "ปากกว้าง", "cm", 0.1, 200), pick("fired", "Fired in", "เผาด้วย", [["Electric kiln", "เตาไฟฟ้า"], ["Gas kiln", "เตาแก๊ส"], ["Wood kiln", "เตาฟืน"], ["Raku", "รากุ"]]), yes("holds_water", "Holds water", "ใส่น้ำได้ไม่ซึม"), yes("dishwasher", "Dishwasher safe", "เข้าเครื่องล้างจานได้"), yes("microwave", "Microwave safe", "เข้าไมโครเวฟได้"), num("ml", "Holds", "ความจุ", "ml", 1, 100000), WEIGHT, SIGNED, YEAR, CONDITION, CARE] },
  { key: "textile", kind: "original", label: "Textile", th: "งานผ้า", runs: true, specs: [SIZE,
    pick("material", "Material", "วัสดุ", [["Cotton", "ฝ้าย"], ["Silk", "ไหม"], ["Wool", "ขนแกะ"], ["Linen", "ลินิน"], ["Hemp", "กัญชง"], ["Mixed yarn", "เส้นใยผสม"]], need), pick("technique", "Technique", "เทคนิค", [["Weaving", "ทอ"], ["Embroidery", "ปัก"], ["Batik", "บาติก"], ["Tie-dye", "มัดย้อม"], ["Tufting", "ทัฟติ้ง"], ["Quilting", "ควิลต์"]], need), pick("dye", "Dye", "การย้อม", [["Natural dye", "สีธรรมชาติ"], ["Chemical dye", "สีเคมี"], ["Not dyed", "ไม่ย้อม"]]), HANG, yes("hanger", "Rod or hanger included", "มีไม้แขวนมาด้วย"), yes("light", "Colours hold in daylight", "สีทนแสงแดดในบ้าน"), { ...MADE, label: "Woven or made in", th: "ทอหรือทำที่" }, SIGNED, YEAR, SUBJECT, CONDITION, WEIGHT, { ...CARE, example: "Hand wash cold, dry in shade" }] },

  { key: "clothing", kind: "original", label: "Clothing", th: "เสื้อผ้า", runs: true, thing: true, specs: [
    { ...SIZE, label: "Width × length, laid flat", th: "กว้าง (อก) × ยาว", hint: ["วัดตัววางราบ ถ้ามีหลายไซซ์ใส่ตารางด้านล่าง", "Laid flat. Several sizes? Fill in the size chart below"] },
    pick("garment", "What it is", "เป็นอะไร", [["T-shirt", "เสื้อยืด"], ["Shirt", "เชิ้ต"], ["Hoodie", "ฮู้ด"], ["Jacket", "แจ็กเก็ต"], ["Trousers", "กางเกง"], ["Skirt or dress", "กระโปรง เดรส"], ["Hat", "หมวก"], ["Socks", "ถุงเท้า"], ["Scarf", "ผ้าพันคอ"]], need),
    text("size_chart", "Size chart (width × length, cm)", "ตารางไซซ์ (กว้าง × ยาว ซม.)", "S 48×66, M 51×69, L 54×72, XL 57×75", { hint: ["คั่นแต่ละไซซ์ด้วยจุลภาค ลูกค้าเห็นเป็นตาราง", "Commas between sizes. Buyers see it as a table"] }),
    pick("material", "Fabric", "เนื้อผ้า", [["Cotton", "ฝ้าย"], ["Organic cotton", "ฝ้ายออร์แกนิก"], ["Linen", "ลินิน"], ["Denim", "ยีนส์"], ["Silk", "ไหม"], ["Wool", "ขนแกะ"], ["Polyester", "โพลีเอสเตอร์"], ["Cotton blend", "ฝ้ายผสม"]], need),
    pick("technique", "Made with", "ลายทำด้วย", [["Screen print", "สกรีนมือ"], ["DTG print", "พิมพ์ตรงลงผ้า DTG"], ["DTF transfer", "รีดฟิล์ม DTF"], ["Embroidery", "ปัก"], ["Hand-painted", "เพ้นต์มือ"], ["Batik", "บาติก"], ["Tie-dye", "มัดย้อม"], ["Cut and sewn", "ตัดเย็บเอง"], ["Plain", "ไม่มีลาย"]], need),
    num("fabric_gsm", "Fabric weight", "ความหนาผ้า", "gsm", 60, 900), pick("fit", "Fit", "ทรง", [["Regular", "พอดีตัว"], ["Oversized", "โอเวอร์ไซซ์"], ["Slim", "เข้ารูป"], ["Boxy", "กล่อง"], ["Free size", "ฟรีไซซ์"]]),
    pick("wash", "Washing", "การซัก", [["Machine wash, cold", "ซักเครื่อง น้ำเย็น"], ["Hand wash", "ซักมือ"], ["Dry clean", "ซักแห้ง"]]), MADE, CONDITION, CARE] },
  { key: "accessory", kind: "original", label: "Jewellery and accessories", th: "เครื่องประดับ พวงกุญแจ", deep: true, runs: true, thing: true, specs: [SIZE,
    pick("what", "What it is", "เป็นอะไร", [["Earrings", "ต่างหู"], ["Necklace", "สร้อยคอ"], ["Bracelet", "สร้อยข้อมือ"], ["Ring", "แหวน"], ["Brooch or pin", "เข็มกลัด"], ["Keyring", "พวงกุญแจ"], ["Bag", "กระเป๋า"], ["Phone charm", "สายห้อยโทรศัพท์"]], need),
    pick("material", "Material", "วัสดุ", [["Silver", "เงิน"], ["Brass", "ทองเหลือง"], ["Stainless steel", "สเตนเลส"], ["Gold plated", "ชุบทอง"], ["Ceramic", "เซรามิก"], ["Resin", "เรซิน"], ["Acrylic", "อะคริลิก"], ["Enamel", "ลงยา"], ["Beads", "ลูกปัด"], ["Canvas", "ผ้าแคนวาส"], ["Leather", "หนัง"]], need),
    pick("fastening", "Hook or clasp", "ตะขอ", [["Hook", "ตะขอเกี่ยว"], ["Stud", "ก้านเสียบ"], ["Clip-on", "แบบหนีบ"], ["Clasp", "ตะขอสร้อย"], ["Pin", "เข็ม"], ["Ring", "ห่วง"], ["None", "ไม่มี"]]), yes("nickel_free", "Nickel-free", "ไม่มีนิกเกิล ผิวแพ้ง่ายใส่ได้"), num("weight_g", "Weight of one piece", "น้ำหนักต่อชิ้น", "g", 0.1, 5000), text("strap", "Length of chain or strap", "ความยาวสายหรือโซ่", "45 cm + 5 cm"), yes("handmade", "Made by hand", "ทำมือ"), CARE] },
  { key: "art_toy", kind: "original", label: "Art toy and figure", th: "อาร์ตทอย ฟิกเกอร์", deep: true, runs: true, thing: true, specs: [SIZE,
    pick("material", "Material", "วัสดุ", [["Resin", "เรซิน"], ["Vinyl", "ไวนิล"], ["Soft vinyl (sofubi)", "โซฟุบิ"], ["PVC", "พีวีซี"], ["PLA", "พลาสติกพิมพ์ 3 มิติ"], ["Plush", "ผ้า ตุ๊กตานุ่ม"], ["Wood", "ไม้"], ["Ceramic", "เซรามิก"]], need),
    pick("technique", "Made by", "ทำด้วย", [["Cast", "หล่อ"], ["3D printed", "พิมพ์ 3 มิติ"], ["Hand-sculpted", "ปั้นมือ"], ["Sewn", "เย็บ"], ["Factory made", "ผลิตจากโรงงาน"]]), pick("paint", "Paint", "การลงสี", [["Painted by hand", "เพ้นต์มือ"], ["Airbrushed", "พ่นแอร์บรัช"], ["Coloured material", "สีในเนื้อ"], ["Unpainted", "ไม่ลงสี"]]),
    pick("series", "Sold as", "ขายแบบ", [["You choose the design", "เลือกแบบได้"], ["Blind box", "กล่องสุ่ม"], ["Full set", "ยกชุด"]], { only: true, need: true }), text("parts", "Moving or loose parts", "ชิ้นส่วนที่ขยับหรือถอดได้", "Head turns, hat comes off"), pick("box", "Box", "กล่อง", [["Original box", "มีกล่อง"], ["No box", "ไม่มีกล่อง"]]), pick("age", "Not for children under", "ไม่เหมาะกับเด็กต่ำกว่า", [["3 years", "3 ปี"], ["14 years", "14 ปี"], ["For any age", "ทุกวัย"]], { only: true }), SIGNED, YEAR, CONDITION] },
  { key: "object", kind: "original", label: "Design object", th: "ของออกแบบ ของแต่งบ้าน", deep: true, runs: true, thing: true, specs: [SIZE,
    pick("what", "What it is", "เป็นอะไร", [["Lamp", "โคมไฟ"], ["Vase", "แจกัน"], ["Desk object", "ของบนโต๊ะ"], ["Tray or bowl", "ถาด ชาม"], ["Clock", "นาฬิกา"], ["Mirror", "กระจก"], ["Furniture", "เฟอร์นิเจอร์"], ["Candle", "เทียน"]], need),
    pick("material", "Material", "วัสดุ", [["Wood", "ไม้"], ["Metal", "โลหะ"], ["Glass", "แก้ว"], ["Concrete", "คอนกรีต"], ["PLA", "พลาสติกพิมพ์ 3 มิติ"], ["PETG", "พลาสติก PETG"], ["Acrylic", "อะคริลิก"], ["Resin", "เรซิน"], ["Paper", "กระดาษ"], ["Rattan", "หวาย"]], need),
    pick("technique", "Made by", "ทำด้วย", [["3D printed", "พิมพ์ 3 มิติ"], ["Cast", "หล่อ"], ["Turned", "กลึง"], ["Blown", "เป่า"], ["Hand-built", "ทำมือ"], ["Laser cut", "ตัดเลเซอร์"]]), pick("power", "Power", "ไฟฟ้า", [["No power", "ไม่ใช้ไฟ"], ["Plug, 220 V", "ปลั๊ก 220 V"], ["USB", "USB"], ["Battery", "แบตเตอรี่"]], { only: true, need: true }),
    text("bulb", "Bulb", "หลอดไฟ", "E27, up to 10 W LED, included", { when: ["power", "Plug, 220 V", "USB", "Battery"] }), text("cable", "Cable", "สายไฟ", "1.8 m with a switch", { when: ["power", "Plug, 220 V", "USB"] }), yes("waterproof", "Holds water", "ใส่น้ำได้"), pick("assembly", "Assembly", "การประกอบ", [["Ready to use", "ใช้ได้เลย"], ["You put it together", "ต้องประกอบเอง"]], { only: true }), WEIGHT, PLACE, FINISH, CONDITION, CARE] },
  { key: "art_print", kind: "print", label: "Art print", th: "ภาพพิมพ์ศิลปะ", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Giclée", "จีเคล"], ["Digital print", "พิมพ์ดิจิทัล"], ["Offset", "ออฟเซ็ต"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]], need), PAPER, text("paper_brand", "Paper brand", "ยี่ห้อกระดาษ", "Hahnemühle Photo Rag"), GSM, FINISH, INK, num("lasts", "Colours last about", "สีอยู่ได้ราว", "years", 1, 300), COLOURS, BORDER, SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, text("printer", "Printed by", "พิมพ์โดย", "Me, in my studio"), MADE, CARE] },
  { key: "handmade_print", kind: "print", label: "Handmade print", th: "ภาพพิมพ์มือ", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Screen print", "ซิลค์สกรีน"], ["Linocut", "แกะยาง"], ["Woodcut", "แกะไม้"], ["Etching", "กัดกรด"], ["Lithograph", "ภาพพิมพ์หิน"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]], need), PAPER, GSM, INK, COLOURS, BORDER, SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, text("printer", "Printed by", "พิมพ์โดย", "Me, in my studio"), MADE, CARE] },
  { key: "poster", kind: "print", label: "Poster", th: "โปสเตอร์", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Offset", "ออฟเซ็ต"], ["Digital print", "พิมพ์ดิจิทัล"], ["Risograph", "รีโซกราฟ"], ["Screen print", "ซิลค์สกรีน"]], need), PAPER, { ...GSM, hint: ["โปสเตอร์ 150–200", "Posters 150–200"] }, FINISH, COLOURS, BORDER, pick("folded", "Sent as", "ส่งแบบ", [["Rolled", "ม้วน"], ["Flat", "แผ่นเรียบ"], ["Folded", "พับ"]], { only: true }), SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, MADE, CARE] },
  { key: "photo_print", kind: "print", label: "Photo print", th: "ภาพถ่าย", specs: [SIZE,
    pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Pigment inkjet", "อิงก์เจ็ตพิกเมนต์"], ["C-print", "อัดภาพสี"], ["Silver gelatin", "อัดภาพขาวดำ"], ["Cyanotype", "ไซยาโนไทป์"], ["Digital print", "พิมพ์ดิจิทัล"]], need), PAPER, GSM, FINISH, BORDER, text("taken", "Taken in", "ถ่ายที่ไหน เมื่อไร", "Chiang Mai, 2024"), pick("camera", "Shot on", "ถ่ายด้วย", [["Digital", "ดิจิทัล"], ["Film 35 mm", "ฟิล์ม 35"], ["Medium format film", "ฟิล์มกลาง"], ["Phone", "มือถือ"]]), text("lab", "Printed at", "อัดที่แล็บ", "My lab in Bangkok"), text("film", "Film", "ฟิล์มที่ใช้", "Kodak Portra 400", { when: ["camera", "Film 35 mm", "Medium format film"] }), SIGNED, NUMBERED, FRAME, FRAMED, SUBJECT, YEAR, MADE, CARE] },
  { key: "card", kind: "print", label: "Postcard or card", th: "โปสต์การ์ด การ์ด", specs: [SIZE, PIECES, { ...PAPER, need: false }, { ...GSM, hint: undefined }, FINISH, pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Digital print", "พิมพ์ดิจิทัล"], ["Offset", "ออฟเซ็ต"], ["Risograph", "รีโซกราฟ"], ["Letterpress", "เลตเตอร์เพรส"]]), pick("fold", "Shape", "แบบ", [["Flat", "แผ่นเดียว"], ["Folded", "พับ"]], { only: true }), yes("envelope", "Envelopes included", "มีซอง"), text("back", "On the back", "ด้านหลัง", "Lines for an address"), SUBJECT, MADE] },
  { key: "sticker", kind: "print", label: "Sticker", th: "สติกเกอร์", specs: [{ ...SIZE, label: "Size of the sheet or sticker", th: "ขนาดแผ่น หรือดวงเดียว" }, PIECES, text("each", "Size of each design", "ขนาดแต่ละลาย", "4–6 cm"), COUNT("Different designs", "จำนวนลาย"), pick("material", "Material", "วัสดุ", [["Vinyl", "ไวนิล"], ["Paper", "กระดาษ"], ["Clear PET", "PET ใส"], ["Holographic", "โฮโลแกรม"], ["Washi", "วาชิ"]], need), FINISH, pick("cut", "Cut", "การตัด", [["Die-cut", "ไดคัตทีละชิ้น"], ["Kiss-cut sheet", "ลอกจากแผ่น"], ["Not cut", "ไม่ตัด"]], { only: true }), yes("waterproof", "Waterproof", "กันน้ำ"), yes("sun", "Holds up in the sun", "ทนแดด"), yes("dishwasher", "Dishwasher safe", "เข้าเครื่องล้างจานได้"), yes("removable", "Comes off cleanly", "ลอกไม่ทิ้งคราบ"), SUBJECT, MADE] },
  { key: "book", kind: "print", label: "Zine or art book", th: "ซีน หนังสือศิลปะ", specs: [SIZE, num("pages", "Pages", "จำนวนหน้า", "", 2, 2000, need), pick("binding", "Binding", "เข้าเล่ม", [["Saddle stitch", "เย็บมุงหลังคา"], ["Perfect bound", "ไสกาว"], ["Hardcover", "ปกแข็ง"], ["Japanese stitch", "เย็บแบบญี่ปุ่น"], ["Spiral", "ห่วง"], ["Folded", "พับ"]], need), { ...PAPER, label: "Inside paper", th: "กระดาษเนื้อใน", need: false }, { ...GSM, hint: undefined }, text("cover", "Cover", "ปก", "Art card 300 gsm, matte"), pick("technique", "Print technique", "เทคนิคการพิมพ์", [["Offset", "ออฟเซ็ต"], ["Digital print", "พิมพ์ดิจิทัล"], ["Risograph", "รีโซกราฟ"]]), pick("colour_mode", "Colour", "สี", [["Full colour", "สี่สี"], ["Black and white", "ขาวดำ"], ["Spot colours", "สีพิเศษ"]]), { key: "language", label: "Language", th: "ภาษา", type: "many", options: [["Thai", "ไทย"], ["English", "อังกฤษ"], ["Chinese", "จีน"], ["Japanese", "ญี่ปุ่น"], ["No words", "ไม่มีตัวหนังสือ"]] }, SIGNED, NUMBERED, SUBJECT, YEAR, text("isbn", "ISBN", "ISBN", "978-…"), MADE] },

  { key: "printable", kind: "digital", label: "Printable art", th: "ไฟล์พิมพ์เอง", specs: [FORMATS, LICENCE, { ...SIZE, label: "Prints up to", th: "พิมพ์ได้ใหญ่สุด" }, text("sizes", "Sizes included", "มีขนาดไหนให้บ้าง", "A4, A3, 30 × 40 cm"), text("paper_tip", "Best printed on", "แนะนำกระดาษ", "Matte paper, 200 gsm or more"), DPI, PIXELS, COLOUR_MODE, FILES, MB, HELP, SUBJECT] },
  { key: "wallpaper", kind: "digital", label: "Wallpaper", th: "วอลเปเปอร์", specs: [FORMATS, LICENCE, { key: "devices", label: "Made for", th: "ใช้กับ", type: "many", need: true, options: [["Phone", "มือถือ"], ["Tablet", "แท็บเล็ต"], ["Computer", "คอมพิวเตอร์"], ["Watch", "นาฬิกา"]] }, COUNT("Pictures", "จำนวนภาพ"), pick("screen", "Screen", "หน้าจอ", [["Lock screen", "ล็อก"], ["Home screen", "โฮม"], ["Both", "ทั้งคู่"]], { only: true }), PIXELS, FILES, MB, SUBJECT] },
  { key: "brushes", kind: "digital", label: "Brushes and textures", th: "แปรง พื้นผิว", specs: [FORMATS, LICENCE, { ...SOFTWARE, need: true }, pick("what", "What it is", "เป็นอะไร", [["Brushes", "แปรง"], ["Textures", "พื้นผิว"], ["Both", "ทั้งสองอย่าง"]], { only: true, need: true }), COUNT("Brushes or textures", "จำนวนแปรงหรือพื้นผิว"), text("kinds", "What is in it", "มีแบบไหนบ้าง", "12 ink, 8 pencil, 5 grain"), yes("pressure", "Reacts to pen pressure", "น้ำหนักมือมีผล", { when: ["what", "Brushes", "Both"] }), { ...PIXELS, when: ["what", "Textures", "Both"] }, yes("seamless", "Repeats without a seam", "ต่อกันไร้รอยต่อ", { when: ["what", "Textures", "Both"] }), FILES, MB, HELP] },
  { key: "graphics", kind: "digital", label: "Graphics", th: "กราฟิก ภาพประกอบ", specs: [FORMATS, LICENCE, COUNT("Pictures or patterns", "จำนวนภาพหรือลาย"), yes("seamless", "Repeats without a seam", "ต่อกันไร้รอยต่อ"), FILES, SOFTWARE, PIXELS, COLOUR_MODE, CLEAR, LAYERS, MB, HELP, SUBJECT] },
  { key: "template", kind: "digital", label: "Template", th: "เทมเพลต ม็อกอัป", specs: [FORMATS, LICENCE, { ...SOFTWARE, need: true, example: "Canva, Photoshop, Notion" }, COUNT("Pages", "จำนวนหน้า"), pick("canva", "Canva plan", "ใช้กับ Canva แบบ", [["Free is enough", "แบบฟรีก็ใช้ได้"], ["Needs Pro", "ต้องมี Pro"], ["Not a Canva file", "ไม่ใช่ไฟล์ Canva"]], { only: true }), LANGS, FILES, PIXELS, COLOUR_MODE, LAYERS, text("fonts", "Fonts used", "ฟอนต์ที่ใช้", "Free Google fonts, links inside"), MB, HELP] },
  { key: "font", kind: "digital", label: "Font", th: "ฟอนต์", specs: [FORMATS, LICENCE, { key: "language", label: "Letters", th: "ตัวอักษร", type: "many", need: true, options: [["Thai", "ไทย"], ["Latin", "อังกฤษ"], ["Numbers", "ตัวเลข"], ["Symbols", "สัญลักษณ์"]] }, num("styles", "Styles", "จำนวนน้ำหนัก", "", 1, 200), num("glyphs", "Glyphs", "จำนวนอักขระ", "", 1, 100000), pick("loops", "Thai letters", "ตัวไทยแบบ", [["With loops", "มีหัว"], ["Without loops", "ไม่มีหัว"], ["Both", "มีทั้งสองแบบ"]], { only: true, when: ["language", "Thai"] }), yes("vowels", "Thai vowels and tones sit right", "สระวรรณยุกต์ไม่ลอย ไม่ซ้อน", { when: ["language", "Thai"] }), num("seats", "Computers per licence", "ลงได้กี่เครื่อง", "", 1, 1000), yes("logo", "May be used in a logo", "ใช้ทำโลโก้ได้"), yes("variable", "Variable font", "ปรับน้ำหนักได้"), yes("webfont", "May be used on websites", "ใช้บนเว็บได้"), MB, HELP] },
];

export const categoryOf = (key: string) => CATEGORIES.find((c) => c.key === key);
/** Can a work of this type go in this category? */
export const fitsKind = (c: Category, kind: string) => c.kind === kind || (!!c.runs && kind === "print");
/** What somebody typed, as a bare number: "1,200 บาท" is 1200, "2569" as a year is 2026. Words stay as they are, so they show as wrong. */
export function plain(v: unknown, spec?: Spec): string {
  const t = String(v ?? "").trim().replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 3664)).replace(/(\d),(?=\d{3})/g, "$1");
  const n = t.match(/^(?:พ\.?ศ\.?|ค\.?ศ\.?)?\s*(\d+(?:\.\d+)?)\s*[^\d\s.–-]*\.?$/)?.[1] ?? t;
  return spec?.key === "year" && Number(n) > 2400 && Number(n) < 2700 ? String(Number(n) - 543) : n;
}
/** Words people type for the same thing, Thai and English. Added to what a search looks through. */
const ALSO: Record<string, string> = {
  painting: "ภาพวาด จิตรกรรม paint canvas ผ้าใบ", drawing: "ลายเส้น สเก็ตช์ sketch", sculpture: "รูปปั้น ปั้น statue", ceramic: "แก้ว จาน ชาม ถ้วย mug cup pottery", textile: "ผ้าทอ weaving fabric",
  clothing: "เสื้อ เสื้อยืด tshirt t-shirt tee shirt hoodie แฟชั่น fashion", accessory: "ต่างหู สร้อย แหวน พวงกุญแจ jewelry keychain", art_toy: "อาร์ตทอย ของเล่น โมเดล ฟิกเกอร์ art toy arttoy figure figurine", object: "โคมไฟ แจกัน ของแต่งบ้าน lamp vase decor design",
  art_print: "พริ้นท์ ปริ้น print", handmade_print: "ซิลค์สกรีน พิมพ์มือ silkscreen", poster: "โปสเตอร์", photo_print: "รูปถ่าย photo photography", card: "โปสการ์ด โปสต์การ์ด postcard การ์ด", sticker: "สติ๊กเกอร์ สติกเกอร์", book: "หนังสือ ซีน zine artbook",
};
export const alsoCalled = (key: string) => ALSO[key] ?? "";
/** "Original", "Print", or "Edition" for things that are not on paper. */
export const kindName = (l: Record<string, any>) => (l.kind === "print" && categoryOf(l.category ?? "")?.kind === "original" ? "Edition" : KIND[l.kind]);
export const catName = (c: Category) => tx(`${c.label} · ${c.th}`, c.label);

/** Paper sizes people know by name, in centimetres. */
export const SHEETS: [string, number, number][] = [["A6", 10.5, 14.8], ["A5", 14.8, 21], ["A4", 21, 29.7], ["A3", 29.7, 42], ["A2", 42, 59.4], ["A1", 59.4, 84.1], ["30 × 40", 30, 40], ["50 × 70", 50, 70]];
export const size = (s: Specs) => [s.w, s.h, s.d].map((v) => Number(plain(v)));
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
export const asked = (c: Category, s: Specs) => c.specs.filter((x) => !x.when || x.when.slice(1).some((w) => ([] as string[]).concat((s[x.when![0]] as string[] | string | undefined) ?? "").includes(w)));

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
  if (spec.type === "num") {
    const n = Number(plain(s[spec.key], spec));
    if (Number.isNaN(n)) return tx(`ใส่ตัวเลขอย่างเดียว เช่น ${spec.key === "year" ? 2026 : Math.max(spec.min!, 10)}`, `Numbers only, like ${spec.key === "year" ? 2026 : Math.max(spec.min!, 10)}`);
    const say = (x: number) => (spec.key === "year" ? String(x) : x.toLocaleString("en"));
    return n >= spec.min! && n <= spec.max! ? "" : `${say(spec.min!)} – ${say(spec.max!)}`;
  }
  return "";
}

/** Only answers that belong to the category, numbers as numbers, nothing empty. */
export function clean(c: Category, s: Specs): Specs {
  const out: Specs = {};
  for (const x of asked(c, s)) {
    if (x.type === "size") { for (const k of c.deep ? ["w", "h", "d"] : ["w", "h"]) if (Number(plain(s[k])) > 0) out[k] = Number(plain(s[k])); }
    else if (filled(x, s)) out[x.key] = x.type === "num" ? Number(plain(s[x.key], x)) : typeof s[x.key] === "string" ? String(s[x.key]).trim().slice(0, 200) : s[x.key];
  }
  return out;
}
