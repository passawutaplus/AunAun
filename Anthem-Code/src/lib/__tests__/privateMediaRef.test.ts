import { describe, expect, it } from "vitest";
import {
  chatMediaPath,
  isPrivateMediaRef,
  mediaRefKey,
  mediaRefRoom,
  parseMediaRef,
  privateMediaPath,
  privateMediaRef,
} from "@/lib/privateMediaRef";

const ROOM = "0b6a3c1e-2f4d-4e5a-9b8c-7d6e5f4a3b2c";
const FILE = "11111111-2222-4333-8444-555555555555";

describe("privateMediaRef paths", () => {
  it("builds chat paths the storage policy accepts (chat/<room>/<uuid>.<ext>)", () => {
    expect(chatMediaPath(ROOM, "webp", FILE)).toBe(`chat/${ROOM}/${FILE}.webp`);
    expect(chatMediaPath(ROOM.toUpperCase(), ".JPG", FILE)).toBe(`chat/${ROOM}/${FILE}.jpg`);
    expect(chatMediaPath(ROOM, "png")).toMatch(new RegExp(`^chat/${ROOM}/[0-9a-f-]{36}\\.png$`));
  });

  it("refuses ids and names that would leave the folder", () => {
    expect(() => chatMediaPath("not-a-room", "jpg")).toThrow();
    expect(() => chatMediaPath(ROOM, "../x")).toThrow();
    expect(() => privateMediaPath("cv", ROOM, "../a.pdf")).toThrow();
    expect(() => privateMediaPath("collab-plans", ROOM, "a/b.png")).toThrow();
    expect(privateMediaPath("collab-plans", ROOM, `${FILE}-brief.pdf`)).toBe(`collab-plans/${ROOM}/${FILE}-brief.pdf`);
  });

  it("stores refs with the bucket in front", () => {
    const ref = privateMediaRef(`chat/${ROOM}/${FILE}.jpg`);
    expect(ref).toBe(`private-media/chat/${ROOM}/${FILE}.jpg`);
    expect(isPrivateMediaRef(ref)).toBe(true);
    expect(isPrivateMediaRef(`anthem/chat/${ROOM}/${FILE}.jpg`)).toBe(false);
    expect(isPrivateMediaRef(null)).toBe(false);
  });
});

describe("parseMediaRef", () => {
  it("reads new private refs", () => {
    expect(parseMediaRef(`private-media/chat/${ROOM}/${FILE}.jpg`)).toEqual({
      kind: "private",
      bucket: "private-media",
      path: `chat/${ROOM}/${FILE}.jpg`,
    });
  });

  it("keeps old paths in the public bucket (messages sent before the move)", () => {
    expect(parseMediaRef(`anthem/chat/${ROOM}/${FILE}.jpg`)).toEqual({
      kind: "legacy",
      bucket: "project-media",
      path: `anthem/chat/${ROOM}/${FILE}.jpg`,
    });
    expect(parseMediaRef(`project-media/anthem/collab-plans/${ROOM}/${FILE}-a.png`)).toMatchObject({
      kind: "legacy",
      path: `anthem/collab-plans/${ROOM}/${FILE}-a.png`,
    });
  });

  it("passes full URLs through and drops empty or unsafe refs", () => {
    expect(parseMediaRef("https://cdn.example.com/x.png")).toEqual({ kind: "url", url: "https://cdn.example.com/x.png" });
    expect(parseMediaRef("blob:http://localhost/abc")).toMatchObject({ kind: "url" });
    expect(parseMediaRef("")).toBeNull();
    expect(parseMediaRef("   ")).toBeNull();
    expect(parseMediaRef(undefined)).toBeNull();
    expect(parseMediaRef("private-media/")).toBeNull();
    expect(parseMediaRef("private-media/chat/../cv/x.pdf")).toBeNull();
    expect(parseMediaRef("javascript:alert(1)")).toMatchObject({ kind: "legacy" });
  });

  it("gives one cache key per object", () => {
    const a = parseMediaRef(`private-media/chat/${ROOM}/${FILE}.jpg`)!;
    const b = parseMediaRef(`  private-media/chat/${ROOM}/${FILE}.jpg `)!;
    expect(mediaRefKey(a)).toBe(mediaRefKey(b));
    expect(mediaRefKey(parseMediaRef(`anthem/chat/${ROOM}/${FILE}.jpg`)!)).toBe(`project-media/anthem/chat/${ROOM}/${FILE}.jpg`);
  });

  it("finds the room of chat and collab-plan refs, old and new", () => {
    expect(mediaRefRoom(`private-media/chat/${ROOM}/${FILE}.jpg`)).toBe(ROOM);
    expect(mediaRefRoom(`private-media/collab-plans/${ROOM}/${FILE}-a.png`)).toBe(ROOM);
    expect(mediaRefRoom(`anthem/chat/${ROOM}/${FILE}.jpg`)).toBe(ROOM);
    expect(mediaRefRoom(`private-media/cv/${ROOM}/${FILE}.pdf`)).toBeNull();
    expect(mediaRefRoom(`anthem/${ROOM}/cover.webp`)).toBeNull();
    expect(mediaRefRoom("https://x.test/a.png")).toBeNull();
  });
});
