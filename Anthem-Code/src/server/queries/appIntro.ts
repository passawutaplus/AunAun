import { supabase } from "@/integrations/supabase/client";
import { profilesPublicFrom } from "@/lib/profileAccess";
import { getShowcaseRows, type ShowcaseRow } from "./showcase";

/**
 * Real data for the app's first-open intro (owner 2026-12-13: "no AI people, real events, our own profile").
 * Every part is optional: when a query fails the slide keeps its plain shapes.
 */

/** The profile shown on the "One link, your portfolio." slide (owner's own account). */
export const INTRO_PROFILE_USERNAME = "passawut.a.plus";

/** Works the owner picked for the "A space for your work." slide (Pinterest-style, own proportions). */
export const INTRO_SPACE_IDS = [
  "eb325e2d-6e04-4eb9-a665-43a50c065dc1",
  "2fd0f2b2-4324-4bc8-9e22-5b62e851c1a6",
  "abb261ec-d9e7-470b-b290-0a6aa0d03248",
  "1fa5f711-4b42-4de1-a755-4573d5e89ce0",
  "2fc1aa37-56d2-4b99-89d5-db80b6871305",
  "9686a6ff-52b1-4383-b6aa-eadc3ae4dd39",
  "89f8e7c3-22d9-44ba-891b-681ad30d0c64",
  "7c838cda-d97a-4bfe-8e54-c4eb5dc3b697",
  "ca555dc6-69d7-4224-b825-a4c9c64cbca4",
] as const;

/** The profile's works shown on its card (owner's picks; newest works fill in when one is gone). */
export const INTRO_PROFILE_WORK_IDS = [
  "acfff42e-8539-4979-a7a3-7ca439e26f68",
  "3a08479e-ec0b-40bd-b54c-cb1a2724460a",
  "70c9e4fe-8ee2-478f-97d9-17569f803ebe",
] as const;

/** Accounts whose picture is not a profile picture (test accounts). */
const AVATAR_SKIP = new Set(["tester_app"]);

export type IntroPerson = { id: string; username: string | null; avatar: string };
export type IntroProfile = { name: string; username: string; avatar: string | null; works: string[] };
export type IntroEvent = { id: string; title: string; category: string; starts_on: string | null; ends_on: string | null; cover: string };

const cover = (r: ShowcaseRow) => r.cover_url || r.gallery_urls?.[0] || "";

/** Real profile pictures of members (illustrations, logos, photos — whatever people chose). */
export async function getIntroPeople(): Promise<IntroPerson[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (profilesPublicFrom() as any)
    .select("user_id, username, avatar_url")
    .not("avatar_url", "is", null)
    .neq("avatar_url", "")
    .limit(40);
  if (error) throw error;
  return ((data ?? []) as Array<{ user_id: string; username: string | null; avatar_url: string }>)
    .filter((p) => p.avatar_url?.trim() && !AVATAR_SKIP.has(p.username ?? ""))
    .map((p) => ({ id: p.user_id, username: p.username, avatar: p.avatar_url }));
}

export async function getIntroProfile(): Promise<IntroProfile | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (profilesPublicFrom() as any)
    .select("user_id, username, display_name, avatar_url")
    .eq("username", INTRO_PROFILE_USERNAME)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const rows = await getShowcaseRows({ ownerIds: [data.user_id] }, 0, 11);
  const rank = (id: string) => {
    const i = (INTRO_PROFILE_WORK_IDS as readonly string[]).indexOf(id);
    return i < 0 ? 99 : i;
  };
  const works = [...rows].sort((a, b) => rank(a.id) - rank(b.id)).map(cover).filter(Boolean).slice(0, 3);
  return { name: data.display_name || data.username, username: data.username, avatar: data.avatar_url || null, works };
}

export async function getIntroSpace(): Promise<string[]> {
  const rows = await getShowcaseRows({ ids: INTRO_SPACE_IDS }, 0, INTRO_SPACE_IDS.length - 1);
  const byId = new Map(rows.map((r) => [r.id, cover(r)]));
  return INTRO_SPACE_IDS.map((id) => byId.get(id) ?? "").filter(Boolean);
}

const EVENT_SELECT = "id, title, category, starts_on, ends_on, cover_url, gallery_urls";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const events = () => (supabase.from("events" as never) as any).select(EVENT_SELECT).eq("status", "published").is("parent_id", null);
const toEvent = (e: { id: string; title: string; category: string; starts_on: string | null; ends_on: string | null; cover_url: string | null; gallery_urls?: string[] | null }): IntroEvent | null => {
  const c = e.cover_url?.trim() || e.gallery_urls?.find((u) => !!u?.trim()) || "";
  return c ? { id: e.id, title: e.title, category: e.category, starts_on: e.starts_on, ends_on: e.ends_on, cover: c } : null;
};

/** The next Design Week (highlight) and the open calls closing soonest. */
export async function getIntroEvents(today: string): Promise<{ highlight: IntroEvent | null; calls: IntroEvent[] }> {
  const [dw, oc] = await Promise.all([
    events().ilike("title", "%design week%").gte("ends_on", today).order("starts_on", { ascending: true }).limit(3),
    events().eq("category", "open_call").gte("ends_on", today).order("ends_on", { ascending: true }).limit(8),
  ]);
  if (dw.error) throw dw.error;
  if (oc.error) throw oc.error;
  const highlight = (dw.data ?? []).map(toEvent).find(Boolean) ?? null;
  const calls = (oc.data ?? []).map(toEvent).filter((e: IntroEvent | null): e is IntroEvent => !!e).slice(0, 2);
  return { highlight, calls };
}
