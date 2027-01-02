/** Asks the main site, with its public key, whether a profile or a post is really there and whose it is. */
const read = async (/** @type {string} */ path, /** @type {string} */ schema) => {
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  const res = await fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: key, "Accept-Profile": schema }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("samecor_silent");
  return res.json();
};

/** The handle as its owner wrote it, or an error the page has words for. @param {unknown} raw @returns {Promise<string>} */
export async function profileOf(raw) {
  const handle = String(raw ?? "").trim().replace(/^@/, "");
  if (!handle) return "";
  if (!/^[A-Za-z0-9_.-]{2,40}$/.test(handle)) throw new Error("profile_handle");
  const [p] = await read(`profiles_public?select=username&username=ilike.${encodeURIComponent(handle.replace(/_/g, "\\_"))}&limit=1`, "public");
  if (!p) throw new Error("profile_missing");
  return p.username;
}

/** A post may be sold only by the profile that made it. @param {string} post @param {string} profile the shop's own handle */
export async function postBelongs(post, profile) {
  if (!profile) throw new Error("profile_first");
  const [w] = await read(`projects?select=owner_id,status,title,cover_url&id=eq.${encodeURIComponent(post)}`, "anthem");
  if (!w) throw new Error("post_missing");
  const [p] = await read(`profiles_public?select=username&user_id=eq.${w.owner_id}`, "public");
  if (p?.username?.toLowerCase() !== profile.toLowerCase()) throw new Error("post_not_yours");
  return { title: String(w.title ?? ""), image: /^https:/.test(w.cover_url ?? "") ? w.cover_url : "" };
}

/** What this profile shows everybody, newest first. @param {string} profile @returns {Promise<{ id: string, title: string, image: string }[]>} */
export async function postsOf(profile) {
  const [p] = await read(`profiles_public?select=user_id&username=ilike.${encodeURIComponent(profile.replace(/_/g, "\\_"))}&limit=1`, "public");
  if (!p) return [];
  const rows = await read(`projects?select=id,title,cover_url&owner_id=eq.${p.user_id}&status=eq.Published&order=created_at.desc&limit=60`, "anthem");
  return rows.map((/** @type {any} */ w) => ({ id: w.id, title: w.title ?? "", image: /^https:/.test(w.cover_url ?? "") ? w.cover_url : "" }));
}
