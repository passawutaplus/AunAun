import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { MARKET_LINKS, MARKET_ON } from "@/market/flag";
import { useNotifications } from "@/core/notifications";
import { hasCompletedProfileOnboarding } from "@/hooks/useFeedInterests";
import { getMyOnboarding } from "@/server/queries/account";
import { isAppLook } from "@/lib/appShell";
import { proxiedImageUrl } from "@/lib/imageProxy";
import { signOutApp } from "@/lib/signOutApp";
import { loginHref } from "../lib/loginHref";
import { usePresence } from "../lib/usePresence";
import { SHOWN_KINDS, isShownNotification, type NotificationRow } from "../lib/notificationRows";
import { useNotificationRows } from "../lib/useNotificationRows";
import { useOpenChatWith, useUnreadRooms } from "../chat/chatShell";
import { SC_LINKS, shellPageFor, type ShellPage } from "../routes";
import type { ChatDockHandle } from "./ChatDock";
import CookieBanner from "./CookieBanner";
import { shouldShowAppIntro } from "./appIntroGate";
import TabBarGlass from "./TabBarGlass";
import SearchPanel from "./SearchPanel";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { usePeek } from "../main/peekStore";
import { AppBellContext, openHomeSearch, setChatHost, ShellPanelsContext, type ShellPanels } from "./panels";
import logoUrl from "../assets/logo.svg";
import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/reset.css";
import "../styles/shell.css";
import "../styles/panels.css";
import "../styles/calendar.css";
import "../styles/app-shell.css";
import "../styles/fold-screens.css";
import "../styles/tab-bar-look.css";
import "../styles/app-wide.css";
import "../styles/app-rail.css";
import "../styles/chat-dock.css"; // also the "ทักทาย" pill and note on other pages, where touch screens load no ChatDock
import "../styles/tablet.css";
import { useWarmWorkOnPress } from "../lib/warmWork";
import { APP_HEADER_SLOT_ID, useAppHeaderChrome } from "./appHeaderSlot";
import { useLang, useT } from "@/lib/i18n";
import { useFirstWorkStart } from "../firstwork/firstWork";
import { useCalm, useCookiePending } from "../firstwork/useCalm";
import { useFirstWorkAsk } from "../firstwork/useFirstWorkAsk";
import { SHELL } from "../text/shell";
import LangSwitch from "./LangSwitch";
import ThemeSwitch from "./ThemeSwitch";
import { isTouchFirst } from "../chat/useLongPress";
import { installRotateMotion } from "../lib/rotateMotion";

const FALLBACK: ShellPage = { page: "", tabbar: false, tab: "", footer: true };

/*
 * Parts of the frame that only show after a tap, for signed-in members or once a work is held: loaded when first
 * shown, so a guest's first page does not download the chat store, the account menu, the calendar … The small
 * tap-opened panels are fetched in the background once the page is idle, so they open at once.
 * (SearchPanel stays in the frame: it focuses its field on open, and a phone shows the keyboard only when that
 * happens inside the tap.)
 */
const loadAccountMenu = () => import("./AccountMenu");
const loadNewChooser = () => import("./NewChooser");
const loadCalendarPanel = () => import("./CalendarPanel");
const loadNotificationPanel = () => import("./NotificationPanel");
const AccountMenu = lazy(loadAccountMenu);
const NewChooser = lazy(loadNewChooser);
const CalendarPanel = lazy(loadCalendarPanel);
const NotificationPanel = lazy(loadNotificationPanel);
const ChatDock = lazy(() => import("./ChatDock"));
const WelcomePanel = lazy(() => import("./WelcomePanel"));
const FirstWorkPanel = lazy(() => import("../firstwork/FirstWorkPanel"));
const AppIntro = lazy(() => import("./AppIntro"));
const WorkPeek = lazy(() => import("../main/WorkPeek"));

const prefetched = new Set<() => Promise<unknown>>();
/** Fetch the tap-opened panels after the page has loaded and the main thread is idle (no effect on first paint). */
function prefetchPanels(signedIn: boolean) {
  const loads = (signedIn ? [loadCalendarPanel, loadAccountMenu, loadNewChooser, loadNotificationPanel] : [loadCalendarPanel])
    .filter((load) => !prefetched.has(load));
  if (!loads.length) return;
  loads.forEach((load) => prefetched.add(load));
  const run = () => {
    for (const load of loads) void load().catch(() => undefined);
  };
  const idle = () => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
    else window.setTimeout(run, 1500);
  };
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

