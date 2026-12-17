/* Desk slides of the Future page (prototype "Future Feature", owner 2026-12-16): Desk is a coming set of free
   back-office tools (CV, quotation in chat, mini CRM, documents, income and tax), one tool a page. Each page has a
   short picture with no motion words: its parts pop in once, in order, like the Shops pages, when the page comes
   into view, and hold the last frame; a tap plays it again. Drawn examples, no real data. The pictures are fixed
   markup built here from constants (no user text), so they are set as HTML, the same as the prototype. */
import { useCallback, useEffect, useRef } from "react";
import { BAHT } from "./baht";

const EASE = "cubic-bezier(.2,.8,.2,1)";
type Frame = [number, Keyframe];

const sv = (p: string, w: number, sw = 2) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const tick = (w: number) => sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', w, 3);

const P = {
  desk: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h3M8 16h6"/>',
  cv: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="9.5" r="2.5"/><path d="M8.5 17a3.5 3.5 0 0 1 7 0"/>',
  quote: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  crm: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6"/>',
  folder: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  wallet: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1z"/><path d="M4 7l11-3v3"/><circle cx="16" cy="13.5" r="1.2"/>',
  tax: '<path d="M7 17L17 7"/><circle cx="8" cy="8" r="2"/><circle cx="16" cy="16" r="2"/>',
  sheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  chat: '<path d="M4 12a8 8 0 1 1 3.5 6.6L4 20l1.3-3.6A8 8 0 0 1 4 12z"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
};

export type DeskKey = "intro" | "cv" | "quote" | "crm" | "docs" | "money";

