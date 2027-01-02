/** Every kind of work the shop can hold, made up, for the owner's "Add mock works" button. PREVIEW ONLY. Titles carry [BOT-TEST] so they can be told apart. */
import { WHO } from "./people.js";
import { list } from "./seed.js";

/** @type {{ shop: string, works: any[] }[]} */
const SHOPS = [
  { shop: "Tawan Atelier", works: [
    {"kind": "original", "title": "แสงสุดท้ายที่เชียงดาว", "story": "สีน้ำมันบนผ้าใบ วาดหน้างานสามเย็น\nOil on canvas, painted on site.", "category": "painting", "specs": {"w": 60, "h": 80, "d": 3, "technique": "Oil", "surface": "Canvas", "year": 2026}, "medium": "Oil on canvas", "size": "60 × 80 × 3 cm", "img": "mock-11", "baht": 18500, "ship": 450, "g": 4200},
    {"kind": "original", "title": "Blue Room No. 4", "story": "อะคริลิกบนไม้ ชุดห้องสีน้ำเงิน", "category": "painting", "specs": {"w": 30, "h": 40, "d": 2, "technique": "Acrylic", "surface": "Wood panel", "frame": "Framed"}, "medium": "Acrylic on wood panel", "size": "30 × 40 × 2 cm", "img": "mock-12", "baht": 6900, "ship": 250, "g": 1800},
    {"kind": "original", "title": "ดอกไม้หลังบ้าน", "story": "สีน้ำ ใบเดียวในโลก", "category": "painting", "specs": {"w": 21, "h": 29.7, "technique": "Watercolour", "surface": "Paper"}, "medium": "Watercolour on paper", "size": "A4 · 21 × 29.7 cm", "img": "mock-13", "baht": 1450, "ship": 80, "g": 300},
    {"kind": "original", "title": "แมวนอนกลางวัน", "story": "หมึกบนกระดาษสา", "category": "drawing", "specs": {"w": 29.7, "h": 42, "technique": "Ink", "paper": "Mulberry paper"}, "medium": "Ink on mulberry paper", "size": "A3 · 29.7 × 42 cm", "img": "mock-14", "baht": 950, "ship": 80, "g": 250},
    {"kind": "original", "title": "Threads of the City", "story": "คอลลาจกระดาษ ด้าย และทองคำเปลว", "category": "mixed_media", "specs": {"w": 50, "h": 70, "d": 4, "technique": "Paper, thread and gold leaf", "surface": "Canvas"}, "medium": "Paper, thread and gold leaf on canvas", "size": "50 × 70 × 4 cm", "img": "mock-15", "baht": 32000, "ship": 600, "g": 3800},
    {"kind": "original", "title": "Monotype: Low Tide", "story": "โมโนไทป์ พิมพ์ได้ใบเดียว", "category": "monoprint", "specs": {"w": 30, "h": 40, "technique": "Monotype", "paper": "Cotton paper"}, "medium": "Monotype on cotton paper", "size": "30 × 40 cm", "img": "mock-16", "baht": 2800, "ship": 120, "g": 350},
  ] },
  { shop: "Press Room BKK", works: [
    {"kind": "print", "title": "Night Market", "story": "ซิลค์สกรีน 5 สี พิมพ์มือ 30 ใบ เซ็นและเขียนเลข", "category": "handmade_print", "specs": {"w": 42, "h": 59.4, "technique": "Screen print", "paper": "Cotton paper", "colours": 5}, "medium": "Screen print on cotton paper", "size": "A2 · 42 × 59.4 cm", "img": "mock-21", "baht": 2400, "ship": 120, "more": 20, "g": 450, "of": 30, "stock": 30},
    {"kind": "print", "title": "Lino Cat", "story": "แกะยาง พิมพ์มือ เหลือ 3 ใบสุดท้าย", "category": "handmade_print", "specs": {"w": 21, "h": 29.7, "technique": "Linocut", "paper": "Japanese paper"}, "medium": "Linocut on Japanese paper", "size": "A4 · 21 × 29.7 cm", "img": "mock-22", "baht": 690, "ship": 60, "more": 10, "g": 150, "of": 12, "stock": 3},
    {"kind": "print", "title": "The One Etching", "story": "กัดกรด พิมพ์ใบเดียวแล้วทำลายแม่พิมพ์", "category": "handmade_print", "specs": {"w": 20, "h": 28, "technique": "Etching", "paper": "Cotton paper"}, "medium": "Etching on cotton paper", "size": "20 × 28 cm", "img": "mock-23", "baht": 8800, "ship": 150, "g": 300, "of": 1, "stock": 1},
    {"kind": "print", "title": "Mountain Study", "story": "จีเคล เลือกขนาดและกระดาษได้", "category": "art_print", "specs": {"w": 21, "h": 29.7, "technique": "Giclée", "paper": "Cotton paper"}, "medium": "Giclée on cotton paper", "size": "A4 · 21 × 29.7 cm", "img": "mock-24", "ship": 90, "more": 15, "g": 300, "options": [{"name": "Size", "values": ["A4", "A3", "A2"]}, {"name": "Paper", "values": ["Cotton", "Matte"]}], "each": [{"pick": ["A4", "Cotton"], "baht": 790, "of": 50, "cm": [21, 29.7]}, {"pick": ["A4", "Matte"], "baht": 590, "of": 50, "cm": [21, 29.7]}, {"pick": ["A3", "Cotton"], "baht": 1190, "of": 50, "cm": [29.7, 42]}, {"pick": ["A3", "Matte"], "baht": 990, "of": 50, "cm": [29.7, 42]}, {"pick": ["A2", "Cotton"], "baht": 2090, "of": 20, "cm": [42, 59.4]}, {"pick": ["A2", "Matte"], "baht": 1890, "of": 20, "cm": [42, 59.4]}]},
    {"kind": "print", "title": "Open Garden", "story": "พิมพ์ดิจิทัล ไม่จำกัดจำนวน พิมพ์ตามสั่ง", "category": "art_print", "specs": {"w": 29.7, "h": 42, "technique": "Digital print", "paper": "Fine art paper"}, "medium": "Digital print on fine art paper", "size": "A3 · 29.7 × 42 cm", "img": "mock-25", "baht": 450, "ship": 60, "more": 10, "g": 250},
    {"kind": "print", "title": "Riso Suns", "story": "รีโซกราฟ 3 สี 100 ใบ", "category": "handmade_print", "specs": {"w": 29.7, "h": 42, "technique": "Risograph", "paper": "Uncoated paper", "colours": 3}, "medium": "Risograph on uncoated paper", "size": "A3 · 29.7 × 42 cm", "img": "mock-26", "baht": 380, "ship": 60, "more": 10, "g": 200, "of": 100, "stock": 40},
  ] },
  { shop: "Paper Post", works: [
    {"kind": "print", "title": "โปสการ์ดเมืองเก่า ชุด 6 ใบ", "story": "ภาพวาด 6 เมือง ส่งหาเพื่อนได้เลย", "category": "card", "specs": {"w": 10.5, "h": 14.8, "pieces": 6}, "medium": "Postcard or card, set of 6", "size": "A6 · 10.5 × 14.8 cm", "img": "mock-31", "baht": 120, "ship": 30, "more": 5, "g": 80},
    {"kind": "print", "title": "Postcard single: Hello Cat", "story": "ใบเดียว เลือกแบบได้", "category": "card", "specs": {"w": 10.5, "h": 14.8, "pieces": 1}, "medium": "Postcard or card", "size": "A6 · 10.5 × 14.8 cm", "img": "mock-32", "ship": 20, "more": 2, "g": 20, "options": [{"name": "Design", "values": ["Cat", "Sun", "Flower", "City"]}], "each": [{"pick": ["Cat"], "baht": 25, "stock": 200}, {"pick": ["Sun"], "baht": 25, "stock": 200}, {"pick": ["Flower"], "baht": 25, "stock": 200}, {"pick": ["City"], "baht": 25, "stock": 200}]},
    {"kind": "print", "title": "สติกเกอร์แมว 9 ดวง", "story": "ไวนิลกันน้ำ ติดโน้ตบุ๊กได้", "category": "sticker", "specs": {"w": 14.8, "h": 21, "pieces": 9, "material": "Vinyl"}, "medium": "Vinyl, set of 9", "size": "A5 · 14.8 × 21 cm", "img": "mock-33", "baht": 89, "ship": 20, "more": 3, "g": 30, "stock": 150},
    {"kind": "print", "title": "Holo Sticker: Big Sun", "story": "โฮโลแกรม ดวงใหญ่ดวงเดียว", "category": "sticker", "specs": {"w": 8, "h": 8, "pieces": 1, "material": "Holographic"}, "medium": "Holographic", "size": "8 × 8 cm", "img": "mock-34", "baht": 45, "ship": 20, "more": 2, "g": 15, "stock": 80},
    {"kind": "print", "title": "Exhibition Poster 2026", "story": "โปสเตอร์ออฟเซ็ต ม้วนส่งในหลอด", "category": "poster", "specs": {"w": 50, "h": 70, "technique": "Offset", "paper": "Art card"}, "medium": "Offset on art card", "size": "50 × 70 cm", "img": "mock-35", "baht": 290, "ship": 70, "more": 10, "g": 350, "stock": 60},
    {"kind": "print", "title": "โปสเตอร์ลายดอก เลือกขนาด", "story": "สามขนาด กระดาษด้าน", "category": "poster", "specs": {"w": 29.7, "h": 42, "technique": "Digital print", "paper": "Art card"}, "medium": "Digital print on art card", "size": "A3 · 29.7 × 42 cm", "img": "mock-36", "ship": 70, "more": 10, "g": 300, "options": [{"name": "Size", "values": ["A3", "A2", "50 × 70 cm"]}], "each": [{"pick": ["A3"], "baht": 220, "stock": 25, "cm": [29.7, 42]}, {"pick": ["A2"], "baht": 350, "stock": 25, "cm": [42, 59.4]}, {"pick": ["50 × 70 cm"], "baht": 490, "stock": 25, "cm": [50, 70]}]},
  ] },
  { shop: "Moji Toy Lab", works: [
    {"kind": "print", "title": "Moji Bear อาร์ตทอย", "story": "เรซินหล่อมือ สูง 12 ซม. 50 ตัว มีเลขใต้เท้า", "category": "art_toy", "specs": {"w": 9, "h": 12, "d": 8, "material": "Resin", "technique": "Cast", "paint": "Painted by hand", "series": "You choose the design"}, "medium": "Resin, cast", "size": "9 × 12 × 8 cm", "img": "mock-41", "baht": 1290, "ship": 80, "more": 30, "g": 480, "of": 50, "stock": 50},
    {"kind": "print", "title": "Moji Rabbit เลือกสี", "story": "PLA พิมพ์สามมิติ เลือกได้ 4 สี", "category": "art_toy", "specs": {"w": 8, "h": 16, "d": 7, "material": "PLA", "technique": "3D printed", "series": "You choose the design"}, "medium": "PLA, 3D printed", "size": "8 × 16 × 7 cm", "img": "mock-42", "ship": 70, "more": 25, "g": 300, "options": [{"name": "Colour", "values": ["Orange", "Mint", "Cream", "Black"]}], "each": [{"pick": ["Orange"], "baht": 690, "stock": 20}, {"pick": ["Mint"], "baht": 690, "stock": 20}, {"pick": ["Cream"], "baht": 690, "stock": 20}, {"pick": ["Black"], "baht": 890, "of": 10, "stock": 10}]},
    {"kind": "original", "title": "One-Eye Monster 1/1", "story": "ปั้นมือ เพนต์มือ มีตัวเดียว", "category": "art_toy", "specs": {"w": 14, "h": 18, "d": 12, "material": "Resin", "technique": "Hand-sculpted", "paint": "Painted by hand", "series": "You choose the design"}, "medium": "Resin, modelled by hand", "size": "14 × 18 × 12 cm", "img": "mock-43", "baht": 5900, "ship": 150, "g": 900},
    {"kind": "print", "title": "Blind Box: Moji Farm", "story": "สุ่ม 1 จาก 6 แบบ ไม่บอกลาย", "category": "art_toy", "specs": {"w": 5, "h": 7, "d": 5, "material": "PVC", "technique": "Factory made", "series": "Blind box"}, "medium": "Resin, cast", "size": "5 × 7 × 5 cm", "img": "mock-44", "baht": 350, "ship": 45, "more": 10, "g": 120, "stock": 120},
    {"kind": "print", "title": "Tiny Dragon Kit", "story": "ชุดประกอบเอง ไม่ทาสี", "category": "art_toy", "specs": {"w": 10, "h": 9, "d": 6, "material": "PLA", "technique": "3D printed", "paint": "Unpainted", "series": "You choose the design"}, "medium": "PLA, 3D printed", "size": "10 × 9 × 6 cm", "img": "mock-45", "baht": 490, "ship": 50, "more": 15, "g": 180},
    {"kind": "print", "title": "Moji Keychain", "story": "พวงกุญแจอะคริลิกสองหน้า", "category": "accessory", "specs": {"w": 4, "h": 6, "what": "Keyring", "material": "Acrylic", "fastening": "Ring"}, "medium": "Clear PET", "size": "4 × 6 cm", "img": "mock-46", "baht": 150, "ship": 25, "more": 3, "g": 25, "stock": 100, "ask": {"ask": "Name on the back", "ask_max": 12, "ask_must": true}},
  ] },
  { shop: "Thread & Tee", works: [
    {"kind": "print", "title": "เสื้อยืด Suns", "story": "ผ้าฝ้าย 220 แกรม สกรีนมือ เลือกสีและไซซ์", "category": "clothing", "specs": {"w": 52, "h": 70, "garment": "T-shirt", "material": "Cotton", "technique": "Screen print", "fabric_gsm": 220, "fit": "Regular", "size_chart": "S 48×66, M 51×69, L 54×72, XL 57×75"}, "medium": "Cotton, embroidery", "size": "52 × 70 cm", "img": "mock-51", "ship": 50, "more": 15, "g": 280, "options": [{"name": "Colour", "values": ["Cream", "Black"]}, {"name": "Size", "values": ["S", "M", "L", "XL"]}], "each": [{"pick": ["Cream", "S"], "baht": 590, "stock": 2}, {"pick": ["Cream", "M"], "baht": 590, "stock": 12}, {"pick": ["Cream", "L"], "baht": 590, "stock": 12}, {"pick": ["Cream", "XL"], "baht": 640, "stock": 12}, {"pick": ["Black", "S"], "baht": 590, "stock": 2}, {"pick": ["Black", "M"], "baht": 590, "stock": 12}, {"pick": ["Black", "L"], "baht": 590, "stock": 12}, {"pick": ["Black", "XL"], "baht": 640, "stock": 12}]},
    {"kind": "print", "title": "Hoodie: Night City", "story": "ฮู้ดหนา 380 แกรม", "category": "clothing", "specs": {"w": 60, "h": 72, "garment": "Hoodie", "material": "Cotton blend", "technique": "DTG print", "fabric_gsm": 380, "fit": "Oversized", "size_chart": "M 58×68, L 61×71, XL 64×74"}, "medium": "Cotton, embroidery", "size": "60 × 72 cm", "img": "mock-52", "ship": 80, "more": 40, "g": 750, "options": [{"name": "Size", "values": ["M", "L", "XL"]}], "each": [{"pick": ["M"], "baht": 1490, "of": 30, "stock": 10}, {"pick": ["L"], "baht": 1490, "of": 30, "stock": 10}, {"pick": ["XL"], "baht": 1490, "of": 30, "stock": 10}]},
    {"kind": "print", "title": "ถุงผ้า Garden", "story": "ผ้าแคนวาสดิบ พิมพ์ลายสวน", "category": "accessory", "specs": {"w": 36, "h": 40, "what": "Bag", "material": "Canvas"}, "medium": "Cotton, embroidery", "size": "36 × 40 cm", "img": "mock-53", "baht": 290, "ship": 40, "more": 10, "g": 180, "stock": 70},
    {"kind": "print", "title": "Silk Scarf: Tide", "story": "ผ้าไหมพิมพ์ลาย 80 ผืน", "category": "clothing", "specs": {"w": 90, "h": 90, "garment": "Scarf", "material": "Silk", "technique": "DTG print"}, "medium": "Silk, batik", "size": "90 × 90 cm", "img": "mock-54", "baht": 2200, "ship": 50, "more": 10, "g": 120, "of": 80, "stock": 25},
    {"kind": "original", "title": "ผ้าทอผนัง น่าน", "story": "ทอมือ ย้อมคราม ผืนเดียว", "category": "textile", "specs": {"w": 70, "h": 110, "material": "Cotton", "technique": "Weaving", "dye": "Natural dye"}, "medium": "Cotton, weaving", "size": "70 × 110 cm", "img": "mock-55", "baht": 7800, "ship": 180, "g": 1400},
    {"kind": "original", "title": "แจ็กเก็ตปักมือ 1/1", "story": "ยีนส์วินเทจ ปักหน้าเสือทั้งหลัง ตัวเดียว", "category": "clothing", "specs": {"w": 58, "h": 68, "garment": "Jacket", "material": "Denim", "technique": "Embroidery"}, "medium": "Cotton, embroidery", "size": "58 × 68 cm", "img": "mock-56", "baht": 12500, "ship": 120, "g": 1100},
  ] },
  { shop: "Clay House", works: [
    {"kind": "original", "title": "แจกันเคลือบเถ้า", "story": "ขึ้นแป้นหมุน เผา 1,250 องศา ใบเดียว", "category": "ceramic", "specs": {"w": 16, "h": 28, "d": 16, "material": "Stoneware", "technique": "Wheel-thrown", "use": "Decoration only"}, "medium": "Stoneware, wheel-thrown", "size": "16 × 28 × 16 cm", "img": "mock-61", "baht": 3200, "ship": 180, "g": 1900},
    {"kind": "original", "title": "Painted Vase: Hills", "story": "เพนต์ใต้เคลือบ", "category": "ceramic", "specs": {"w": 18, "h": 30, "d": 18, "material": "Porcelain", "technique": "Hand-built", "use": "Decoration only"}, "medium": "Porcelain, hand-built", "size": "18 × 30 × 18 cm", "img": "mock-62", "baht": 5400, "ship": 200, "g": 2100},
    {"kind": "print", "title": "แก้วกาแฟ สองสี", "ask": {"ask": "Name under the cup", "ask_max": 20}, "story": "ใส่ไมโครเวฟได้ เลือกสีได้", "category": "ceramic", "specs": {"w": 9, "h": 10, "d": 9, "material": "Stoneware", "technique": "Slip-cast", "use": "Safe for food", "lead_free": true}, "medium": "Stoneware, slip-cast", "size": "9 × 10 × 9 cm", "img": "mock-63", "ship": 70, "more": 35, "g": 520, "options": [{"name": "Colour", "values": ["Brick", "Ocean", "Sand"]}], "each": [{"pick": ["Brick"], "baht": 420, "stock": 15}, {"pick": ["Ocean"], "baht": 420, "stock": 15}, {"pick": ["Sand"], "baht": 420, "stock": 15}]},
    {"kind": "print", "title": "จานเพนต์ลายหน้า", "story": "จานตกแต่ง 25 ใบ", "category": "ceramic", "specs": {"w": 24, "h": 24, "d": 3, "material": "Earthenware", "technique": "Hand-built", "use": "Decoration only"}, "medium": "Earthenware, hand-built", "size": "24 × 24 × 3 cm", "img": "mock-64", "baht": 1150, "ship": 90, "more": 40, "g": 800, "of": 25, "stock": 8},
    {"kind": "original", "title": "Tea Bowl (small crack)", "story": "มีรอยร้าวเล็กที่ฐาน ราคาพิเศษ", "category": "ceramic", "specs": {"w": 12, "h": 8, "d": 12, "material": "Stoneware", "technique": "Wheel-thrown", "use": "Decoration only", "condition": "Small marks, see photos"}, "medium": "Stoneware, wheel-thrown", "size": "12 × 8 × 12 cm", "img": "mock-65", "baht": 390, "ship": 70, "g": 420},
    {"kind": "print", "title": "Set of 4 Plates", "story": "ชุด 4 ใบ ลายไม่ซ้ำ", "category": "ceramic", "specs": {"w": 20, "h": 20, "d": 2, "material": "Stoneware", "technique": "Slip-cast", "use": "Safe for food", "lead_free": true}, "medium": "Stoneware, slip-cast", "size": "20 × 20 × 2 cm", "img": "mock-66", "baht": 1680, "ship": 150, "more": 80, "g": 2400, "stock": 6},
  ] },
  { shop: "Lens & Page", works: [
    {"kind": "print", "title": "ดอยอินทนนท์ 05:42", "story": "พิกเมนต์อิงก์เจ็ต เซ็นด้านหลัง", "category": "photo_print", "specs": {"w": 60, "h": 40, "technique": "Pigment inkjet", "paper": "Cotton paper"}, "medium": "Pigment inkjet on cotton paper", "size": "60 × 40 cm", "img": "mock-71", "baht": 3900, "ship": 150, "more": 30, "g": 500, "of": 15, "stock": 15},
    {"kind": "print", "title": "Fog over Mekong", "story": "เลือกขนาดได้", "category": "photo_print", "specs": {"w": 20, "h": 30, "technique": "C-print", "paper": "Photo paper"}, "medium": "C-print on photo paper", "size": "20 × 30 cm", "img": "mock-72", "ship": 90, "more": 15, "g": 300, "options": [{"name": "Size", "values": ["20 × 30 cm", "40 × 60 cm"]}], "each": [{"pick": ["20 × 30 cm"], "baht": 790, "of": 50, "cm": [20, 30]}, {"pick": ["40 × 60 cm"], "baht": 2490, "of": 10, "cm": [40, 60]}]},
    {"kind": "print", "title": "Silver Gelatin: Night Bus", "story": "อัดมือในห้องมืด ใบเดียว", "category": "photo_print", "specs": {"w": 30, "h": 24, "technique": "Silver gelatin", "paper": "Photo paper"}, "medium": "Silver gelatin on photo paper", "size": "30 × 24 cm", "img": "mock-73", "baht": 9500, "ship": 150, "g": 300, "of": 1, "stock": 1},
    {"kind": "print", "title": "Zine: Slow Bangkok", "story": "ซีน 32 หน้า ริโซ", "category": "book", "specs": {"w": 14.8, "h": 21, "pages": 32, "binding": "Saddle stitch", "language": ["Thai", "English"]}, "medium": "Zine or art book, 32 pages", "size": "A5 · 14.8 × 21 cm", "img": "mock-74", "baht": 180, "ship": 35, "more": 10, "g": 120, "stock": 90},
    {"kind": "print", "title": "หนังสือศิลปะ Hills & Water", "story": "ปกแข็ง 144 หน้า", "category": "book", "specs": {"w": 21, "h": 28, "pages": 144, "binding": "Hardcover", "language": ["Thai", "English"]}, "medium": "Zine or art book, 144 pages", "size": "21 × 28 cm", "img": "mock-75", "baht": 1250, "ship": 90, "more": 45, "g": 980, "of": 300, "stock": 120},
    {"kind": "print", "title": "ภาพถ่ายโพลารอยด์ใบเดียว", "story": "ฟิล์มจริง ไม่มีซ้ำ", "category": "photo_print", "specs": {"w": 8.8, "h": 10.7, "technique": "C-print", "paper": "Photo paper"}, "medium": "C-print on photo paper", "size": "8.8 × 10.7 cm", "img": "mock-76", "baht": 650, "ship": 40, "g": 40, "of": 1, "stock": 1},
  ] },
  { shop: "Object Studio", works: [
    {"kind": "print", "title": "Coral Lamp", "story": "โคมไฟพิมพ์สามมิติ แสงอุ่น", "category": "object", "specs": {"w": 22, "h": 38, "d": 22, "what": "Lamp", "material": "PLA", "technique": "3D printed", "power": "USB"}, "medium": "PLA, 3D printed", "size": "22 × 38 × 22 cm", "img": "mock-81", "baht": 2890, "ship": 150, "more": 80, "g": 1200, "stock": 10},
    {"kind": "print", "title": "เข็มกลัดอีนาเมล ชุด 3", "story": "ชุบทอง 3 ลาย", "category": "accessory", "specs": {"w": 3, "h": 3, "what": "Brooch or pin", "material": "Enamel", "fastening": "Pin"}, "medium": "Metal, cast", "size": "3 × 3 cm", "img": "mock-82", "baht": 320, "ship": 30, "more": 5, "g": 60, "stock": 60},
    {"kind": "original", "title": "Clay Earrings", "story": "ต่างหูดินปั้น ก้านเงินแท้", "category": "accessory", "specs": {"w": 3, "h": 7, "what": "Earrings", "material": "Ceramic", "fastening": "Hook"}, "medium": "Earthenware, hand-built", "size": "3 × 7 cm", "img": "mock-83", "baht": 480, "ship": 35, "g": 40},
    {"kind": "print", "title": "Skate Deck: Lines", "story": "ไม้เมเปิล 7 ชั้น 20 แผ่น", "category": "object", "specs": {"w": 20.5, "h": 80, "what": "Desk object", "material": "Wood", "technique": "Laser cut", "power": "No power"}, "medium": "Wood, assembled", "size": "20.5 × 80 cm", "img": "mock-84", "baht": 3600, "ship": 180, "more": 90, "g": 1500, "of": 20, "stock": 20},
    {"kind": "print", "title": "Bronze Embrace", "story": "สำริดหล่อขี้ผึ้งหาย 8 ชิ้น", "category": "sculpture", "specs": {"w": 18, "h": 42, "d": 15, "material": "Bronze", "technique": "Cast"}, "medium": "Bronze, cast", "size": "18 × 42 × 15 cm", "img": "mock-85", "baht": 68000, "ship": 900, "g": 9500, "of": 8, "stock": 2},
    {"kind": "original", "title": "Stone Balance", "story": "หินจริงเรียงซ้อน ชิ้นเดียว หนัก", "category": "sculpture", "specs": {"w": 20, "h": 45, "d": 20, "material": "Stone", "technique": "Carved"}, "medium": "Stone, carved", "size": "20 × 45 × 20 cm", "img": "mock-86", "baht": 145000, "ship": 2500, "g": 38000},
  ] },
];
export const ROUNDS = Math.max(...SHOPS.map((s) => s.works.length));
/** @param {number} n */
const idOf = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;

