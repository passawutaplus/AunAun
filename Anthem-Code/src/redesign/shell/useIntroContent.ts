import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { homeEventsQuery } from "../main/useHomeEvents";
import type { HomeEventRow } from "@/server/queries/homeEvents";
import { getCreatorProfiles } from "@/server/queries/creators";
import { getProfilePage, getProfileWorks } from "@/server/queries/profilePage";
import { getShowcaseRows } from "@/server/queries/showcase";
import type { TouchWork } from "../text/useTouchWorks";

/**
 * Real content for the app intro (owner 2026-12-13): picked works for "A space", real profile pictures of the app
 * mixed with graphic ones (no AI-made people), the owner's own profile for "One link", and live events with
 * Bangkok Design Week as the highlight. Anything that is missing (unpublished, ended, offline) is left out,
 * and the intro falls back to the random works of useTouchWorks.
 */

/** "A space": good-looking works of different shapes, in the order they are laid out. */
const SPACE_IDS = [
  "fcfc7df2-41dc-4b1b-9759-2892b700c83c", // III Brand01 (tall)
  "acfff42e-8539-4979-a7a3-7ca439e26f68", // light bends and silence glows (square)
  "2fd0f2b2-4324-4bc8-9e22-5b62e851c1a6", // Little Greta's Rhymes (tall)
  "774e5422-8153-4ef3-9dd0-9d0f52dfe7a0", // S&N Presentation (wide)
  "256ee29f-8d13-4ba5-8d75-7f5a8501fac5", // To day (tall)
  "abb261ec-d9e7-470b-b290-0a6aa0d03248", // Kwanrapee Branding (wide)
  "e0eb9a8c-bd2e-4b0f-a401-e7cdf7c8aedc", // Hope (wide)
  "c2b5651b-2908-4527-b820-b29e9c9273e9", // Fall (tall)
  "76c70ddf-fa96-4f6a-9191-7d44b38812e3", // Ignite (square)
  "3a08479e-ec0b-40bd-b54c-cb1a2724460a", // Tra+veler
  "ca555dc6-69d7-4224-b825-a4c9c64cbca4", // FREED OM by B3 (wide)
  "2d6099c9-5858-43b2-b62e-32ef0b6c3e0a", // III Brand03 (tall)
];

/**
 * "People": profile pictures people uploaded to the app, chosen so the row mixes a drawing, a character, a logo
 * and a photo (no clear faces of other members, no AI-made people). `pos` keeps the subject in the circle.
 */
const PEOPLE: { id: string; pos?: string }[] = [
  { id: "82039b6d-cdf4-4c46-958a-d770d849382c", pos: "50% 25%" }, // passawut.a.plus: drawn portrait
  { id: "3d43d3db-7c62-4d6e-97ca-22a9c546b9e1", pos: "50% 30%" }, // msk.petch: monster character
  { id: "bdebbdc3-d312-4fc3-8a51-0588c6f054b0", pos: "50% 62%" }, // goodnight: photo at the sea
  { id: "a9fcadcb-b000-4c75-ae2a-e59b805a350a" }, // a.plus.studio1997: logo
];
/** A work shown as a graphic circle between the profile pictures. */
const PEOPLE_GRAPHIC = "1fa5f711-4b42-4de1-a755-4573d5e89ce0"; // E+xplorers
const CHIP_PERSON = "3d43d3db-7c62-4d6e-97ca-22a9c546b9e1";

/** "One link, your portfolio": the owner's own profile. */
const PROFILE_HANDLE = "passawut.a.plus";

/** "Open calls and shows": the highlight, then open calls still taking entries (these first, then any). */
const HIGHLIGHT_SLUG = "bangkok-design-week-2027-design-to-last";
const OPEN_CALL_IDS = [
  "14afde81-ac8f-4085-a1e0-9fb50db0f57e", // 65 ปี ไทย–สหภาพยุโรป logo contest
  "1b76c8ea-bd3f-42ea-85ef-8518ab946c68", // CEA Content Lab 2027
  "f0656b19-b23e-4c6d-b56f-3011e5307712", // The New Artisans 2027
  "946b9177-5804-460a-b6a7-ebbcce5e5d77", // Sony World Photography Awards 2027
  "dc00d372-635e-4e2b-8ad8-665831a971a0", // Thailand Music Exchange 2027
];

