import { useState } from "react";
import type { Row } from "./market";
import { Ask, BackBtn, Btn, Card, Field, Info, Sheet, useApp, useRows } from "./ui";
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
  street: f.street.trim().length < 8 && tx("บ้านเลขที่ ถนน แขวง เขต จังหวัด", "House, street, district, province"),
  zip: !province(f.zip) && tx("รหัสไปรษณีย์ไทย 5 หลัก", "A Thai postcode, 5 digits"),
});

export function AddressFields({ f, setF, tried }: { f: Address; setF: (f: Address) => void; tried: boolean }) {
  const bad = tried ? wrongAddress(f) : ({} as Partial<ReturnType<typeof wrongAddress>>);
  const on = (k: keyof Address) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="form-2">
        <Field label="Name" bad={bad.name}><input value={f.name} maxLength={80} onChange={on("name")} autoComplete="off" /></Field>
        <Field label="Phone" bad={bad.phone}><input value={f.phone} onChange={on("phone")} inputMode="tel" autoComplete="off" placeholder="081 234 5678" /></Field>
      </div>
      <Field label="Address" bad={bad.street} hint={tx("บ้านเลขที่ ถนน แขวง เขต จังหวัด · พรีวิวใช้ที่อยู่สมมติ", "House, street, district, province. In the preview, make one up")}><textarea rows={2} maxLength={380} value={f.street} onChange={on("street")} autoComplete="off" /></Field>
      <Field label="Postcode" bad={bad.zip} hint={province(f.zip) ? `${province(f.zip)}, Thailand` : tx("ส่งเฉพาะในไทย", "We ship inside Thailand only")}><input className="short" value={f.zip} inputMode="numeric" maxLength={5} autoComplete="off" placeholder="10110" onChange={(e) => setF({ ...f, zip: e.target.value.replace(/\D/g, "") })} /></Field>
    </>
  );
}
/** What checkout_start and order_address want, in their order. */
export const addressArgs = (f: Address): [string, string, string] => [f.name, f.phone, oneLine(f)];

export type Side = "buyer" | "shop";
/** The database holds the same line: `address_full`. */
export const MOST = 3;
const BLANK: Address = { name: "", phone: "", street: "", zip: "" };
const FULL = () => tx("เก็บครบ 3 ที่แล้ว ลบหนึ่งที่ก่อน แล้วค่อยเซฟที่ใหม่", "You have 3 saved. Delete one, then save the new one");
const Lines = ({ a }: { a: Row }) => <><b>{a.name}{a.main && <span className="tag">Main</span>}</b><small className="num">{a.phone}</small><small>{a.address}</small></>;

/** One saved address, new (`row` null) or changed. */
function EditSheet({ row, side, onClose }: { row: Row | null; side: Side; onClose: () => void }) {
  const { m, me, act } = useApp();
  const start = row ? splitAddress(row as unknown as { name: string; phone: string; address: string }) : BLANK;
  const [f, setF] = useState(start);
  const [main, setMain] = useState(!!row?.main);
  const [tried, setTried] = useState(false);
  return (
    <Sheet title={row ? "Edit address" : "New address"} sub={row ? tx("ออเดอร์ที่สั่งไปแล้วไม่เปลี่ยนตาม", "Orders already placed keep their address") : undefined} dirty={JSON.stringify(f) !== JSON.stringify(start)} onClose={onClose}>
      <AddressFields f={f} setF={setF} tried={tried} />
      {!row?.main && <label className="check"><input type="checkbox" checked={main} onChange={(e) => setMain(e.target.checked)} />{tx("ตั้งเป็นที่อยู่หลัก", "Make it the main one")}</label>}
      <div className="acts"><BackBtn /><Btn onClick={async () => {
        setTried(true);
        if (Object.values(wrongAddress(f)).some(Boolean)) return;
        if (await act(() => m.call(me, "address_save", row?.id ?? null, side, ...addressArgs(f), main), tx("บันทึกที่อยู่แล้ว", "Address saved"))) onClose();
      }}>Save</Btn></div>
    </Sheet>
  );
}