/** Which of the made-up works the demo artist Nok sells too: stickers, prints, posters, photos. */
const MANY = [[2, 2], [2, 3], [1, 0], [1, 5], [2, 4], [2, 0], [6, 0], [6, 1], [1, 1], [2, 5]];

/** Needs 023_shop_front.sql; without it the shops stay plain. @param {Promise<any>} p */
const soft = (p) => p.catch((e) => { if (!["42883", "42P01"].includes(e.code) && e.code !== "P0001") throw e; });
/** What an artist does by hand: categories of their own, and something at a lower price. Only where there are none yet. @param {import("./market.js").Market} m */
async function dress(m) {
  const shops = await m.q("service", "select id from shops where status = 'approved'");
  for (const { id } of shops) {
    const cats = await m.q("service", "select 1 from shop_cats where shop_id = $1", [id]).catch(() => null);
    if (!cats) return;
    if (cats.length) continue;
    const works = await m.q("service", "select id, category from listings where shop_id = $1 and status = 'active' and variant_of is null and for_buyer is null order by created_at", [id]);
    for (const c of [...new Set(works.map((w) => w.category))].filter(Boolean).slice(0, 4)) await soft(m.call(id, "shop_cat_save", null, NAMES[c] ?? "Others", works.filter((w) => w.category === c).map((w) => w.id)));
    if (id !== WHO.nok && !/^00000000-0000-4000-8000-0000000001/.test(id)) continue;
    for (const [i, pct] of [[1, 20], [3, 15]]) if (works[i]) await soft(m.call(id, "deal_set", works[i].id, pct, 7));
  }
}
/** As an artist would call them. @type {Record<string, string>} */
const NAMES = { painting: "Paintings", drawing: "Drawings", mixed_media: "Mixed media", monoprint: "Monoprints", handmade_print: "Handmade prints", art_print: "ภาพพิมพ์", photo_print: "Photos", poster: "โปสเตอร์", sticker: "สติกเกอร์", card: "การ์ด", book: "Zines & books", clothing: "Wear", accessory: "ของใช้", ceramic: "เซรามิก", textile: "ผ้าทอ", object: "Objects", sculpture: "Sculptures", brushes: "Files", printable: "Files" };

