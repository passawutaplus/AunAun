import { useEffect, useState } from "react";

/** Set once the Future page has been opened (FuturePage.tsx): the tab bar's red dot on Future goes away. */
export const FUTURE_SEEN_KEY = "sc-future-seen";

const read = () => {
  try {
    return !!localStorage.getItem(FUTURE_SEEN_KEY);
  } catch {
    return true; // private mode: no dot
  }
};

/** Whether the Future tab still shows its "new" dot; updates when the page is opened. */
export function useFutureIsNew(): boolean {
  const [seen, setSeen] = useState(read);
  useEffect(() => {
    if (seen) return;
    const on = () => setSeen(read());
    window.addEventListener("sc-future-seen", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("sc-future-seen", on);
      window.removeEventListener("storage", on);
    };
  }, [seen]);
  return !seen;
}
