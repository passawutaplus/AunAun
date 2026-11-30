import "../styles/crash.css";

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
          กำลังโหลดเวอร์ชันใหม่…
        </p>
      ) : (
        <div className="sc-crash-col">
          <div aria-hidden="true" className="sc-crash-frame">
            <span lang="en">500</span>
          </div>
          <div className="sc-crash-tx">
            <h1 lang="en">Something went wrong</h1>
            <p>มีบางอย่างผิดพลาด ลองโหลดใหม่อีกทีนะ</p>
            {message && message.length < 180 && !message.includes("\n") ? <p className="sc-crash-sr">{message}</p> : null}
          </div>
          <div className="sc-crash-acts">
            <a href="/" className="sc-crash-alt">
              กลับหน้าแรก
            </a>
            <button type="button" className="sc-crash-main" onClick={() => window.location.reload()}>
              โหลดใหม่
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