/**
 * One work for each shop, so a call stays short; the shops open on the first. Pressing again adds only what is missing.
 * They count as testers: nothing of theirs reaches our LINE or a mailbox.
 * @param {import("./market.js").Market} m @param {number} round
 */
export async function seedMock(m, round) {
  let added = 0;
  for (const [n, { shop, works }] of SHOPS.entries()) {
    const id = idOf(n + 1), w = works[round];
    const [one] = await m.q("service", "insert into people (id, name, handle, role, avatar, tester) values ($1, $2, $3, 'member', $4, true) on conflict (id) do nothing returning id", [id, shop, `mock${n + 1}`, `/images/market/${works[0].img}.webp`]);
    if (one) {
      await m.call(id, "shop_apply", { name: shop, bio: "ร้านจำลองสำหรับทดสอบ\nA made-up shop for testing", legal_name: shop, card: "/images/market/sample-id.webp", face: "/images/market/sample-selfie.webp", bank: "KBank", account_name: shop, account_no: "0000000000" });
      await m.call(WHO.admin, "shop_decide", id, true, "");
      await m.call(id, "address_save", null, "shop", shop, "0800000000", "2 ถนนตัวอย่าง แขวงทดสอบ เขตบางรัก กรุงเทพฯ 10500");
    }
    const title = `[BOT-TEST] ${w?.title}`;
    if (!w || (await m.q("service", "select 1 from listings where shop_id = $1 and title = $2", [id, title])).length) continue;
    await list(m, id, { ...w, title });
    added++;
  }
  // One shop with a lot in it, to see the whole page of a shop: two of these a round.
  for (const [i, j] of MANY.slice(round * 2, round * 2 + 2)) {
    const w = SHOPS[i].works[j], title = `[BOT-TEST] ${w.title} · Nok`;
    if (!(await m.q("service", "select 1 from listings where shop_id = $1 and title = $2", [WHO.nok, title])).length) { await list(m, WHO.nok, { ...w, title }); added++; }
  }
  if (round === ROUNDS - 1) await dress(m);
  await m.q("service", "delete from notices where user_id::text like '00000000-0000-4000-8000-0000000001%'");
  return added;
}
