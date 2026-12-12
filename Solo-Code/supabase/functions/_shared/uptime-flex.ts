// LINE Flex card for uptime / SSL / domain alerts (uptime-check, uptime-alert).
// Same look as the daily summary: dark header with the SAMECOR label, cream body, white card, black button.

export type UptimeKind = "down" | "up" | "expiry" | "ack";
export type FlexMessage = { type: "flex"; altText: string; contents: Record<string, unknown> };
type Box = Record<string, unknown>;

const INK = "#111111";
const MUTED = "#8A8A8A";
const CREAM = "#F8F7F2";

const STYLE: Record<UptimeKind, { label: string; title: string; accent: string; dot: string }> = {
  down: { label: "เว็บล่ม", title: "เข้าเว็บไม่ได้", accent: "#EE3D29", dot: "●" },
  up: { label: "กลับมาแล้ว", title: "เว็บกลับมาใช้ได้", accent: "#1A7F4B", dot: "●" },
  expiry: { label: "ใกล้หมดอายุ", title: "ต้องต่ออายุเร็วๆ นี้", accent: "#E0A100", dot: "▲" },
  ack: { label: "รับทราบ", title: "รับทราบปัญหาแล้ว", accent: "#8A8A8A", dot: "●" },
};

const text = (t: string, o: Box = {}): Box => ({
  type: "text",
  text: t || " ",
  color: INK,
  wrap: true,
  ...o,
});

const kv = (label: string, value: string): Box => ({
  type: "box",
  layout: "horizontal",
  margin: "md",
  contents: [
    text(label, { size: "sm", color: MUTED, flex: 2 }),
    text(value, { size: "sm", weight: "bold", flex: 5, align: "end" }),
  ],
});

export function bkkTime(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** rows: [label, value] pairs shown in the white card, e.g. ["สาเหตุ", "เชื่อมต่อไม่ได้"]. */
export function uptimeFlex(
  kind: UptimeKind,
  host: string,
  url: string,
  rows: [string, string][],
  title?: string,
): FlexMessage {
  const s = STYLE[kind];
  const heading = title ?? s.title;
  return {
    type: "flex",
    altText: `${s.label}: ${host} · ${heading}`.slice(0, 400),
    contents: {
      type: "bubble",
      size: "kilo",
      header: {
        type: "box",
        layout: "vertical",
        paddingAll: "18px",
        backgroundColor: INK,
        contents: [
          {
            type: "box",
            layout: "baseline",
            spacing: "sm",
            contents: [
              text("SAMECOR", { size: "xs", color: "#EE3D29", weight: "bold", flex: 0 }),
              text(`${s.dot} ${s.label}`, {
                size: "xs",
                color: s.accent,
                weight: "bold",
                align: "end",
              }),
            ],
          },
          text(heading, { size: "xl", weight: "bold", color: "#FFFFFF", margin: "sm" }),
          text(host, { size: "sm", color: "#BDBDBD", margin: "xs" }),
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        backgroundColor: CREAM,
        contents: [
          {
            type: "box",
            layout: "vertical",
            paddingAll: "14px",
            cornerRadius: "12px",
            backgroundColor: "#FFFFFF",
            contents: [
              {
                type: "box",
                layout: "vertical",
                height: "4px",
                cornerRadius: "2px",
                backgroundColor: s.accent,
                contents: [{ type: "filler" }],
              },
              ...rows.map(([l, v]) => kv(l, v)),
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "12px",
        backgroundColor: CREAM,
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            color: INK,
            action: { type: "uri", label: "เปิดเว็บ", uri: url },
          },
        ],
      },
    },
  };
}
