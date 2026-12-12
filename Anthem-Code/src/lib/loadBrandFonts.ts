/** Load brand fonts after first paint — avoids render-blocking CSS @import on mobile. */
// Elms Sans + IBM Plex Sans Thai are self-hosted (Latin-only / Thai-only, unicode-range, cached immutable);
// importing them here makes the faces global so Google Fonts no longer downloads a second copy of each.
import "@/redesign/styles/fonts.css";

// Legacy faces only (old pages / editor); Google serves per-script subsets, fetched only when rendered.
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600&family=IBM+Plex+Sans+Thai+Looped:wght@300;400;500;600&family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..700&family=Sarabun:wght@300;400;500;600;700&display=swap";

let started = false;

export function loadBrandFonts() {
  if (started || typeof document === "undefined") return;
  started = true;

  const inject = () => {
    if (document.querySelector(`link[data-brand-fonts]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    link.dataset.brandFonts = "1";
    document.head.appendChild(link);
  };

  const ric = window.requestIdleCallback?.bind(window);
  if (ric) {
    ric(() => inject(), { timeout: 2000 });
  } else {
    window.setTimeout(inject, 1);
  }
}
