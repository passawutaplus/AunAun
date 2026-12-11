import { useCallback, useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { DEFAULT_SIMILAR_ASPECTS, SIMILAR_ASPECTS, useSimilarImages, type SimilarAspect } from "@/hooks/useSimilarImages";
import { isProxyableImageUrl, proxiedImageUrl } from "@/lib/imageProxy";
import { useTiles } from "../explore/useTiles";
import { similarHref } from "../explore/explore";
import Masonry from "../main/Masonry";
import ScLoader from "../main/ScLoader";
import { useSaveFlow } from "../main/useSaveFlow";
import type { TileWork } from "../main/WorkTile";
import { usePictureRatios, useWork } from "../work/useWork";
import { similarSeo, usePageSeo } from "../lib/usePageSeo";
import { tw, type WorkKey } from "../text/work";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/main.css";
import "../styles/profile.css";
import "../styles/explore.css";

/** A match this close is "ใกล้เคียงมาก" (old page). */
const STRONG = 0.3;

/** Words of the four kinds of likeness (the old engine's SIMILAR_ASPECTS labels are Thai only): label, hint. */
const ASPECT_WORDS: Record<SimilarAspect, [label: WorkKey, hint: WorkKey]> = {
  color: ["smColor", "smColorHint"],
  style: ["smStyle", "smStyleHint"],
  shape: ["smShape", "smShapeHint"],
  pattern: ["smPattern", "smPatternHint"],
};

/**
 * `/similar/:projectId?src=<picture>` (old URL; `?img=N` still works) — pictures by other people that
 * look like one picture of this work, laid out like a profile (owner 2026-11-28): the picture, its work and the
 * four kinds of likeness on the left, the matches on the right. Not in the mock. Matching is the old engine.
 */
export default function SimilarPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const location = useLocation();
  const [params] = useSearchParams();
  const srcParam = params.get("src") ?? "";
  // Only pictures from our own storage can be the source (the picture is read into a canvas).
  const src = srcParam && isProxyableImageUrl(srcParam) ? srcParam : undefined;
  const img = Math.max(0, Number(params.get("img")) || 0);
  const [aspects, setAspects] = useState<SimilarAspect[]>(DEFAULT_SIMILAR_ASPECTS);

  // Looking for similar pictures is not a visit to the work: no view counted.
  const { work, owner, media } = useWork(projectId, { countView: false });
  const row = work.data;
  usePageSeo(similarSeo(row));
  const pictures = useMemo(() => media.filter((m) => m.kind === "image"), [media]);
  const source = src ?? pictures[img]?.url ?? pictures[0]?.url ?? "";
  const sourceRatio = pictures.find((p) => p.url === source)?.ratio ?? null;

  const q = useSimilarImages(projectId, aspects, img, src);
  const ownerId = row?.owner_id ?? null;
  const results = useMemo(() => (q.data ?? []).filter((s) => !ownerId || s.owner_id !== ownerId), [q.data, ownerId]);
  const strongRows = useMemo(() => results.filter((s) => s.similarity >= STRONG), [results]);
  const otherRows = useMemo(() => results.filter((s) => s.similarity < STRONG), [results]);
  // Every picture at its own ratio (never cropped, like the tag page's masonry): the grid waits for the ratios.
  const pics = useMemo(
    () => [...(source ? [{ projectId, url: source }] : []), ...results.map((s) => ({ projectId: s.project_id, url: s.image_url }))],
    [projectId, source, results],
  );
  const ratios = usePictureRatios(pics);
  const { ratioOf } = ratios;
  const toRow = useCallback(
    (s: (typeof results)[number]) => ({ id: s.project_id, title: s.title, cover_url: null, owner_id: s.owner_id, picture: s.image_url, ratio: ratioOf(s.image_url) ?? null }),
    [ratioOf],
  );
  const strong = useTiles(useMemo(() => strongRows.map(toRow), [strongRows, toRow]));
  const others = useTiles(useMemo(() => otherRows.map(toRow), [otherRows, toRow]));
  const srcRatio = sourceRatio ?? (source ? ratioOf(source) : undefined) ?? null;
  const linkState = useMemo(() => ({ backgroundLocation: location, scList: [...strong, ...others].map((t) => t.id) }), [location, strong, others]);
  const saves = useSaveFlow();
  const toggleSave = (w: TileWork, el: HTMLElement) => saves.toggle({ id: w.id, title: w.title }, el);

  const flip = (a: SimilarAspect) =>
    setAspects((cur) => (cur.includes(a) ? (cur.length > 1 ? cur.filter((x) => x !== a) : cur) : [...cur, a]));

  const title = row?.title?.trim() || "";
  const artist = owner.data?.display_name?.trim() || owner.data?.username || "";
  return (
    <main className="sc-main pf-m ex-m">
      <div className="pf-grid">
        <aside aria-label={tw("smSource")} className="pf-aside ex-aside">
          <span className="ex-kick">{tw("smKicker")}</span>
          <h1>{tw("smTitle")}</h1>
          {row ? (
            <Link to={`/showcase/${projectId}`} className="ex-from">
              {tw("smFrom", { title: title || tw("wkUntitled") })}{artist ? ` · ${artist}` : ""}
            </Link>
          ) : null}
          {source ? (
            <span className="ex-src" style={{ aspectRatio: String(srcRatio ?? 1) }}>
              <img src={proxiedImageUrl(source, 640)} alt="" style={srcRatio ? undefined : { objectFit: "contain" }} />
            </span>
          ) : null}
          {pictures.length > 1 ? (
            <div className="ex-thumbs" role="group" aria-label={tw("smOtherPics")}>
              {pictures.map((p, i) => (
                <Link key={p.url} to={similarHref(projectId, p.url)} replace className="ex-thumb" aria-label={tw("smPicN", { n: i + 1 })} aria-current={p.url === source ? "true" : undefined}>
                  <img src={proxiedImageUrl(p.url, 160)} alt="" />
                </Link>
              ))}
            </div>
          ) : null}
          <span className="ex-aspects-lab">{tw("smAspects")}</span>
          <div className="ex-aspects" role="group" aria-label={tw("smAspects")}>
            {SIMILAR_ASPECTS.map((a) => (
              <button key={a.key} type="button" className="ex-aspect" aria-pressed={aspects.includes(a.key)} title={tw(ASPECT_WORDS[a.key][1])} onClick={() => flip(a.key)}>
                {tw(ASPECT_WORDS[a.key][0])}
              </button>
            ))}
          </div>
        </aside>

        <section aria-label={tw("smTitle")} className="pf-card ex-card">
          {q.isPending || !ratios.done ? (
            <ScLoader label={tw("smLoading")} />
          ) : strong.length || others.length ? (
            <>
              {strong.length ? (
                <section className="ex-sec">
                  <h2 className="ex-h2">{tw("smStrong")}</h2>
                  <Masonry works={strong} label={tw("smStrong")} savedIds={saves.ids} onToggleSave={toggleSave} linkState={linkState} />
                </section>
              ) : null}
              {others.length ? (
                <section className="ex-sec">
                  <h2 className="ex-h2">{tw(strong.length ? "smMaybe" : "smClose")}</h2>
                  <Masonry works={others} label={tw("smMaybe")} savedIds={saves.ids} onToggleSave={toggleSave} linkState={linkState} />
                </section>
              ) : null}
            </>
          ) : (
            <p className="mn-none">{tw("smNone")}</p>
          )}
        </section>
      </div>
      {saves.element}
    </main>
  );
}
