import { supabase } from "@/integrations/supabase/client";
import { watermarkImage } from "@/lib/artworkWatermark";
import { downloadBlob } from "@/lib/downloadBlob";
import { useSaveImage } from "@/lib/saveImageStore";

/**
 * "Save image" for a work's picture (owner 2027-01-02): a copy at full size with "artist · samecor" over it.
 * The name is that of the person whose folder the file is in, so it is right wherever the picture is shown.
 */

/** The stored file behind a picture on the page: the optimizer's address carries it in `url`. */
export function storedUrl(src: string): string {
  try {
    const u = new URL(src, window.location.href);
    return (u.pathname === "/_vercel/image" && u.searchParams.get("url")) || u.href;
  } catch {
    return src;
  }
}

/** project-media/<area>/<user id>/… → the user id. */
export function pictureOwner(url: string): string | null {
  return /\/project-media\/(?:[a-z0-9_-]+\/)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\//i.exec(url)?.[1]?.toLowerCase() ?? null;
}

const names = new Map<string, string>();
async function artistName(uid: string | null): Promise<string> {
  if (!uid) return "";
  const known = names.get(uid);
  if (known !== undefined) return known;
  const { data } = await supabase.from("profiles_public").select("display_name, username").eq("user_id", uid).maybeSingle();
  const name = data?.display_name?.trim() || data?.username || "";
  if (name) names.set(uid, name);
  return name;
}

const fileName = (artist: string, type: string) => {
  const slug = artist.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 40);
  return `${slug ? `${slug}-` : ""}samecor.${type === "image/png" ? "png" : "jpg"}`;
};

async function make(url: string): Promise<File> {
  const [res, artist] = await Promise.all([fetch(url), artistName(pictureOwner(url)).catch(() => "")]);
  const picture = res.ok ? await res.blob() : null;
  if (!picture?.type.startsWith("image/")) throw new Error("no picture");
  const marked = await watermarkImage(picture, artist);
  return new File([marked], fileName(artist, marked.type), { type: marked.type });
}

/** Only the last picture is kept: these files are large. */
let last: { url: string; file: Promise<File> } | null = null;

/** Starts making the copy, so it is usually ready by the time "Save image" is pressed. */
export function prepareArtwork(src: string): Promise<File> {
  const url = storedUrl(src);
  if (last?.url === url) return last.file;
  const job = { url, file: make(url) };
  last = job;
  job.file.catch(() => {
    if (last === job) last = null; // the next press tries again
  });
  return job.file;
}

const touchDevice = () => window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;

/**
 * Phones get the share sheet ("Save Image" puts it in Photos); computers and the Android app get the file in
 * Downloads. If the picture took so long that the phone no longer accepts the press, the menu opens with it ready.
 */
export async function saveArtwork(src: string): Promise<void> {
  const ui = useSaveImage.getState();
  ui.say("busy");
  try {
    const file = await prepareArtwork(src);
    if (touchDevice() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        ui.say(null); // the phone says itself what was done with it
      } catch (e) {
        const why = (e as { name?: string })?.name;
        if (why === "NotAllowedError") ui.open({ src, x: 0, y: 0, touch: true, href: null });
        else if (why === "AbortError") ui.say(null);
        else throw e;
      }
      return;
    }
    downloadBlob(file, file.name);
    ui.say("saved");
  } catch {
    ui.say("failed");
  }
}
