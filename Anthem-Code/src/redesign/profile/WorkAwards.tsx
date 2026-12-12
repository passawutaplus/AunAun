import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isSchemaMismatchError } from "@/lib/supabaseErrors";
import { isColumnMissing, noteMissingColumns } from "@/server/missingColumns";
import { parseAwards, type AwardItem } from "../lib/awards";
import { awt } from "../text/awards";
import AwardList from "../work/AwardList";

type Row = { id: string; title: string | null; awards: unknown };

/** Awards of one person's published works, newest year first (migration 20261212100000; none before it runs). */
async function getProfileAwards(userId: string): Promise<Array<AwardItem & { note: string; href: string }>> {
  // Known missing this session (getWork or an earlier profile found out): no request that can only fail.
  if (isColumnMissing("projects", "awards")) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.from("projects") as any).select("id, title, awards").eq("owner_id", userId).eq("status", "Published").limit(300);
  if (error) {
    if (isSchemaMismatchError(error)) {
      noteMissingColumns("projects", error, ["awards"]);
      return [];
    }
    throw error;
  }
  const out: Array<AwardItem & { note: string; href: string }> = [];
  for (const r of (data ?? []) as Row[]) {
    for (const a of parseAwards(r.awards)) out.push({ ...a, note: awt("ofWork", { title: r.title?.trim() || "—" }), href: `/showcase/${r.id}` });
  }
  return out.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}

/** Profile › About: "Awards" gathered from the works (owner 2026-12-11). Nothing when there are none. */
export default function WorkAwards({ userId }: { userId: string }) {
  const { data } = useQuery({ queryKey: ["sc-profile-awards", userId], queryFn: () => getProfileAwards(userId), staleTime: 60_000 });
  if (!data?.length) return null;
  return (
    <div className="pf-about">
      <h3>{awt("title")}</h3>
      <div className="pf-about-body">
        <AwardList items={data} label={awt("title")} />
      </div>
    </div>
  );
}