/** Quick view of a held work: its code loads the first time a work is held, then stays mounted. */
function WorkPeekHost() {
  const open = usePeek((s) => s.index !== null);
  const [on, setOn] = useState(false);
  if (open && !on) setOn(true);
  return on ? (
    <Suspense fallback={null}>
      <WorkPeek />
    </Suspense>
  ) : null;
}

const bg = (url: string) => (url ? { backgroundImage: `url(${JSON.stringify(url)})` } : undefined);

/**
 * Pages with ChatDock (the mock pages that dc-import name="ChatDock": Main + the work over it, Work on its own,
 * Profile, MyProfile, MyStudio, Settings, Upload, Event, Locations, GetInTouch, Help, Terms, Privacy, NotFound),
 * plus the home's tag / similar-picture pages. Not on Chat, Feedback, Login, EventPost (none of them has it).
 */
const DOCK_PAGES = new Set([
  "main", "work", "profile", "my-profile", "my-studio", "studio-people", "account-settings", "upload", "event", "locations",
  "get-in-touch", "help", "terms", "privacy", "not-found", "explore", "similar",
]);

/** Phones (≤600px) have no floating chat (design rule B2): chat opens on the chat page. */
/** The store app behaves as a phone at every width (owner 2026-12-13: app look on unfolded foldables / iPad),
    and so do tablets in a browser (owner 2026-12-23: no mini chat on iPad / tablets). */
const isPhone = () => isTouchFirst() || !!window.matchMedia?.("(max-width: 600px)").matches;
const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * Frame of the new design: header, footer, floating tab bar on phones, account menu.
 * Pages render their own <main class="sc-main"> through the outlet. None of the old site chrome
 * mounts on these routes (see LegacyChrome in App.tsx). Data comes from the existing hooks only.
 */
