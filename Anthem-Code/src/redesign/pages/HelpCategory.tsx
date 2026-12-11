import { Link, Navigate, useParams } from "react-router-dom";
import type { HelpCategory } from "@/data/helpContent";
import { SC_LINKS } from "../routes";
import { articlePath, helpTopic } from "../lib/helpGuides";
import { usePageSeo } from "../lib/usePageSeo";
import { HelpBack, RowArrow } from "../text/HelpParts";
import { helpTopicTitle, tg } from "../text/pages";
import "../styles/help.css";

/** One help topic and its articles, on its old URL `/help/:categoryId` (old content; not in the mock): the Help card. */
export default function HelpCategoryPage() {
  const { categoryId } = useParams<{ categoryId: string }>();
  const category = helpTopic(categoryId);
  // As before: an unknown (or hidden) topic goes back to Help, a topic with its page elsewhere (legal) goes there.
  if (!category) return <Navigate to={SC_LINKS.help} replace />;
  if (category.hubTo) return <Navigate to={category.hubTo} replace />;
  return <Topic category={category} />;
}

function Topic({ category }: { category: HelpCategory }) {
  usePageSeo({ title: `${category.title} · Help`, description: category.description, path: `/help/${category.id}` });
  return (
    <main className="sc-main hp-main">
      <div className="hp-card">
        <div className="hp-head">
          <HelpBack to={SC_LINKS.help} label={tg("hpTitle")} />
          <h1>{helpTopicTitle(category)}</h1>
          <p>
            {category.description} · {tg("hpArticlesN", { n: category.articles.length })}
          </p>
        </div>
        <ul className="hp-list">
          {category.articles.map((a) => (
            <li key={a.slug}>
              <Link to={articlePath(category, a)}>
                <span>
                  <span className="hp-list-t">{a.title}</span>
                  <span className="hp-list-s">{a.summary}</span>
                </span>
                <RowArrow />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
