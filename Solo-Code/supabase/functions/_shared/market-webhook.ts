// The admin group's buttons, words and slips that belong to the marketplace (called by line-admin-webhook).
import { defaultVisionModel, geminiGenerateWithParts, getGeminiApiKey } from "./gemini.ts";
import { withMarket } from "./market-db.ts";
import {
  type MarketEvent,
  onMarketEvent,
  parseSlip,
  SLIP_PROMPT,
  type SlipRead,
} from "./market-line.ts";

const MAX_BYTES = 8_000_000;

async function readSlip(token: string, messageId: string): Promise<SlipRead | null> {
  if (!/^\d+$/.test(messageId)) return null;
  const res = await fetch(`https://api-data.line.me/v2/bot/message/${messageId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const mimeType = (res.headers.get("content-type") ?? "").split(";")[0];
  if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(mimeType)) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) return null;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const answer = await geminiGenerateWithParts(getGeminiApiKey(), defaultVisionModel(), {
    systemInstruction: SLIP_PROMPT,
    userParts: [{ inlineData: { mimeType, data: btoa(binary) } }, { text: "Read this slip." }],
    temperature: 0,
    json: true,
  });
  return parseSlip(answer);
}

/** Answers in the group when the event is about the marketplace. Never throws: the other bot duties must go on. */
export async function marketplaceEvent(
  token: string,
  ev: MarketEvent & { replyToken?: string },
): Promise<void> {
  try {
    const messages = await withMarket((ask) => onMarketEvent(ask, ev, (id) => readSlip(token, id)));
    if (!messages.length || !ev.replyToken) return;
    const res = await fetch("https://api.line.me/v2/bot/message/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ replyToken: ev.replyToken, messages }),
    });
    if (!res.ok)
      console.error("[market-webhook] reply", res.status, (await res.text()).slice(0, 200));
  } catch (e) {
    console.error("[market-webhook]", e instanceof Error ? e.message : e);
  }
}
