/*
 * Runs before first paint (sync <script> in <head>; external because the CSP forbids inline scripts).
 * Applies the saved theme so the boot screen and the app never flash the wrong background.
 * Keep the storage key in step with src/lib/brandConfig.ts.
 * New design builds mark <html data-theme-lock="light"> (vite.config.ts): always light there.
 */
(function () {
  try {
    var root = document.documentElement;
    if (root.getAttribute("data-theme-lock") === "light") {
      root.classList.remove("dark");
      // The new design's own switch (src/redesign/lib/scTheme.ts): light unless dark (or System on a dark device) was picked.
      var sc = localStorage.getItem("samecor-theme");
      if (sc === "dark" || (sc === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
        root.setAttribute("data-sc-theme", "dark");
      }
      return;
    }
    var stored = localStorage.getItem("an1hem-theme");
    var theme = stored || "system";
    var dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (dark) root.classList.add("dark");
    else root.classList.remove("dark");
  } catch (_) {}
})();
