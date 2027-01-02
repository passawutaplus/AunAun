import { beforeEach, describe, expect, it, vi } from "vitest";

const marked = vi.hoisted(() => vi.fn());
vi.mock("@/lib/artworkWatermark", () => ({ watermarkImage: marked }));
vi.mock("@/lib/downloadBlob", () => ({ downloadBlob: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Mali K", username: "mali" } }) }) }) }) },
}));
import { downloadBlob } from "@/lib/downloadBlob";
import { pictureOwner, saveArtwork, storedUrl } from "@/lib/artworkSave";
import { useSaveImage } from "@/lib/saveImageStore";

const uid = "0a1b2c3d-0000-4000-8000-00000000000a";
const file = (n: string) => `https://zkflkpbmbozrchqncpzi.supabase.co/storage/v1/object/public/project-media/anthem/${uid}/w/${n}.webp`;
const clean = new Blob(["clean"], { type: "image/webp" });

beforeEach(() => {
  vi.mocked(downloadBlob).mockClear();
  marked.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => clean })));
  useSaveImage.setState({ menu: null, note: null });
});

describe("saving a work's picture", () => {
  it("finds the stored file and its artist behind the optimizer's address", () => {
    const src = `/_vercel/image?url=${encodeURIComponent(file("a"))}&w=640&q=75`;
    expect(storedUrl(src)).toBe(file("a"));
    expect(pictureOwner(storedUrl(src))).toBe(uid);
  });

  it("saves the marked copy, named after the artist", async () => {
    marked.mockResolvedValue(new Blob(["marked"], { type: "image/jpeg" }));
    await saveArtwork(file("b"));
    expect(marked).toHaveBeenCalledWith(clean, "Mali K");
    expect(vi.mocked(downloadBlob).mock.calls[0][1]).toBe("Mali-K-samecor.jpg");
    expect(useSaveImage.getState().note).toBe("saved");
  });

  it("gives nothing rather than the clean picture when the mark fails", async () => {
    marked.mockRejectedValue(new Error("no canvas"));
    await saveArtwork(file("c"));
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(useSaveImage.getState().note).toBe("failed");
  });
});
