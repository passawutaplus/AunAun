import type { ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { HelpArticle, HelpCategory } from "@/data/helpContent";
import { SC_LINKS } from "../routes";
import { articleLinks, articlePath, helpTopic, relatedArticles } from "../lib/helpGuides";
import { loginHref } from "../lib/loginHref";
import { usePageSeo } from "../lib/usePageSeo";
import { HelpBack, HelpMore } from "../text/HelpParts";
import { helpTopicTitle, tg } from "../text/pages";
import "../styles/help.css";

/** One help article, on its old URL `/help/:categoryId/:slug` (old content; not in the mock): the Help card. */
export default function HelpArticlePage() {
  const { categoryId, slug } = useParams<{ categoryId: string; slug: string }>();
  const category = helpTopic(categoryId);
  const article = category?.articles.find((a) => a.slug === slug);
  // As before: an unknown article (or one of a hidden topic) goes back to Help.
  if (!category || !article) return <Navigate to={SC_LINKS.help} replace />;
  return <Article category={category} article={article} />;
}

/** A button of the article: other sites open in a new tab; pages that need an account ask to log in first. */
function GuideLink({ to, auth, children }: { to: string; auth?: boolean; children: ReactNode }) {
  const { user } = useAuth();
  if (/^https?:\/\//.test(to)) {
    return (
      <a href={to} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return <Link to={auth && !user ? loginHref(to) : to}>{children}</Link>;
}

function Article({ category, article }: { category: HelpCategory; article: HelpArticle }) {
  const path = articlePath(category, article);
  usePageSeo({ title: `${article.title} · Help`, description: article.summary, path });
  const links = articleLinks(article);
  const related = relatedArticles(article);
  return (
    <main className="sc-main hp-main">
      <article className="hp-card">
        <div className="hp-head">
          <HelpBack to={`/help/${category.id}`} label={helpTopicTitle(category)} />
          <h1>{article.title}</h1>
          <p>{article.summary}</p>
        </div>
        <div className="hp-body">
          {article.body.map((p) => (
            <p key={p.slice(0, 48)}>{p}</p>
          ))}
          {article.steps?.length ? (
            <ol className="hp-steps">
              {article.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
        </div>
        {links.length ? (
          <div className="hp-ctas">
            {links.map((link) => (
              <GuideLink key={link.to + link.label} to={link.to} auth={link.auth}>
                {link.label}
              </GuideLink>
            ))}
          </div>
        ) : null}
        {related.length ? (
          <nav aria-label={tg("hpRelatedAria")} className="hp-guides">
            <span>{tg("hpRelated")}</span>
            <div>
              {related.map(({ category: c, article: a }) => (
                <Link key={a.slug} to={articlePath(c, a)}>
                  {a.title}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
        <HelpMore />
      </article>
    </main>
  );
}
