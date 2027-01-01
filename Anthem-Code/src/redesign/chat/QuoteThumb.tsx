import type { CSSProperties } from "react";
import { useSignedStorageUrl } from "@/hooks/useSignedStorageUrl";
import type { ChatQuote } from "./useChatStore";
import "../styles/chat-quote.css";

const bg = (url: string | null | undefined): CSSProperties | undefined => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/** The small picture beside a reply's quote and in the reply bar (owner 2027-01-01): the answered picture or work. */
export default function QuoteThumb({ thumb, size = 36 }: { thumb: ChatQuote["thumb"]; size?: number }) {
  const signed = useSignedStorageUrl(thumb?.path ?? null);
  if (!thumb) return null;
  const url = thumb.path ? signed : thumb.url;
  return <span aria-hidden="true" className="ch-qth" style={{ width: size, height: size, ...bg(url) }} />;
}
