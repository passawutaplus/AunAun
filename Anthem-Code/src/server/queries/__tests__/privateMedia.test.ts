import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  signCalls: [] as { bucket: string; paths: string[]; ttl: number }[],
  deny: new Set<string>(),
  authListener: null as ((event: string) => void) | null,
}));
const { signCalls } = h;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string) => void) => {
        h.authListener = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://sb.test/storage/v1/object/public/${bucket}/${path}` } }),
        createSignedUrls: async (paths: string[], ttl: number) => {
          signCalls.push({ bucket, paths, ttl });
          return {
            data: paths.map((path) =>
              h.deny.has(path)
                ? { path, signedUrl: null, error: "Object not found" }
                : { path, signedUrl: `https://sb.test/storage/v1/object/sign/${bucket}/${path}?token=t${signCalls.length}`, error: null },
            ),
            error: null,
          };
        },
      }),
    },
  },
}));

import {
  SIGNED_MEDIA_REFRESH_MS,
  SIGNED_MEDIA_TTL_SEC,
  __resetMediaUrlCache,
  cachedMediaUrl,
  forgetMediaUrl,
  mediaUrl,
  mediaUrlRefreshAt,
  mediaUrls,
} from "@/server/queries/privateMedia";

const ROOM = "0b6a3c1e-2f4d-4e5a-9b8c-7d6e5f4a3b2c";
const A = `private-media/chat/${ROOM}/a.jpg`;
const B = `private-media/chat/${ROOM}/b.webp`;

beforeEach(() => {
  __resetMediaUrlCache();
  signCalls.length = 0;
  h.deny.clear();
});
afterEach(() => vi.useRealTimers());

describe("private media URLs", () => {
  it("does not touch the Supabase client on import (it is created lazily; no env in tests/CI)", () => {
    expect(h.authListener).toBeNull();
  });

  it("signs refs asked for in the same tick in one request, from the private bucket", async () => {
    const [a, b, again] = await Promise.all([mediaUrl(A), mediaUrl(B), mediaUrl(A)]);
    expect(signCalls).toHaveLength(1);
    expect(signCalls[0]).toEqual({ bucket: "private-media", paths: [`chat/${ROOM}/a.jpg`, `chat/${ROOM}/b.webp`], ttl: SIGNED_MEDIA_TTL_SEC });
    expect(a).toContain("/object/sign/private-media/chat/");
    expect(again).toBe(a);
    expect(b).toContain("b.webp");
  });

  it("caches for the session and signs again shortly before the URL runs out", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T10:00:00Z"));
    const first = await mediaUrl(A);
    expect(cachedMediaUrl(A)).toBe(first);
    expect(mediaUrlRefreshAt(A)).toBe(Date.now() + SIGNED_MEDIA_TTL_SEC * 1000 - SIGNED_MEDIA_REFRESH_MS);
    await mediaUrl(A);
    expect(signCalls).toHaveLength(1);

    vi.setSystemTime(Date.now() + SIGNED_MEDIA_TTL_SEC * 1000 - SIGNED_MEDIA_REFRESH_MS + 1);
    expect(cachedMediaUrl(A)).toBeNull();
    const second = await mediaUrl(A);
    expect(signCalls).toHaveLength(2);
    expect(second).not.toBe(first);
  });

  it("forgets a URL on request (picture failed to load)", async () => {
    await mediaUrl(A);
    forgetMediaUrl(A);
    expect(cachedMediaUrl(A)).toBeNull();
    await mediaUrl(A);
    expect(signCalls).toHaveLength(2);
  });

  it("gives null for files it may not sign and does not cache that", async () => {
    h.deny.add(`chat/${ROOM}/a.jpg`);
    expect(await mediaUrl(A)).toBeNull();
    h.deny.clear();
    expect(await mediaUrl(A)).toContain("a.jpg");
  });

  it("keeps the old public URL for paths stored before the move, without a request", async () => {
    const old = `anthem/chat/${ROOM}/old.jpg`;
    expect(cachedMediaUrl(old)).toBe(`https://sb.test/storage/v1/object/public/project-media/${old}`);
    expect(await mediaUrl(`project-media/${old}`)).toBe(`https://sb.test/storage/v1/object/public/project-media/${old}`);
    expect(await mediaUrl("https://cdn.test/x.png")).toBe("https://cdn.test/x.png");
    expect(await mediaUrl("")).toBeNull();
    expect(signCalls).toHaveLength(0);
  });

  it("returns many URLs in order", async () => {
    const urls = await mediaUrls([B, null, `anthem/chat/${ROOM}/old.jpg`, A]);
    expect(urls[0]).toContain("b.webp");
    expect(urls[1]).toBeNull();
    expect(urls[2]).toContain("/object/public/project-media/");
    expect(urls[3]).toContain("a.jpg");
    expect(signCalls).toHaveLength(1);
  });

  it("drops cached URLs on sign-out", async () => {
    await mediaUrl(A);
    h.authListener?.("SIGNED_OUT");
    expect(cachedMediaUrl(A)).toBeNull();
  });
});