export default function RedesignShell({ children }: { children?: ReactNode }) {
  const t = useT(SHELL);
  const lang = useLang();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useWarmWorkOnPress(queryClient);
  const cfg = shellPageFor(pathname) ?? FALLBACK;
  // On the home page the Event tab of the page is the Event button of the tab bar.
  const tab = cfg.page === "main" && new URLSearchParams(search).get("tab") === "event" ? "event" : cfg.tab;
  // Store apps: logo mark only; the top-level pages' header hides while scrolling down (appHeaderSlot.ts).
  useAppHeaderChrome(!!cfg.tab && !cfg.back && cfg.header !== "none", pathname);

  const { user, loading } = useAuth();
  const { data: profile } = useProfile(user?.id);
  // New account: sign-up step 2 ("Nice to meet you", name + CATEGORY) over the page until it is done.
  const { data: onboarding } = useQuery({
    queryKey: ["sc-onboarding", user?.id],
    queryFn: () => getMyOnboarding(user!.id),
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
  const [welcomeHidden, setWelcomeHidden] = useState(false);
  const [introOn, setIntroOn] = useState(shouldShowAppIntro);
  // Phones and tablets: turning the screen moves the cards to their new place (owner 2026-12-23).
  useEffect(() => (isTouchFirst() ? installRotateMotion() : undefined), []);
  const needsWelcome = !!user && !!onboarding && !hasCompletedProfileOnboarding(onboarding) && !welcomeHidden && cfg.page !== "login";
  // Nothing posted yet: "got a work to show?" after sign-up and on each opening (owner 2026-12-22).
  // Always over the home page (owner 2026-12-22): its feed shows, blurred, behind the box.
  const onHome = cfg.page === "main" && !new URLSearchParams(search).get("tab");
  // One at a time (owner 2026-12-22): intro, then cookies, then sign-up, a moment with the home page, then this.
  const cookiePending = useCookiePending();
  const calm = useCalm(!!user && onHome && !introOn && !cookiePending && !needsWelcome);
  const firstWorkReady = !!onboarding && hasCompletedProfileOnboarding(onboarding) && calm;
  const firstWork = useFirstWorkAsk(user?.id, firstWorkReady, onboarding?.sc_categories?.[0] ?? null);
  // Straight to posting (the card in My Studio): the same popup over that page.
  const firstWorkStart = useFirstWorkStart((st) => st.start);
  const closeFirstWork = () => {
    firstWork.close();
    useFirstWorkStart.getState().close();
  };
  // Unread rooms that are not muted (mock: the red number of the tab bar's chat button).
  const chatUnread = useUnreadRooms();
  const openChatWith = useOpenChatWith();
  const dockRef = useRef<ChatDockHandle>(null);
  const [touch] = useState(isTouchFirst);
  const dockOn = !!user && !touch && DOCK_PAGES.has(cfg.page);
  const { items: inbox, loading: inboxLoading, markRead, markAllRead, dismiss, dismissAll } = useNotifications(user?.id);
  // Only the kinds the new design has (no hiring, collab, KYC …); the bell counts the same rows the panel shows.
  const shownInbox = useMemo(() => inbox.filter(isShownNotification), [inbox]);
  const unreadCount = shownInbox.filter((n) => !n.is_read).length;

  // Phone back arrow: one step back inside the site, or the home page when the page was opened directly.
  const goBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) {
      e.preventDefault();
      navigate(-1);
    }
  };

  const menu = usePresence(180);
  const closeMenu = menu.close;
  const acctRef = useRef<HTMLButtonElement>(null);
  // Store app (owner 2026-11-29): the tab bar's "ฉัน" opens this menu above the tab bar instead of going to My Profile.
  const meTabRef = useRef<HTMLAnchorElement>(null);

  const [menuFromTab, setMenuFromTab] = useState(false);

  // Search capsule and the "+" chooser: centre popups over a blurred veil, opened from the header or a page.
  const spotlight = usePresence(220);
  const chooser = usePresence(220);
  const { open: openSearch, close: closeSearch } = spotlight;
  const { open: openChooser, close: closeChooser } = chooser;
  const calendar = usePresence(220);
  const { open: openCal, close: closeCal } = calendar;
  const opener = useRef<HTMLElement | null>(null);
  const [spot, setSpot] = useState({ top: "38%", centred: true });

  // Notifications: a small panel under the bell.
  const noti = usePresence(180);
  const { open: openNoti, close: closeNoti } = noti;
  const [notiAt, setNotiAt] = useState({ top: 80, right: 24 });
  const notiRows = useNotificationRows(shownInbox, noti.mounted);

  const closePanel = useCallback(
    (restoreFocus = true) => {
      closeSearch();
      closeChooser();
      closeNoti();
      closeCal();
      if (restoreFocus) opener.current?.focus();
    },
    [closeSearch, closeChooser, closeNoti, closeCal],
  );

  const toggleNoti = (el: HTMLElement) => {
    if (noti.isOpen) {
      closePanel();
      return;
    }
    opener.current = el;
    const r = el.getBoundingClientRect();
    setNotiAt({ top: Math.round(r.bottom + 8), right: Math.max(16, Math.round(window.innerWidth - r.right - 8)) });
    dockRef.current?.closeList();
    closeMenu();
    closeSearch();
    closeChooser();
    openNoti();
  };

  const openNotiRow = (row: NotificationRow, e: MouseEvent<HTMLAnchorElement>) => {
    if (row.unread) void markRead(row.id).catch(() => undefined);
    closePanel(false);
    // A chat row opens its room in ChatDock (mock: the small chat window), on pages and screens that have it.
    const room = /^\/chat\/([^/?#]+)/.exec(row.href)?.[1];
    if (room && dockRef.current && !isPhone()) {
      e.preventDefault();
      void panels.openChat({ roomId: room }).catch(() => navigate(row.href));
    }
  };

  const panels = useMemo<ShellPanels>(
    () => ({
      openSearch: (el, from) => {
        opener.current = el;
        const vh = window.innerHeight;
        const r = el?.getBoundingClientRect();
        const y = r ? (r.top + r.bottom) / 2 : 0;
        // Mock: on a very tall screen the capsule sits near its button; otherwise 18vh (home) or centred at 38% (header).
        const top =
          from === "main"
            ? vh > 1200 && y ? `${y + 60}px` : "18vh"
            : vh > 1200 && y ? `${Math.max(200, y + 160)}px` : "38%";
        setSpot({ top, centred: from === "header" });
        dockRef.current?.closeList();
        closeMenu();
        closeChooser();
        closeNoti();
        openSearch();
      },
      openNew: (el) => {
        opener.current = el;
        dockRef.current?.closeList();
        closeMenu();
        closeSearch();
        closeNoti();
        openChooser();
      },
      openCalendar: (el) => {
        opener.current = el;
        dockRef.current?.closeList();
        closeMenu();
        closeSearch();
        closeChooser();
        closeNoti();
        openCal();
      },
      // "ทักทาย" / chat icon: the room (existing or new) in the small window, or the big popup; phones → /chat/<room>.
      openChat: async (opts, el) => {
        if (!user) {
          navigate(loginHref());
          return;
        }
        const roomId = opts.roomId ?? (opts.otherId ? await openChatWith(opts.otherId) : null);
        const dock = dockRef.current;
        if (!dock || isPhone()) {
          navigate(roomId ? `${SC_LINKS.chat}/${roomId}` : SC_LINKS.chat);
          return;
        }
        closeMenu();
        closeSearch();
        closeChooser();
        closeNoti();
        closeCal();
        if (opts.big || !roomId) dock.openBig(roomId, el ?? null);
        else dock.openRoom(roomId, opts.work ?? null, el ?? null);
      },
    }),
    [closeMenu, closeChooser, closeSearch, closeNoti, closeCal, openSearch, openChooser, openCal, user, navigate, openChatWith],
  );

  // Store app header (owner 2026-11-28): the bell sits right after the home search button (AppHomeBar), with the
  // same count and panel; signed out it leads to log in. The header's own bell hides there (app-shell.css).
  const bellIcon = (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33" strokeLinejoin="round">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </svg>
  );
  const appBell = user ? (
    <button
      type="button"
      aria-label={unreadCount ? t("notificationsN", { n: unreadCount }) : t("notifications")}
      aria-haspopup="dialog"
      aria-expanded={noti.isOpen}
      className="sc-ib ap-bell"
      onClick={(e) => toggleNoti(e.currentTarget)}
    >
      {bellIcon}
      {unreadCount ? <span aria-hidden="true" className="sc-hd-bd">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
    </button>
  ) : loading ? null : (
    <Link to={loginHref()} aria-label={t("notificationsLogin")} className="sc-ib ap-bell">
      {bellIcon}
    </Link>
  );

  // A work open over the page renders outside this tree (App.tsx BackgroundAwareRoutes): it reaches openChat here.
  useEffect(() => {
    setChatHost(panels.openChat);
    return () => setChatHost(null);
  }, [panels.openChat]);

  useEffect(() => {
    if (!loading) prefetchPanels(!!user);
  }, [loading, user]);

  // Page background outside .sc-app (overscroll, short pages), while the new frame is on screen.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sc-root");
    return () => root.classList.remove("sc-root");
  }, []);

  useEffect(() => {
    closeMenu();
    closeSearch();
    closeChooser();
    closeNoti();
    closeCal();
  }, [pathname, closeMenu, closeSearch, closeChooser, closeNoti, closeCal]);

  const name = profile?.display_name?.trim() || profile?.username || "";
  const handle = profile?.username || null;
  const avatar = proxiedImageUrl(profile?.avatar_url, 128);
  const current = pathname.startsWith(SC_LINKS.myProfile)
    ? "profile"
    : pathname.startsWith(SC_LINKS.myStudio)
      ? "studio"
      : pathname.startsWith(SC_LINKS.future)
        ? "future"
        : pathname.startsWith(SC_LINKS.settings)
          ? "settings"
          : "";

  const logOut = async () => {
    closeMenu();
    await signOutApp(queryClient);
    navigate(SC_LINKS.login);
  };

  // Log In from here comes back to this page (Login reads ?redirect=).
  const loginTo = (path?: string) => loginHref(path ?? `${pathname}${search}`);

  const closeMenuToButton = () => {
    closeMenu();
    (menuFromTab ? meTabRef.current : acctRef.current)?.focus();
  };

  return (
    <div className="sc-app" data-page={cfg.page || undefined} data-tab={cfg.tabbar ? "on" : "off"} data-header={cfg.header}>
      {cfg.header === "none" ? null : (
        <header className="sc-hd">
          <div className="sc-hd-in">
            {cfg.back ? (
              <Link to={SC_LINKS.home} aria-label={t("back")} className="sc-hd-back" onClick={goBack}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
              </Link>
            ) : null}
            <Link to={SC_LINKS.home} aria-label={t("homeLink")} className="sc-hd-logo">
              <img src={logoUrl} alt="samecor." />
            </Link>
            <nav aria-label={t("accountNav")} className="sc-hd-nav">
              {MARKET_ON ? <Link to={MARKET_LINKS.shop} className="sc-hd-text">Shop</Link> : null}
              <Link to={SC_LINKS.contact} className="sc-hd-text">{t("getInTouch")}</Link>
              {/* Home page: on larger screens the search button sits in the page (Main); on phones it is here and
                  opens the store app's full-screen search with the colour search inside (owner 2026-12-11). */}
              <button
                type="button"
                aria-label={t("search")}
                title={t("search")}
                aria-haspopup="dialog"
                className={cfg.header === "main" ? "sc-ib sc-hd-home-search" : "sc-ib"}
                onClick={(e) => {
                  const el = e.currentTarget;
                  if (cfg.header === "main" && isPhone() && openHomeSearch(el)) return;
                  panels.openSearch(el, "header");
                }}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33" strokeLinecap="round">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4 4" />
                </svg>
              </button>
              <Link to={SC_LINKS.feedback} aria-label={t("sendFeedback")} className="sc-ib sc-hd-fb">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M8.5 14a4 4 0 0 0 7 0" />
                  <path d="M9.5 9.5h.01M14.5 9.5h.01" strokeWidth="2" />
                </svg>
                <span className="sc-lb" aria-hidden="true">{t("feedback")}</span>
              </Link>
              {user ? (
                <>
                  {/* Larger screens: the big chat popup (mock open-signal); the link stays for new tabs and pages without ChatDock. */}
                  <Link
                    to={SC_LINKS.chat}
                    aria-label={chatUnread ? t("chatNew", { n: chatUnread }) : t("chatLabel")}
                    aria-current={cfg.page === "chat" ? "page" : undefined}
                    aria-haspopup={dockOn ? "dialog" : undefined}
                    className="sc-ib sc-hd-chat"
                    onClick={(e) => {
                      if (!dockOn || !plainClick(e) || isPhone()) return;
                      e.preventDefault();
                      panels.openChat({ big: true }, e.currentTarget).catch(() => undefined);
                    }}
                  >
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33" strokeLinejoin="round">
                      <path d="M12 3.5a8.5 8.5 0 0 1 0 17c-1.5 0-2.9-.4-4.1-1L3.5 20.5l1.1-4.2A8.5 8.5 0 0 1 12 3.5z" />
                    </svg>
                    {/* Same count as the tab bar and ChatDock: unread rooms that are not muted. */}
                    {chatUnread ? <span aria-hidden="true" className="sc-hd-bd" data-k="chat">{chatUnread > 99 ? "99+" : chatUnread}</span> : null}
                  </Link>
                  <button
                    type="button"
                    aria-label={unreadCount ? t("notificationsN", { n: unreadCount }) : t("notifications")}
                    aria-haspopup="dialog"
                    aria-expanded={noti.isOpen}
                    className="sc-ib sc-hd-bell"
                    onClick={(e) => toggleNoti(e.currentTarget)}
                  >
                    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#282929" strokeWidth="1.33" strokeLinejoin="round">
                      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
                      <path d="M10 20.5a2 2 0 0 0 4 0" />
                    </svg>
                    {unreadCount ? <span aria-hidden="true" className="sc-hd-bd">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
                  </button>
                  <button
                    ref={acctRef}
                    type="button"
                    className="sc-hd-acct"
                    aria-label={t("myAccountMenu")}
                    aria-haspopup="menu"
                    aria-expanded={menu.isOpen}
                    onClick={() => {
                      if (menu.isOpen) {
                        closeMenu();
                        return;
                      }
                      setMenuFromTab(false);
                      menu.open();
                    }}
                  >
                    <span aria-hidden="true" className="sc-av" style={bg(avatar)} />
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#666666" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9.5l6 6 6-6" />
                    </svg>
                  </button>
                </>
              ) : loading ? null : (
                // The mock has no signed-out header yet (question for Beam): plain text link in the existing style.
                <Link to={loginTo()} className="sc-hd-text sc-hd-login">{t("logIn")}</Link>
              )}
            </nav>
            {/* Store app home: Main puts its search and mode switch here (appHeaderSlot.ts). */}
            <div id={APP_HEADER_SLOT_ID} className="sc-hd-slot" />
          </div>
        </header>
      )}

      {/* Target of the skip link (components/a11y/SkipLink, "#main-content"): the page's <main> follows. */}
      <span id="main-content" tabIndex={-1} className="sc-sr" />
      <ShellPanelsContext.Provider value={panels}>
        <AppBellContext.Provider value={appBell}>
          {/* A new language remounts the page, so every text of it is read again in that language. */}
          <Suspense key={lang} fallback={<div className="sc-main-wait" />}>
            {children ?? <Outlet />}
          </Suspense>
        </AppBellContext.Provider>
      </ShellPanelsContext.Provider>

      {cfg.footer && !isAppLook() ? (
        <footer className="sc-ft">
          <div className="sc-ft-in">
            <div>
              <p>
                <Link to={SC_LINKS.home} className="sc-ft-plain">www.samecor.com</Link>
                {" · "}
                <a href="mailto:info@samecor.com" className="sc-ft-plain">info@samecor.com</a>
              </p>
            </div>
            {/* "Samecor Pro" is left out while the Pro page is hidden (owner decision 8). */}
            <nav aria-label={t("footerNav")} className="sc-ft-nav">
              <Link to={SC_LINKS.getInTouch}>{t("about")}</Link>
              <Link to={SC_LINKS.help}>{t("help")}</Link>
              <Link to={SC_LINKS.terms}>{t("terms")}</Link>
              <Link to={SC_LINKS.privacy}>{t("privacy")}</Link>
            </nav>
          </div>
          <div className="sc-ft-lang ls-pair">
            <LangSwitch />
            <ThemeSwitch />
          </div>
        </footer>
      ) : null}

      {/* Phones (owner 2026-11-28): a pill of tabs — the current one shows its name — and "+" alone at the right.
          The names stay as aria-labels; the visible names are decoration. */}
      {/* owner 2026-12-05: the old app's look in light glass — pill and "+" as one glass shape (TabBarGlass, tab-bar-look.css) */}
      <nav className="sc-tb" data-look="light" aria-label={t("mainMenu")}>
        <TabBarGlass />
        <div className="sc-tb-pill">
          <Link to={SC_LINKS.home} data-k="home" aria-label={t("tabHome")} aria-current={tab === "home" ? "page" : undefined}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="1.4" strokeLinejoin="round">
              <path d="M4 10.5L12 4l8 6.5V20h-5.5v-5h-5v5H4z" />
            </svg>
            <span className="sc-tb-lb" aria-hidden="true">{t("tabHomeLb")}</span>
          </Link>
          <Link to={SC_LINKS.events} data-k="event" aria-label={t("tabEvent")} aria-current={tab === "event" ? "page" : undefined}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
              <path d="M3.5 10h17M8 3v4M16 3v4" />
            </svg>
            <span className="sc-tb-lb" aria-hidden="true">{t("tabEvent")}</span>
          </Link>
          {/* owner 2026-12-30: the marketplace, right after Event. It has its own bar, so this tab is never the current one. */}
          {MARKET_ON ? (
            <Link to={MARKET_LINKS.shop} data-k="market" aria-label="Marketplace">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 8.5h14l1 12H4zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />
              </svg>
            </Link>
          ) : null}
          <Link
            to={user ? SC_LINKS.chat : loginTo(SC_LINKS.chat)}
            data-k="chat"
            aria-label={chatUnread ? t("chatNew", { n: chatUnread }) : t("chatLabel")}
            aria-current={tab === "chat" ? "page" : undefined}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" strokeWidth="1.4" strokeLinejoin="round">
              <path d="M12 3.5a8.5 8.5 0 0 1 0 17c-1.5 0-2.9-.4-4.1-1L3.5 20.5l1.1-4.2A8.5 8.5 0 0 1 12 3.5z" />
            </svg>
            <span className="sc-tb-lb" aria-hidden="true">{t("tabChat")}</span>
            {chatUnread ? <span className="sc-tb-bd" aria-hidden="true">{chatUnread}</span> : null}
          </Link>
          <Link
            ref={meTabRef}
            to={user ? SC_LINKS.myProfile : loginTo(SC_LINKS.myProfile)}
            data-k="me"
            aria-label={t("tabMe")}
            aria-current={tab === "me" ? "page" : undefined}
            aria-haspopup={user && isAppLook() ? "menu" : undefined}
            onClick={(e) => {
              if (!user || !isAppLook() || !plainClick(e)) return;
              e.preventDefault();
              if (menu.isOpen) {
                closeMenu();
                return;
              }
              setMenuFromTab(true);
              menu.open();
            }}
          >
            {avatar ? (
              <span className="sc-tb-av" aria-hidden="true" style={bg(avatar)} />
            ) : (
              // No photo (or signed out): a person in a circle instead of a grey dot (owner 2026-11-28).
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9.5" />
                <circle cx="12" cy="10" r="3.2" />
                <path d="M6 18.6c1.3-2.3 3.4-3.6 6-3.6s4.7 1.3 6 3.6" />
              </svg>
            )}
            <span className="sc-tb-lb" aria-hidden="true">{t("tabMeLb")}</span>
          </Link>
        </div>
        {/* "+" opens the New chooser (Showcase / Event) like the home "+" (owner 2026-11-28: members can post events now). */}
        <Link
          to={user ? SC_LINKS.upload : loginTo(SC_LINKS.upload)}
          data-k="add"
          aria-label={t("tabPost")}
          aria-haspopup={user ? "dialog" : undefined}
          onClick={(e) => {
            if (!user) return;
            e.preventDefault();
            panels.openNew(e.currentTarget);
          }}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
      </nav>

      {user && menu.mounted ? (
        <Suspense fallback={null}>
        <AccountMenu
          name={name}
          handle={handle}
          avatarUrl={avatar}
          current={current}
          leaving={menu.leaving}
          onClose={closeMenuToButton}
          onLogOut={() => void logOut()}
          fromTab={menuFromTab}
        />
        </Suspense>
      ) : null}

      {spotlight.mounted ? <SearchPanel top={spot.top} centred={spot.centred} leaving={spotlight.leaving} onClose={closePanel} /> : null}
      {user && chooser.mounted ? (
        <Suspense fallback={null}>
          <NewChooser leaving={chooser.leaving} onClose={closePanel} />
        </Suspense>
      ) : null}
      {calendar.mounted ? (
        <Suspense fallback={null}>
          <CalendarPanel leaving={calendar.leaving} onClose={closePanel} />
        </Suspense>
      ) : null}
      {needsWelcome ? (
        <Suspense fallback={null}>
        <WelcomePanel
          userId={user!.id}
          initialName={onboarding?.display_name && onboarding.display_name !== user?.email?.split("@")[0] ? onboarding.display_name : ""}
          onClose={() => setWelcomeHidden(true)}
          onSaved={(cats) => {
            // Signed up on the way to something else (a work, a chat, posting): left there; the home page asks later.
            if (!onHome && cfg.page !== "my-profile") return;
            firstWork.askNow(cats[0] ?? null);
            if (!onHome) navigate(SC_LINKS.home, { replace: true });
          }}
        />
        </Suspense>
      ) : null}
      {user && !needsWelcome && (firstWorkStart || (firstWork.ask && calm)) ? (
        <Suspense fallback={null}>
          <FirstWorkPanel
            uid={user.id}
            ask={firstWorkStart ? null : firstWork.ask}
            start={firstWorkStart}
            onClose={closeFirstWork}
            onExplore={() => {
              closeFirstWork();
              if (!onHome) navigate(SC_LINKS.home);
              window.scrollTo({ top: 0 });
            }}
          />
        </Suspense>
      ) : null}
      {dockOn ? (
        <Suspense fallback={null}>
          <ChatDock ref={dockRef} />
        </Suspense>
      ) : null}
      <ShellPanelsContext.Provider value={panels}>
        <WorkPeekHost />
      </ShellPanelsContext.Provider>
      <CookieBanner />
      {introOn ? (
        <Suspense fallback={null}>
          <AppIntro onDone={() => setIntroOn(false)} />
        </Suspense>
      ) : null}
      {user && noti.mounted ? (
        <Suspense fallback={null}>
        <NotificationPanel
          rows={notiRows}
          loading={inboxLoading}
          top={notiAt.top}
          right={notiAt.right}
          leaving={noti.leaving}
          onOpenRow={openNotiRow}
          onReadAll={() => void markAllRead().catch(() => undefined)}
          onDismiss={dismiss}
          onClearAll={() => dismissAll(SHOWN_KINDS)}
          onClose={closePanel}
        />
        </Suspense>
      ) : null}
    </div>
  );
}
