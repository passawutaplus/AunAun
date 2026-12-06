import "../styles/crash.css";
import { tr } from "@/lib/i18n";
import { SHELL } from "../text/shell";

/**
 * Crash page on pages of the new design (components/ErrorBoundary): the look of the new 404. The app's tree is
 * gone by then, so it sits outside `.sc-app` and crash.css writes the design values out. Plain links: in-app
 * navigation would keep showing it. Kept tiny: it ships in the entry bundle.
 */
export function CrashPage({ reloading, message }: { reloading?: boolean; message?: string }) {
  return (
    <main className="sc-crash">
      {reloading ? (
        <p role="status" className="sc-crash-wait">
          {tr(SHELL.crashLoading)}
        </p>
      ) : (
        <div className="sc-crash-col">
          <div aria-hidden="true" className="sc-crash-frame">
            <span lang="en">500</span>
          </div>
          <div className="sc-crash-tx">
            <h1>{tr(SHELL.crashTitle)}</h1>
            <p>{tr(SHELL.crashMsg)}</p>
            {message && message.length < 180 && !message.includes("\n") ? <p className="sc-crash-sr">{message}</p> : null}
          </div>
          <div className="sc-crash-acts">
            <a href="/" className="sc-crash-alt">
              {tr(SHELL.toHome)}
            </a>
            <button type="button" className="sc-crash-main" onClick={() => window.location.reload()}>
              {tr(SHELL.reload)}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
