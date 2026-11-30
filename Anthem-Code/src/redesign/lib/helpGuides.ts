import { HELP_CATEGORIES, findHelpArticleBySlug, getHelpCategory, type HelpArticle, type HelpCategory } from "@/data/helpContent";
import { isCommercePath } from "@/lib/aplus1Launch";
import { redesignRouteFor } from "../routes";

/**
 * The old site's help guides (data/helpContent) on the new Help pages. Hiring and job topics are hidden
 * features: they are not linked, and their pages go back to Help like an unknown topic.
 */
const HIDDEN_TOPICS: ReadonlySet<string> = new Set(["opportunity", "hirers"]);

export const HELP_TOPICS: ReadonlyArray<HelpCategory> = HELP_CATEGORIES.filter((c) => !HIDDEN_TOPICS.has(c.id));

/** A topic that is shown, or undefined (unknown or hidden). */
export function helpTopic(id: string | undefined): HelpCategory | undefined {
  return id && !HIDDEN_TOPICS.has(id) ? getHelpCategory(id) : undefined;
}

/** Hub link of a topic: its own page, or the page that replaces it (`hubTo`, e.g. the legal index). */
export const topicPath = (c: HelpCategory) => c.hubTo ?? `/help/${c.id}`;
export const articlePath = (c: HelpCategory, a: HelpArticle) => `/help/${c.id}/${a.slug}`;

/** Related articles, without those of hidden topics. */
export function relatedArticles(a: HelpArticle): { category: HelpCategory; article: HelpArticle }[] {
  return (a.related ?? [])
    .map((slug) => findHelpArticleBySlug(slug))
    .filter((m): m is NonNullable<typeof m> => !!m && !HIDDEN_TOPICS.has(m.category.id));
}

/** Buttons of an article that still lead somewhere: no shop-phase pages (as before), no page the new design cut. */
export function articleLinks(a: HelpArticle): NonNullable<HelpArticle["links"]> {
  return (a.links ?? []).filter((link) => {
    if (/^https?:\/\//.test(link.to)) return true;
    const path = link.to.split(/[?#]/)[0];
    return !isCommercePath(path) && redesignRouteFor(path).kind !== "not-found";
  });
}
