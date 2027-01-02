import { describe, expect, it } from "vitest";
import { clipSize, recordCoverClip } from "@/lib/recordCoverClip";

describe("clipSize", () => {
  it("caps the long side and keeps both sides even", () => {
    expect(clipSize(2160, 2700, 640)).toEqual([512, 640]);
    expect(clipSize(1920, 1080, 640)).toEqual([640, 360]);
  });
  it("never enlarges a small clip", () => {
    expect(clipSize(301, 201, 640)).toEqual([302, 202]);
  });
});

it("says so when the browser has no MP4 recorder", async () => {
  await expect(recordCoverClip(new Blob(["x"]), { longSide: 640, seconds: 1 })).rejects.toThrow("no MP4 recorder");
});
