import { Link, useLocation, useSearchParams } from "react-router-dom";
import { HTTP_ERROR_COPY, type HttpErrorKind } from "@/lib/httpErrorCopy";
import { SC_LINKS } from "../routes";
import { usePageSeo } from "../lib/usePageSeo";
import NotFound from "./NotFound";
import "../styles/not-found.css";

const ALLOWED: ReadonlyArray<HttpErrorKind> = ["400", "403", "404", "405", "500", "502", "503", "generic", "token"];

/** Heading (English) and line (Thai) of every kind; the 404 is its own page. */
const ERROR_COPY: Record<Exclude<HttpErrorKind, "404">, [string, string]> = {
  "400": ["Bad request", "อ่านลิงก์นี้ไม่ได้ ลองเช็กลิงก์อีกทีนะ"],
  "403": ["No access", "หน้านี้ไม่เปิดให้เข้านะ"],
  "405": ["Not allowed", "ทำแบบนี้กับหน้านี้ไม่ได้นะ"],
  "500": ["Something went wrong", "มีบางอย่างผิดพลาด ลองโหลดใหม่อีกทีนะ"],
  "502": ["No response", "ระบบที่หน้านี้ใช้ไม่ตอบกลับ ลองใหม่อีกครู่นะ"],
  "503": ["Back soon", "SAMECOR ปิดชั่วครู่ เดี๋ยวกลับมานะ"],
  generic: ["Couldn't load", "อาจเป็นที่เน็ต ลองโหลดใหม่อีกทีนะ"],
  token: ["Link expired", "ลิงก์หมดอายุ หรือคัดลอกมาไม่ครบ"],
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
  const [heading, line] = ERROR_COPY[kind];
  usePageSeo({ title: heading, path: pathname, noindex: true });
  return (
    <main className="sc-main nf-main">
      <div className="nf-col">
        {/* the 404's empty frame, with the error's code (none when it is not known) */}
        <div aria-hidden="true" className="nf-frame">
          {code ? <span lang="en">{code}</span> : null}
        </div>
        <div className="nf-tx">
          <h1 lang="en">{heading}</h1>
          <p>{line}</p>
          {message && message.length < 180 && !message.includes("\n") ? <p className="sc-sr">{message}</p> : null}
        </div>
        {RETRY.includes(kind) ? (
          <div className="nf-acts">
            <Link to={SC_LINKS.home} className="nf-alt">กลับหน้าแรก</Link>
            <button type="button" className="nf-home" onClick={() => window.location.reload()}>
              โหลดใหม่
            </button>
          </div>
        ) : (
          <Link to={SC_LINKS.home} className="nf-home">กลับหน้าแรก</Link>
        )}
      </div>
    </main>
  );
}
