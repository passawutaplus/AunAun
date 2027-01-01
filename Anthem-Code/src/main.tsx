import "./lib/runtimePolyfills"; // first: randomUUID / storage gaps on old phones and in-app browsers
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { installCspReporter } from "./lib/cspReporter";
import { initErrorMonitoring } from "./lib/errorMonitoring";
import { installFeedbackDiagnostics } from "./lib/feedbackDiagnostics";
import { installReportableErrorToasts } from "./lib/reportableToasts";
import { loadBrandFonts } from "./lib/loadBrandFonts";
import { registerPwa } from "./lib/pwa";
import { installAppShell } from "./lib/appShell";
import { installBootGate } from "./lib/bootGate";
import { installChunkReload } from "./lib/lazyWithRetry";
import { installNativePush } from "./lib/nativePush";
import { installSocialAvatarImport } from "./lib/socialAvatar";
import { installSignupSource } from "./lib/signupSource";
import { installImageProxyFallback } from "./lib/imageProxy";
import { installImageGuard } from "./lib/imageGuard";
import { keepPass, MARKET_ON } from "./market/flag";

if (MARKET_ON) keepPass(); // first: the pass leaves the address before anything records it
installChunkReload();
installImageProxyFallback();
installImageGuard();
installCspReporter();
installFeedbackDiagnostics();
installReportableErrorToasts();
void initErrorMonitoring();
loadBrandFonts();
registerPwa();
installAppShell();
// Never let a native-bridge surprise stop the app from rendering (a throw here meant a blank screen).
try {
  installNativePush();
} catch (err) {
  console.error("installNativePush failed", err);
}
try {
  installSocialAvatarImport();
} catch (err) {
  console.error("installSocialAvatarImport failed", err);
}
try {
  installSignupSource();
} catch (err) {
  console.error("installSignupSource failed", err);
}
installBootGate();

const initialUrl = `${window.location.origin}${window.location.pathname}`;
document.head
  .querySelectorAll<HTMLMetaElement>('meta[property="og:url"]')
  .forEach((meta) => meta.setAttribute("content", initialUrl));
document.head
  .querySelectorAll<HTMLLinkElement>('link[rel="canonical"]')
  .forEach((link) => {
    link.href = initialUrl;
  });

// Opening the site clears the number on the installed app's icon (pushes set it again).
const clearIconBadge = () => {
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  if (document.visibilityState === "visible") void nav.clearAppBadge?.().catch(() => undefined);
};
clearIconBadge();
document.addEventListener("visibilitychange", clearIconBadge);

createRoot(document.getElementById("root")!).render(<App />);