/** Each page's name (for the replay button) and its picture. */
const STAGES: Record<DeskKey, { name: string; html: string }> = {
  intro: {
    name: "Desk",
    html:
      '<div class="mg-b"><div class="ba-c ba-l"><span class="ba-h">Before</span>' +
      (
        [
          ["Spreadsheet", P.sheet, -2],
          ["Paper receipts", P.receipt, 2],
          ["Word file", P.quote, -1.5],
          ["Chat notes", P.chat, 2.5],
          ["Calculator", P.calc, -2],
        ] as const
      )
        .map(([n, p, r], k) => `<span class="ba-row" data-r="${r}" style="top:${40 + 34 * k}px;transform:rotate(${r}deg)">${sv(p, 13)}${n}</span>`)
        .join("") +
      `</div><div class="ba-c ba-r"><span class="ba-h">With Desk</span><i class="ba-big">${sv(P.desk, 22, 2.2)}</i><span class="ba-t">Desk</span><span class="ba-s">All in one place</span>` +
      [P.cv, P.quote, P.crm, P.folder, P.wallet, P.tax]
        .map((p, k) => `<i class="ba-g" style="left:${10 + 36 * (k % 3)}px;top:${146 + 36 * Math.floor(k / 3)}px">${sv(p, 14)}</i>`)
        .join("") +
      `</div><i class="ba-ar">${sv('<path d="M5 12h13M13 6l6 6-6 6"/>', 16, 2.6)}</i><i class="ba-ok">${tick(15)}</i></div>`,
  },
  cv: {
    name: "CV",
    html:
      '<div class="mg-b">' +
      [0, 1, 2].map((k) => `<div class="v-th v-t${k}" style="top:${22 + 70 * k}px"><i></i><b></b><s></s></div>`).join("") +
      '<i class="v-ring"></i>' +
      '<div class="v-sh"><i class="v-side"></i><i class="v-ph"></i><b class="v-sl" style="top:74px;width:26px"></b><b class="v-sl" style="top:84px;width:20px"></b><b class="v-sl" style="top:94px;width:24px"></b>' +
      '<i class="v-nm"></i><i class="v-sub"></i>' +
      [
        [64, 74],
        [76, 60],
        [96, 78],
        [108, 66],
        [120, 54],
        [140, 72],
        [152, 58],
      ]
        .map(([t, w]) => `<i class="v-ln" style="top:${t}px;width:${w}px"></i>`)
        .join("") +
      '<svg class="v-qr" width="26" height="26" viewBox="0 0 7 7" aria-hidden="true"><path fill="#282929" d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM1 1v1h1V1zM5 1v1h1V1zM1 5v1h1V5zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z" fill-rule="evenodd"/></svg></div>' +
      `<span class="v-web">${sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', 12, 2.2)}samecor.com/you</span>` +
      `<span class="v-pdf">${sv('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 12, 2.4)}PDF</span></div>`,
  },
  quote: {
    name: "Quotation",
    html:
      '<div class="mg-b qc-st"><span class="qc-av">BR</span><span class="qc-b qc-in">Hi! How much for a logo?</span>' +
      "<span class=\"qc-b qc-me qc-m1\">Sure! Here's my quote.</span>" +
      `<div class="qc-q"><i class="q-ic">${sv(P.quote, 18)}</i><span class="qc-t">Quotation</span>` +
      (
        [
          ["Logo design", BAHT + "20,000", 42],
          ["Brand guide", BAHT + "5,000", 60],
        ] as const
      )
        .map(([n, v, t]) => `<span class="qc-row" style="top:${t}px"><b>${n}</b><s>${v}</s></span>`)
        .join("") +
      `<i class="qc-ln"></i><span class="qc-tot">${BAHT}25,000</span><span class="qc-ft"><i></i>Made with SAMECOR</span><span class="qc-ok">${tick(11)}Accepted</span></div>` +
      "<span class=\"qc-b qc-re\">Looks great, let's go!</span>" +
      "<span class=\"qc-b qc-me qc-m2\">Thank you! I'll start on Monday.</span></div>",
  },
  crm: {
    name: "Mini CRM",
    html:
      '<div class="mg-b">' +
      [
        ["#6B4A3A", "BR"],
        ["#2D5C8A", "KT"],
        ["#3E7A72", "NP"],
        ["#EE3D29", "+"],
      ]
        .map(([c, t], k) => `<span class="c-av" style="left:${10 + 26 * k}px;background:${c}">${t}</span>`)
        .join("") +
      ["#9A9A96", "#E0A526", "#2E9E5B"].map((c, k) => `<div class="c-col" style="left:${10 + 96 * k}px"><i style="background:${c}"></i><b></b></div>`).join("") +
      (
        [
          [16, 130, "#2D5C8A"],
          [112, 84, "#3E7A72"],
          [208, 84, "#6B4A3A"],
        ] as const
      )
        .map(([l, t, c]) => `<div class="c-card c-st" style="left:${l}px;top:${t}px"><i style="background:${c}"></i><b></b><s></s></div>`)
        .join("") +
      `<div class="c-card c-mv"><i style="background:#EE3D29"></i><b></b><s></s><i class="c-ok">${tick(11)}</i></div><i class="c-hand"></i><span class="c-paid"><i></i>Paid ${BAHT}25,000</span></div>`,
  },
  docs: {
    name: "Document",
    html:
      '<div class="mg-b"><i class="i-back"></i>' +
      [
        [84, -8],
        [112, 3],
        [140, 11],
      ]
        .map(
          ([l, r]) =>
            `<div class="i-rc" style="left:${l}px;transform:rotate(${r}deg)" data-r="${r}"><b style="top:14px;width:40px"></b><b style="top:24px;width:30px"></b><b style="top:34px;width:46px"></b><b class="i-red" style="top:54px;width:24px"></b><b class="i-dk" style="top:54px;width:16px"></b></div>`,
        )
        .join("") +
      `<i class="i-front"></i><i class="i-ok">${tick(16)}</i>` +
      '<div class="i-tags">' +
      ["Quotation", "Invoice", "Receipt", "Withholding tax 3%", "+ more"]
        .map((t, k) => `<span${k === 3 ? ' class="i-wh"' : k === 4 ? ' class="i-more"' : ""}>${t}</span>`)
        .join("") +
      "</div></div>",
  },
  money: {
    name: "Income and tax",
    html:
      '<div class="mg-b"><div class="m-cd"><span class="m-h">Income &amp; costs · Dec</span>' +
      (
        [
          ["in", "Logo · BR", "+" + BAHT + "25,000", 38],
          ["out", "Adobe CC", "−" + BAHT + "1,200", 74],
          ["out", "Riso printing", "−" + BAHT + "2,000", 110],
        ] as const
      )
        .map(
          ([c, n, v, t]) =>
            `<span class="m-r ${c}" style="top:${t}px"><i>${sv(c === "in" ? '<path d="M17 7L7 17M7 9v8h8"/>' : '<path d="M7 17L17 7M9 7h8v8"/>', 12, 2.6)}</i>${n}<em>${v}</em></span>`,
        )
        .join("") +
      `<i class="m-ln"></i><span class="m-nl">Net this month</span><span class="m-nt">${BAHT}21,800</span></div>` +
      '<svg class="t-donut" width="104" height="104" viewBox="0 0 104 104" aria-hidden="true" style="position:absolute"><circle cx="52" cy="52" r="40" fill="none" stroke="#E2E2DF" stroke-width="14"/><circle cx="52" cy="52" r="40" fill="none" stroke="#EE3D29" stroke-width="14" stroke-dasharray="251.3" stroke-dashoffset="181" transform="rotate(-90 52 52)"/></svg>' +
      `<span class="t-pct">3%</span><i class="t-ok">${tick(15)}</i><span class="t-lb">Tax set aside <b>${BAHT}750</b></span></div>`,
  },
};

