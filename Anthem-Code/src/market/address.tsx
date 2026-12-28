import type { Row } from "./market";
import { Field } from "./ui";
import { tx } from "./words";

/** First two digits of a postcode → province. Only shown back to whoever types it, so a wrong digit is noticed. */
const PROVINCE: Record<string, string> = Object.fromEntries(`10 Bangkok,11 Nonthaburi,12 Pathum Thani,13 Ayutthaya,14 Ang Thong,15 Lopburi,16 Sing Buri,17 Chai Nat,18 Saraburi,20 Chonburi,21 Rayong,22 Chanthaburi,23 Trat,24 Chachoengsao,25 Prachinburi,26 Nakhon Nayok,27 Sa Kaeo,30 Nakhon Ratchasima,31 Buriram,32 Surin,33 Sisaket,34 Ubon Ratchathani,35 Yasothon,36 Chaiyaphum,37 Amnat Charoen,38 Bueng Kan,39 Nong Bua Lamphu,40 Khon Kaen,41 Udon Thani,42 Loei,43 Nong Khai,44 Maha Sarakham,45 Roi Et,46 Kalasin,47 Sakon Nakhon,48 Nakhon Phanom,49 Mukdahan,50 Chiang Mai,51 Lamphun,52 Lampang,53 Uttaradit,54 Phrae,55 Nan,56 Phayao,57 Chiang Rai,58 Mae Hong Son,60 Nakhon Sawan,61 Uthai Thani,62 Kamphaeng Phet,63 Tak,64 Sukhothai,65 Phitsanulok,66 Phichit,67 Phetchabun,70 Ratchaburi,71 Kanchanaburi,72 Suphan Buri,73 Nakhon Pathom,74 Samut Sakhon,75 Samut Songkhram,76 Phetchaburi,77 Prachuap Khiri Khan,80 Nakhon Si Thammarat,81 Krabi,82 Phang Nga,83 Phuket,84 Surat Thani,85 Ranong,86 Chumphon,90 Songkhla,91 Satun,92 Trang,93 Phatthalung,94 Pattani,95 Yala,96 Narathiwat`
  .split(",").map((x) => [x.slice(0, 2), x.slice(3)]));
const SAMUT_PRAKAN = ["10130", "10270", "10280", "10290", "10540", "10550", "10560", "10570"];
export const province = (zip: string) => (SAMUT_PRAKAN.includes(zip) ? "Samut Prakan" : zip.length === 5 ? PROVINCE[zip.slice(0, 2)] : undefined);

export type Address = { name: string; phone: string; street: string; zip: string };
/** The database keeps one line, the postcode last. */
export const splitAddress = (r: { name: string; phone: string; address: string }): Address => {
  const zip = r.address.match(/\b\d{5}\b(?!.*\b\d{5}\b)/s)?.[0] ?? "";
  return { name: r.name, phone: r.phone, street: zip ? r.address.replace(new RegExp(`\\s*${zip}(?!.*${zip})`, "s"), "").trim() : r.address, zip };
};
export const oneLine = (f: Address) => `${f.street.trim()} ${f.zip}`;

export const wrongAddress = (f: Address) => ({
  name: f.name.trim().length < 2 && tx("ใส่ชื่อผู้รับ", "Who gets it?"),
  phone: !/^(0\d{8,9}|\+\d{8,15})$/.test(f.phone.replace(/[^\d+]/g, "")) && tx("ขึ้นต้นด้วย 0 มี 9–10 หลัก", "Starts with 0, or a code like +66"),
  street: f.street.trim().length < 8 && tx("บ้านเลขที่ ถนน แขวง เขต", "House, street, district"),
  zip: !province(f.zip) && tx("รหัสไปรษณีย์ไทย 5 หลัก", "A Thai postcode, 5 digits"),
});

export function AddressFields({ f, setF, tried }: { f: Address; setF: (f: Address) => void; tried: boolean }) {
  const bad = tried ? wrongAddress(f) : ({} as Partial<ReturnType<typeof wrongAddress>>);
  const on = (k: keyof Address) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="form-2">
        <Field label="Name" bad={bad.name}><input value={f.name} onChange={on("name")} autoComplete="off" /></Field>
        <Field label="Phone" bad={bad.phone}><input value={f.phone} onChange={on("phone")} inputMode="tel" autoComplete="off" placeholder="081 234 5678" /></Field>
      </div>
      <Field label="Address" bad={bad.street} hint={tx("พรีวิว: ใช้ที่อยู่สมมติ", "Preview: use a made-up address")}><textarea rows={2} value={f.street} onChange={on("street")} autoComplete="off" /></Field>
      <Field label="Postcode" bad={bad.zip} hint={province(f.zip) ? `${province(f.zip)}, Thailand` : tx("ส่งเฉพาะในไทย", "We ship inside Thailand only")}><input className="short" value={f.zip} inputMode="numeric" maxLength={5} autoComplete="off" placeholder="10110" onChange={(e) => setF({ ...f, zip: e.target.value.replace(/\D/g, "") })} /></Field>
    </>
  );
}
/** What checkout_start and order_address want, in their order. */
export const addressArgs = (f: Address): [string, string, string] => [f.name, f.phone, oneLine(f)];
export const lastOr = (r?: Row): Address => splitAddress(r ? { name: r.ship_name, phone: r.ship_phone, address: r.ship_address } : { name: "Mina T.", phone: "0812345678", address: "99/1 ถนนตัวอย่าง แขวงทดสอบ กรุงเทพฯ 10110" });