export type IntroPerson = { src: string; pos?: string };
export type IntroProfile = { name: string; handle: string; avatar: string | null; works: TouchWork[] };
export type IntroEvent = HomeEventRow & { daysLeft: number | null };

const toWork = (r: { id: string; cover_url: string | null; gallery_urls: string[] | null; cover_width: number | null; cover_height: number | null }): TouchWork | null => {
  const src = r.cover_url || r.gallery_urls?.[0] || "";
  const ratio = r.cover_width && r.cover_height ? r.cover_width / r.cover_height : 1;
  return src ? { id: r.id, src, ratio } : null;
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((Date.parse(`${toIso.slice(0, 10)}T00:00:00`) - Date.parse(`${fromIso}T00:00:00`)) / 86_400_000);

export function useIntroContent() {
  const space = useQuery({
    queryKey: ["sc-intro-space"],
    queryFn: () => getShowcaseRows({ ids: [...SPACE_IDS, PEOPLE_GRAPHIC] }, 0, SPACE_IDS.length + 1),
    staleTime: 10 * 60_000,
  });
  const people = useQuery({
    queryKey: ["sc-intro-people"],
    queryFn: () => getCreatorProfiles(PEOPLE.map((p) => p.id)),
    staleTime: 10 * 60_000,
  });
  const profile = useQuery({
    queryKey: ["sc-intro-profile", PROFILE_HANDLE],
    queryFn: async (): Promise<IntroProfile | null> => {
      const p = await getProfilePage(PROFILE_HANDLE);
      if (!p) return null;
      const works = (await getProfileWorks(p.user_id)).flatMap((w) => toWork(w) ?? []).slice(0, 3);
      return { name: p.display_name || p.username || PROFILE_HANDLE, handle: p.username || PROFILE_HANDLE, avatar: p.avatar_url, works };
    },
    staleTime: 10 * 60_000,
  });
  const events = useQuery(homeEventsQuery);

  return useMemo(() => {
    const byId = new Map((space.data ?? []).map((r) => [r.id, r]));
    const spaceWorks = SPACE_IDS.flatMap((id) => {
      const r = byId.get(id);
      return (r && toWork(r)) || [];
    });
    const graphicRow = byId.get(PEOPLE_GRAPHIC);
    const graphic = graphicRow ? toWork(graphicRow) : null;

    const avatars = new Map((people.data ?? []).map((p) => [p.user_id, p.avatar_url]));
    const peopleList: IntroPerson[] = PEOPLE.flatMap((p) => {
      const src = avatars.get(p.id);
      return src ? [{ src, pos: p.pos }] : [];
    });
    // the graphic sits in the middle of the row, so pictures and graphics alternate
    if (graphic) peopleList.splice(Math.min(2, peopleList.length), 0, { src: graphic.src });
    const chipSrc = avatars.get(CHIP_PERSON);
    const chip: IntroPerson | null = chipSrc ? { src: chipSrc, pos: "50% 30%" } : null;

    const today = todayIso();
    const all = events.data ?? [];
    const withDays = (e: HomeEventRow): IntroEvent => ({ ...e, daysLeft: e.ends_on ? daysBetween(today, e.ends_on) : null });
    const highlight = all.find((e) => e.slug === HIGHLIGHT_SLUG && (e.ends_on ?? e.starts_on ?? today) >= today) ?? null;
    const open = all.filter((e) => e.category === "open_call" && !e.parent_id && !!e.ends_on && e.ends_on >= today);
    const picked = [
      ...OPEN_CALL_IDS.flatMap((id) => open.find((e) => e.id === id) ?? []),
      ...open.filter((e) => !OPEN_CALL_IDS.includes(e.id)).sort((a, b) => (a.ends_on! < b.ends_on! ? -1 : 1)),
    ].slice(0, 2);

    return {
      space: spaceWorks,
      people: peopleList,
      chip,
      profile: profile.data ?? null,
      highlight: highlight ? withDays(highlight) : null,
      openCalls: picked.map(withDays),
    };
  }, [space.data, people.data, profile.data, events.data]);
}
