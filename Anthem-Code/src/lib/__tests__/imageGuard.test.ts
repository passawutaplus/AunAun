import { describe, expect, it } from "vitest";
import { isProtectedMedia } from "@/lib/imageGuard";

const BASE = "https://zkflkpbmbozrchqncpzi.supabase.co/storage/v1/object/public/project-media/u/work.webp";

function img(src: string, parent?: HTMLElement) {
  const el = document.createElement("img");
  el.src = src;
  (parent ?? document.body).appendChild(el);
  return el;
}

describe("isProtectedMedia", () => {
  it("protects a direct artwork url", () => expect(isProtectedMedia(img(BASE))).toBe(true));
  it("protects the optimizer url", () =>
    expect(isProtectedMedia(img(`/_vercel/image?url=${encodeURIComponent(BASE)}&w=1080&q=75`))).toBe(true));
  it("ignores other images", () => expect(isProtectedMedia(img("https://samecor.com/logo.png"))).toBe(false));
  it("respects data-allow-save", () => {
    const wrap = document.createElement("div");
    wrap.setAttribute("data-allow-save", "");
    document.body.appendChild(wrap);
    expect(isProtectedMedia(img(BASE, wrap))).toBe(false);
  });
  it("ignores non-media targets", () => expect(isProtectedMedia(document.body)).toBe(false));
});
