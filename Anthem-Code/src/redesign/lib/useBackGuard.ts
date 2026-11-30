import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType, type Location } from "react-router-dom";

const TRAP = "scBackTrap";

/** Key of the history entry under the trap, or null when this entry is not a trap. */
const underOf = (state: unknown): string | null => {
  const v = state && typeof state === "object" ? (state as Record<string, unknown>)[TRAP] : undefined;
  return typeof v === "string" ? v : null;
};
const urlOf = (l: Location) => l.pathname + l.search + l.hash;

type Go = { to?: string; replace?: boolean };

/**
 * "Leave without saving?" for Back on phones and in the app: Android back, the iOS edge swipe and the browser's
 * Back are history steps a page cannot stop. While `active`, the page stands on an extra entry of itself (the
 * trap); Back takes the trap off, `onBack` runs (the page opens its leave dialog) and the trap goes back on.
 * When not active, Back goes on as usual.
 * The page leaves with `leave(to?)` (a path, or none for back where it came from) and changes its own URL with
 * `replace(to)`, so the trap never stays behind in the history.
 */
export function useBackGuard(active: boolean, onBack: () => void, home = "/") {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const prev = useRef(location);
  const armedFor = useRef<string | null>(null);
  const going = useRef<Go | null>(null);
  const live = useRef({ active, onBack, location });
  useLayoutEffect(() => {
    live.current = { active, onBack, location };
  });

  /** From the page's own (real) entry: what leaving does without a trap. */
  const goFrom = useCallback(
    (key: string, g: Go) => {
      if (g.to) navigate(g.to, { replace: g.replace });
      else if (key !== "default") navigate(-1);
      else navigate(home, { replace: g.replace });
    },
    [navigate, home],
  );

  useEffect(() => {
    const p = prev.current;
    prev.current = location;
    if (underOf(location.state) !== null) return;
    const pUnder = p.key !== location.key ? underOf(p.state) : null;
    if (navType === "POP" && pUnder !== null && location.key === pUnder) {
      // The trap came off: the page asked to leave, or Back was pressed.
      const g = going.current;
      going.current = null;
      if (g) goFrom(location.key, g);
      else if (live.current.active) {
        armedFor.current = location.key;
        navigate(urlOf(p), { state: p.state });
        live.current.onBack();
      } else goFrom(location.key, { replace: true });
      return;
    }
    if (active && armedFor.current !== location.key) {
      armedFor.current = location.key;
      const base = location.state && typeof location.state === "object" ? location.state : {};
      navigate(urlOf(location), { state: { ...base, [TRAP]: location.key } });
    }
  }, [location, navType, active, navigate, goFrom]);

  const leave = useCallback(
    (to?: string, opts?: { replace?: boolean }) => {
      const l = live.current.location;
      const g: Go = { to, replace: opts?.replace };
      if (underOf(l.state) === null) {
        goFrom(l.key, g);
        return;
      }
      going.current = g;
      navigate(-1);
    },
    [navigate, goFrom],
  );

  /** The page's own URL changes (a new work got its id): the trap, if any, stays on. */
  const replace = useCallback((to: string) => navigate(to, { replace: true, state: live.current.location.state }), [navigate]);

  return { leave, replace };
}