function BookList({ side }: { side: Side }) {
  const { m, me, act } = useApp();
  const rows = useRows("addresses", [me, side]);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  if (!rows) return null;
  return (
    <>
      {rows.map((a) => (
        <div className="saved" key={a.id}>
          <div><Lines a={a} /></div>
          <span className="qty">
            <button type="button" className="link" onClick={() => setEdit(a)}>Edit</button>
            {!a.main && <button type="button" className="link" onClick={() => act(() => m.call(me, "address_save", a.id, side, a.name, a.phone, a.address, true), tx("ตั้งเป็นที่อยู่หลักแล้ว", "This is the main one now"))}>Make main</button>}
            <Ask link label="Delete" title="Delete this address?" sub={a.address} ok="Delete" run={() => m.call(me, "address_remove", a.id)} done={tx("ลบแล้ว", "Deleted")} />
          </span>
        </div>
      ))}
      {!rows.length && <p className="th">{side === "buyer" ? tx("เซฟไว้ ครั้งหน้าไม่ต้องพิมพ์ใหม่", "Save one and skip the typing next time") : tx("ใส่ที่อยู่ผู้ส่งก่อนพิมพ์ใบปะหน้า", "Add your sender address to print labels")}</p>}
      {rows.length >= MOST && <p className="th">{FULL()}</p>}
      <div className="acts"><Btn kind={rows.length ? "line" : "main"} disabled={rows.length >= MOST} onClick={() => setEdit("new")}>Add address</Btn></div>
      {edit && <EditSheet row={edit === "new" ? null : edit} side={side} onClose={() => setEdit(null)} />}
    </>
  );
}

/** Up to three saved addresses: add, change, delete, choose the main one. */
export function AddressBook({ side }: { side: Side }) {
  const { me } = useApp();
  const n = useRows("addresses", [me, side])?.length ?? 0;
  return <Card title={side === "buyer" ? "Addresses" : "Sender address"} info={side === "buyer" ? "addresses" : "sender"} side={<span className="tag">{n} / {MOST}</span>}><BookList side={side} /></Card>;
}

/** Which address this parcel goes to: a saved one, or one typed now that may be saved too. `start` = the one in use. */
export function useShipTo(rows: Row[], start?: Address) {
  const same = start && rows.find((r) => r.name === start.name && r.phone === start.phone && r.address === oneLine(start));
  const [pick, setPick] = useState<string>(start ? same?.id ?? "new" : rows[0]?.id ?? "new");
  const [typed, setTyped] = useState(start && !same ? start : BLANK);
  const [wants, setWants] = useState(!rows.length);
  const row = rows.find((r) => r.id === pick);
  return { rows, row, setPick, typed, setTyped, wants, setWants, f: row ? splitAddress(row as unknown as { name: string; phone: string; address: string }) : typed, keep: !row && wants && rows.length < MOST };
}
export function ShipToFields({ s, tried }: { s: ReturnType<typeof useShipTo>; tried: boolean }) {
  const [book, setBook] = useState(false);
  const full = s.rows.length >= MOST;
  return (
    <>
      {!!s.rows.length && (
        <div className="roles pick" role="group" aria-label="Ship to">
          {s.rows.map((a) => <button type="button" key={a.id} aria-pressed={s.row?.id === a.id} onClick={() => s.setPick(a.id)}><Lines a={a} /></button>)}
          <button type="button" aria-pressed={!s.row} onClick={() => s.setPick("new")}><b>Another address</b><small>{tx("พิมพ์ที่อยู่ใหม่สำหรับครั้งนี้", "Type a new one for this order")}</small></button>
        </div>
      )}
      {!s.row && <>
        <AddressFields f={s.typed} setF={s.setTyped} tried={tried} />
        <label className="check"><input type="checkbox" disabled={full} checked={s.wants && !full} onChange={(e) => s.setWants(e.target.checked)} />{tx("เซฟไว้ใช้ครั้งหน้า", "Save it for next time")}</label>
        {full && <p className="th">{tx("ใช้ที่อยู่นี้ได้เลย แต่เซฟไม่ได้ เพราะเก็บครบ 3 ที่แล้ว", "You can use it now, but not save it: you have 3 already")}</p>}
      </>}
      {!!s.rows.length && <p><button type="button" className="link" onClick={() => setBook(true)}>Manage saved addresses</button><Info about="addresses" /></p>}
      {book && <Sheet title="Saved addresses" onClose={() => setBook(false)}><BookList side="buyer" /></Sheet>}
    </>
  );
}
