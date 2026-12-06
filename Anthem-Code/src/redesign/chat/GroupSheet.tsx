import { useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useFollowingList } from "@/hooks/useFollowLists";
import { proxiedImageUrl } from "@/lib/imageProxy";
import ChatSheet from "./ChatSheet";

const MAX_PICKS = 49;

/**
 * "New group" (owner 2026-12-06, MVP): a name and the people from your following list, then create.
 * Hire / collab groups keep living in the old chat; this one is a plain group.
 */
export default function GroupSheet({
  busy,
  initialTitle = "",
  onCreate,
  onClose,
}: {
  busy: boolean;
  initialTitle?: string;
  onCreate: (title: string, memberIds: string[]) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { data: following = [], isLoading } = useFollowingList(user?.id);
  const [title, setTitle] = useState(initialTitle);
  const [q, setQ] = useState("");
  const [picks, setPicks] = useState<string[]>([]);
  const term = q.trim().toLowerCase();
  const list = useMemo(
    () =>
      following
        .filter((u) => !term || u.displayName.toLowerCase().includes(term) || (u.username ?? "").toLowerCase().includes(term))
        .slice(0, 60),
    [following, term],
  );
  const toggle = (id: string) =>
    setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX_PICKS ? p : [...p, id]));
  const ok = title.trim().length > 0 && picks.length > 0;
  return (
    <ChatSheet label={{ id: "gs-h" }} onClose={onClose}>
      <p id="gs-h" className="cs-h" lang="en">
        New group
      </p>
      <p className="cs-sub">ตั้งชื่อกลุ่ม แล้วเลือกคนจากที่คุณติดตาม</p>
      <label htmlFor="gs-t" className="sc-sr">
        ชื่อกลุ่ม
      </label>
      <input id="gs-t" className="gs-in" value={title} maxLength={60} placeholder="ชื่อกลุ่ม" onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="gs-q" className="sc-sr">
        ค้นหาคน
      </label>
      <input id="gs-q" type="search" className="gs-in" value={q} placeholder="ค้นหาคน" onChange={(e) => setQ(e.target.value)} />
      <div className="gs-list" role="group" aria-label="เลือกสมาชิก">
        {list.map((u) => {
          const on = picks.includes(u.userId);
          const src = proxiedImageUrl(u.avatarUrl, 80);
          return (
            <button key={u.userId} type="button" className="gs-row" aria-pressed={on} onClick={() => toggle(u.userId)}>
              <span aria-hidden="true" className="gs-av" style={src ? { backgroundImage: `url(${JSON.stringify(src)})` } : undefined}>
                {src ? null : u.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="gs-nm">{u.username || u.displayName}</span>
              <span aria-hidden="true" className="gs-ck" data-on={on || undefined} />
            </button>
          );
        })}
        {!isLoading && !list.length ? <p className="ch-none">{following.length ? "ไม่เจอคนนี้" : "ยังไม่ได้ติดตามใคร ติดตามคนก่อนแล้วชวนเข้ากลุ่มได้นะ"}</p> : null}
      </div>
      <div className="cs-acts">
        <button type="button" className="cs-cancel" onClick={onClose}>
          ยกเลิก
        </button>
        <button type="button" className="cr-send" disabled={!ok || busy} onClick={() => onCreate(title, picks)}>
          สร้างกลุ่ม{picks.length ? ` (${picks.length + 1})` : ""}
        </button>
      </div>
    </ChatSheet>
  );
}