/** Each picture plays once, within 3 seconds (user, Dec 17). */
const DUR: Record<DeskKey, number> = { intro: 2800, cv: 2500, quote: 2800, crm: 3000, docs: 2500, money: 2700 };

/** The motion: each part pops in once, in order, and stays. */
function run(k: DeskKey, st: HTMLElement): Animation[] {
  const out: Animation[] = [];
  const anim = (el: Element | null, fr: Frame[]) => {
    if (!el) return;
    try {
      out.push(el.animate(fr.map(([offset, p]) => ({ offset, easing: EASE, ...p })), { duration: DUR[k], iterations: 1, fill: "both" }));
    } catch {
      // a picture that cannot move still shows; it never takes the page down
    }
  };
  const pp = (el: Element | null, at: number, to = "none") => {
    // the pop must end by 1: offsets past it make Chrome throw ("Offsets must be monotonically non-decreasing")
    const a = Math.min(Math.max(at, 0), 0.84);
    const from = `scale(.85)${to === "none" ? "" : ` ${to}`}`;
    anim(el, [
      [0, { opacity: 0, transform: from }],
      [a, { opacity: 0, transform: from }],
      [a + 0.16, { opacity: 1, transform: to }],
      [1, { opacity: 1, transform: to }],
    ]);
  };
  const seq = (els: (Element | null)[], a: number, d: number) => els.forEach((e, i) => pp(e, a + d * i));
  const q = (s: string) => st.querySelector(s);
  const qa = (s: string) => Array.from(st.querySelectorAll<HTMLElement>(s));

  if (k === "intro") {
    pp(q(".ba-l"), 0);
    qa(".ba-row").forEach((r, i) => pp(r, 0.08 + 0.07 * i, `rotate(${r.dataset.r}deg)`));
    pp(q(".ba-ar"), 0.42);
    pp(q(".ba-r"), 0.5);
    seq([".ba-big", ".ba-t", ".ba-s"].map(q), 0.56, 0.05);
    seq(qa(".ba-g"), 0.7, 0.03);
    pp(q(".ba-ok"), 0.84);
  } else if (k === "cv") {
    seq(qa(".v-th"), 0, 0.06);
    pp(q(".v-ring"), 0.18, "translateY(70px)");
    pp(q(".v-sh"), 0.28);
    seq([".v-qr", ".v-web", ".v-pdf"].map(q), 0.48, 0.1);
  } else if (k === "quote") {
    seq([".qc-av", ".qc-in", ".qc-m1", ".qc-q", ".qc-re", ".qc-ok", ".qc-m2"].map(q), 0, 0.1);
  } else if (k === "crm") {
    seq([...qa(".c-av"), ...qa(".c-col")], 0, 0.04);
    seq(qa(".c-st"), 0.28, 0.06);
    // the red card is picked up and moved two columns along, to Paid
    const at = (x: number, y: number, s: number) => `translate(${x}px,${y}px) scale(${s})`;
    const s0 = "0 0 0 2px #EE3D29";
    const s1 = "0 0 0 2px #EE3D29,0 12px 24px rgba(40,41,41,.18)";
    anim(q(".c-mv"), [
      [0, { opacity: 0, transform: at(0, 0, 0.85), boxShadow: s0 }],
      [0.34, { opacity: 0, transform: at(0, 0, 0.85), boxShadow: s0 }],
      [0.4, { opacity: 1, transform: at(0, 0, 1), boxShadow: s0 }],
      [0.44, { opacity: 1, transform: at(0, 0, 1.06), boxShadow: s1 }],
      [0.54, { opacity: 1, transform: at(96, 46, 1.06), boxShadow: s1 }],
      [0.57, { opacity: 1, transform: at(96, 46, 1), boxShadow: s0 }],
      [0.6, { opacity: 1, transform: at(96, 46, 1.06), boxShadow: s1 }],
      [0.7, { opacity: 1, transform: at(192, 46, 1.06), boxShadow: s1 }],
      [0.73, { opacity: 1, transform: at(192, 46, 1), boxShadow: s0 }],
      [1, { opacity: 1, transform: at(192, 46, 1), boxShadow: s0 }],
    ]);
    anim(q(".c-hand"), [
      [0, { opacity: 0, transform: at(0, 0, 1) }],
      [0.42, { opacity: 0, transform: at(0, 0, 1) }],
      [0.44, { opacity: 1, transform: at(0, 0, 0.8) }],
      [0.54, { opacity: 1, transform: at(96, 46, 0.8) }],
      [0.57, { opacity: 1, transform: at(96, 46, 1) }],
      [0.6, { opacity: 1, transform: at(96, 46, 0.8) }],
      [0.7, { opacity: 1, transform: at(192, 46, 0.8) }],
      [0.73, { opacity: 0, transform: at(192, 46, 1) }],
      [1, { opacity: 0, transform: at(192, 46, 1) }],
    ]);
    pp(q(".c-ok"), 0.76);
    pp(q(".c-paid"), 0.82);
  } else if (k === "docs") {
    pp(q(".i-back"), 0);
    pp(q(".i-front"), 0);
    qa(".i-rc").forEach((r, i) => pp(r, 0.08 + 0.08 * i, `rotate(${r.dataset.r}deg)`));
    seq(qa(".i-tags span"), 0.3, 0.06);
    pp(q(".i-ok"), 0.66);
  } else {
    pp(q(".m-cd"), 0);
    seq(qa(".m-r"), 0.08, 0.07);
    pp(q(".m-nt"), 0.3);
    seq([".t-donut", ".t-pct", ".t-ok", ".t-lb"].map(q), 0.4, 0.1);
  }
  return out;
}

