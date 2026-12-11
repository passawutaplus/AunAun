import { Link, useLocation, useSearchParams } from "react-router-dom";
import { HTTP_ERROR_COPY, type HttpErrorKind } from "@/lib/httpErrorCopy";
import { tr } from "@/lib/i18n";
import { SC_LINKS } from "../routes";
import { usePageSeo } from "../lib/usePageSeo";
import { SHELL } from "../text/shell";
import { PAGES, tg, type PagesKey } from "../text/pages";
import NotFound from "./NotFound";
import "../styles/not-found.css";

const ALLOWED: ReadonlyArray<HttpErrorKind> = ["400", "403", "404", "405", "500", "502", "503", "generic", "token"];

/** Heading and line of every kind (text/pages keys); the 404 is its own page. */
const ERROR_COPY: Record<Exclude<HttpErrorKind, "404">, [PagesKey, PagesKey]> = {
  "400": ["he400H", "he400"],
  "403": ["he403H", "he403"],
  "405": ["he405H", "he405"],
  "500": ["he500H", "he500"],
  "502": ["he502H", "he502"],
  "503": ["he503H", "he503"],
  generic: ["heGenericH", "heGeneric"],
  token: ["heTokenH", "heToken"],
};

/** Kinds that can pass on a second try get "โหลดใหม่" (as on the old page). */
const RETRY: ReadonlyArray<HttpErrorKind> = ["500", "502", "503", "generic"];

/**
 * Error pages other than 404 (`/error`, `/error/400|403|405|500|502|503`, also `?kind=…&code=…&msg=…` like the
 * old pages/ErrorPage), in the frame and look of the new 404 (the mock has a 404 only). Kept off search.
 */
export default function HttpError({ defaultKind = "generic" }: { defaultKind?: HttpErrorKind }) {
  const [params] = useSearchParams();
  const raw = params.get("kind") as HttpErrorKind | null;
  const kind = raw && ALLOWED.includes(raw) ? raw : defaultKind;
  if (kind === "404") return <NotFound />;
  return <ErrorView kind={kind} code={Number(params.get("code")) || HTTP_ERROR_COPY[kind].code} message={params.get("msg") ?? ""} />;
}

function ErrorView({ kind, code, message }: { kind: Exclude<HttpErrorKind, "404">; code: number; message: string }) {
  const { pathname } = useLocation();
  const [headingKey, lineKey] = ERROR_COPY[kind];
  // The tab title stays the English heading, like the other pages' SEO titles.
  usePageSeo({ title: PAGES[headingKey].th, path: pathname, noindex: true });
  return (
    <main className="sc-main nf-main">
      <div className="nf-col">
        {/* the 404's empty frame, with the error's code (none when it is not known) */}
        <div aria-hidden="true" className="nf-frame">
          {code ? <span lang="en">{code}</span> : null}
        </div>
        <div className="nf-tx">
          <h1>{tg(headingKey)}</h1>
          <p>{tg(lineKey)}</p>
          {message && message.length < 180 && !message.includes("\n") ? <p className="sc-sr">{message}</p> : null}
        </div>
        {RETRY.includes(kind) ? (
          <div className="nf-acts">
            <Link to={SC_LINKS.home} className="nf-alt">{tr(SHELL.toHome)}</Link>
            <button type="button" className="nf-home" onClick={() => window.location.reload()}>
              {tr(SHELL.reload)}
            </button>
          </div>
        ) : (
          <Link to={SC_LINKS.home} className="nf-home">{tr(SHELL.toHome)}</Link>
        )}
      </div>
    </main>
  );
}