/** One Desk picture. Waits at its first frame, plays when `active` turns on; a tap or Enter plays it again. */
export function DeskCard({ k, active }: { k: DeskKey; active: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const anims = useRef<Animation[]>([]);
  const play = useCallback(
    (hold = false) => {
      const st = box.current;
      if (!st || typeof st.animate !== "function") return;
      anims.current.forEach((a) => a.cancel());
      anims.current = run(k, st);
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        // reduced motion: the last frame straight away
        anims.current.forEach((a) => a.finish());
      } else if (hold) {
        // before its page is seen: hold the first frame, so nothing shows ahead of its turn
        anims.current.forEach((a) => {
          a.pause();
          a.currentTime = 0;
        });
      }
    },
    [k],
  );
  useEffect(() => {
    if (!active) {
      play(true);
      return;
    }
    const t = window.setTimeout(() => play(), 180);
    return () => window.clearTimeout(t);
  }, [active, play]);
  useEffect(() => () => anims.current.forEach((a) => a.cancel()), []);
  const s = STAGES[k];
  return (
    <div className="tc pop" style={{ transitionDelay: "0.10s" }}>
      <div
        ref={box}
        className="mg"
        data-mg={k}
        role="button"
        tabIndex={0}
        aria-label={`Replay ${s.name}`}
        onClick={() => play()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            play();
          }
        }}
        dangerouslySetInnerHTML={{ __html: s.html }}
      />
    </div>
  );
}
