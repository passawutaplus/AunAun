import { Suspense, useEffect, useState, type ReactNode } from "react";
import { lazyWithRetry as lazy } from "@/lib/lazyWithRetry";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { useAuthDialog } from "@/stores/authDialogStore";
import { useFeedbackComposer } from "@/stores/feedbackComposerStore";
import { SensitiveActionReauthProvider } from "@/components/legal/SensitiveActionReauthProvider";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { getBackgroundLocation } from "@/lib/projectOverlay";
import { isInspireEnabled } from "@/lib/aplus1Launch";
import { isRedesignEnabled } from "./redesign/flag";
import { isRedesignPath } from "./redesign/routes";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { RedesignToaster } from "./redesign/shell/Toaster";
import { OfflineNote } from "./redesign/shell/OfflineNote";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
// Old home, 404 and error pages: the new design (VITE_REDESIGN) has its own, so they stay out of the first-paint bundle.
const Index = lazy(() => import("./pages/Index.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const ErrorPage = lazy(() => import("./pages/ErrorPage.tsx"));
import AuthCallbackPage from "./pages/AuthCallbackPage.tsx";
const AuthForgotPage = lazy(() => import("./pages/AuthForgotPage.tsx"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage.tsx"));
// Old site chrome (LegacyChrome): never on a page of the new design, so loaded only where an old page shows.
const CookieConsent = lazy(() => import("./components/CookieConsent.tsx"));
const AndroidAppBanner = lazy(() => import("./components/AndroidAppBanner.tsx"));
const UpdateRequiredGate = lazy(() => import("./components/UpdateRequiredScreen.tsx"));
import GoogleAnalytics from "./components/seo/GoogleAnalytics.tsx";
// Re-consent popup: renders nothing until a policy changed, so it loads after the page.
const PolicyReconsentGate = lazy(() => import("./components/legal/PolicyReconsentGate.tsx"));
const ReconsentBox = lazy(() =>
  import("./redesign/shell/ReconsentBox.tsx").then((m) => ({ default: m.ReconsentBox })),
);
const FloatingNav = lazy(() => import("./components/FloatingNav.tsx"));
const DesktopTopNav = lazy(() => import("./components/DesktopTopNav.tsx"));
import RequireAuth from "./components/RequireAuth.tsx";
import SeoHead from "./components/SeoHead.tsx";
import { TITLES } from "./lib/i18n/pageTitles.ts";
import AdminGuard from "./components/admin/AdminGuard.tsx";
// Popups that never show on first paint: loaded after the page instead of in the main bundle.
const FeedbackTicketHost = lazy(
  () => import("./components/feedback/FeedbackTicketHost.tsx"),
);
const PullToRefresh = lazy(() => import("./components/PullToRefresh.tsx"));
const PushAskHost = lazy(() => import("./components/push/PushAskHost.tsx"));
const PushAskBox = lazy(() =>
  import("./redesign/shell/PushAskBox.tsx").then((m) => ({ default: m.PushAskBox })),
);
const RatingPrompt = lazy(
  () => import("./components/feedback/RatingPrompt.tsx"),
);
import CloudPrefsSync from "./components/settings/CloudPrefsSync.tsx";
const InterestSurveyGate = lazy(() =>
  import("./components/onboarding/InterestSurveyDialog.tsx").then((m) => ({
    default: m.InterestSurveyGate,
  })),
);
import { SkipLink } from "./components/a11y/SkipLink.tsx";
import { OfflineBanner } from "./components/OfflineBanner.tsx";
import RedirectTo, {
  JobsToHiringRedirect,
  ProjectToShowcaseRedirect,
  SearchShortcutRedirect,
} from "./components/RedirectTo.tsx";
const VanityProfileRoute = lazy(() => import("./components/profile/VanityProfileRoute.tsx"));
import RouteFallback from "./components/RouteFallback.tsx";
import DemoModeBanner from "./components/DemoModeBanner.tsx";
import AvatarPoolBootstrap from "./components/AvatarPoolBootstrap.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { ReferralAttribution } from "./components/referral/ReferralAttribution.tsx";
import { CreatorInviteAccountGuards } from "./components/invite/CreatorInviteAccountGuards";
import { ScrollToTop } from "./components/ScrollToTop.tsx";
import { OAuthErrorGate } from "./components/auth/OAuthErrorGate.tsx";
import { ProductEventTracker } from "./components/ProductEventTracker.tsx";
// Frame of the old pages (framer-motion): the new design renders its pages without it.
const LaunchMinimalGate = lazy(() => import("./components/LaunchMinimalGate.tsx"));
const PageTransition = lazy(() => import("./components/motion/PageTransition.tsx"));

// Only mounted content is the sign-in sheet; keep it out of the first-paint bundle.
const AuthDialog = lazy(() => import("./components/AuthDialog.tsx"));

// Code-split routes — only the home feed stays in the main chunk.
const AuthPage = lazy(() => import("./pages/AuthPage.tsx"));
const PortfolioProfilePage = lazy(
  () => import("./pages/PortfolioProfilePage.tsx"),
);
const PortfolioManagePage = lazy(
  () => import("./pages/PortfolioManagePage.tsx"),
);
const DashboardPage = lazy(() => import("./pages/DashboardPage.tsx"));
const DashboardHomePage = lazy(() => import("./pages/DashboardHomePage.tsx"));
const DashboardInsightsPage = lazy(
  () => import("./pages/DashboardInsightsPage.tsx"),
);
const DashboardBillingPage = lazy(
  () => import("./pages/DashboardBillingPage.tsx"),
);
const DashboardPortfolioPage = lazy(
  () => import("./pages/DashboardPortfolioPage.tsx"),
);
const DashboardReviewsPage = lazy(
  () => import("./pages/DashboardReviewsPage.tsx"),
);
const MyExhibitionPage = lazy(
  () => import("./pages/dashboard/MyExhibitionPage.tsx"),
);
const ExhibitionEditorPage = lazy(
  () => import("./pages/dashboard/ExhibitionEditorPage.tsx"),
);
const ExhibitionPage = lazy(
  () => import("./pages/exhibition/ExhibitionPage.tsx"),
);
const ExhibitionDetailPage = lazy(
  () => import("./pages/exhibition/ExhibitionDetailPage.tsx"),
);
const SupportPage = lazy(() => import("./pages/support/SupportPage.tsx"));
const DonatePage = lazy(() => import("./pages/support/DonatePage.tsx"));
const PartnersPage = lazy(() => import("./pages/support/PartnersPage.tsx"));
const ShopPage = lazy(() => import("./pages/support/ShopPage.tsx"));
const ShopProductPage = lazy(
  () => import("./pages/support/ShopProductPage.tsx"),
);
const ShopBagPage = lazy(() => import("./pages/support/ShopBagPage.tsx"));
const ShopOrderPage = lazy(() => import("./pages/support/ShopOrderPage.tsx"));
const FoundingPickerPage = lazy(
  () => import("./pages/founding/FoundingPickerPage.tsx"),
);
const DashboardDocumentsPage = lazy(
  () => import("./pages/DashboardDocumentsPage.tsx"),
);
const DashboardPayoutPage = lazy(
  () => import("./pages/DashboardPayoutPage.tsx"),
);
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetailPage.tsx"));
const ProjectOverlay = lazy(
  () => import("./components/project/ProjectOverlay.tsx"),
);
const ServiceDetailPage = lazy(() => import("./pages/ServiceDetailPage.tsx"));
const ObjectDetailPage = lazy(() => import("./pages/ObjectDetailPage.tsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.tsx"));
const ProjectEditorPage = lazy(() => import("./pages/ProjectEditorPage.tsx"));
const PackageEditorPage = lazy(() => import("./pages/PackageEditorPage.tsx"));
const PublicProfilePage = lazy(() => import("./pages/PublicProfilePage.tsx"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage.tsx"));
const ChatInboxPage = lazy(() => import("./pages/ChatInboxPage.tsx"));
const CollectionsPage = lazy(() => import("./pages/CollectionsPage.tsx"));
const CollectionDetailPage = lazy(
  () => import("./pages/CollectionDetailPage.tsx"),
);
const SeriesListPage = lazy(() =>
  import("./pages/SeriesListPage").then((m) => ({ default: m.default })),
);
const SeriesDetailPage = lazy(() => import("./pages/SeriesDetailPage.tsx"));
const JobsPage = lazy(() => import("./pages/JobsPage.tsx"));
const JobsSeekingPage = lazy(() => import("./pages/JobsSeekingPage.tsx"));
const JobDetailPage = lazy(() => import("./pages/JobDetailPage.tsx"));
const JobNewPage = lazy(() => import("./pages/JobNewPage.tsx"));
const HiringOrgRegisterPage = lazy(
  () => import("./pages/HiringOrgRegisterPage.tsx"),
);
const HiringOrgStatusPage = lazy(
  () => import("./pages/HiringOrgStatusPage.tsx"),
);
const StudioProfilePage = lazy(() => import("./pages/StudioProfilePage.tsx"));
const StudioCreatePage = lazy(() => import("./pages/StudioCreatePage.tsx"));
const StudioInvitesPage = lazy(() => import("./pages/StudioInvitesPage.tsx"));
const StudioManagePage = lazy(() => import("./pages/StudioManagePage.tsx"));
const SimilarImagesPage = lazy(() => import("./pages/SimilarImagesPage.tsx"));
const InspireBoardsPage = lazy(() => import("./pages/InspireBoardsPage.tsx"));
const InspireBoardDetailPage = lazy(
  () => import("./pages/InspireBoardDetailPage.tsx"),
);
const MyReportsPage = lazy(() => import("./pages/MyReportsPage.tsx"));
const MyFeedbackPage = lazy(() => import("./pages/MyFeedbackPage.tsx"));
const ChangelogPage = lazy(() => import("./pages/ChangelogPage.tsx"));
const VerificationPage = lazy(() => import("./pages/VerificationPage.tsx"));
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const OverviewPage = lazy(() => import("./pages/admin/OverviewPage"));
const AdminUsersPage = lazy(() => import("./pages/admin/AdminUsersPage"));
const AdminStudiosPage = lazy(() => import("./pages/admin/AdminStudiosPage"));
const AdminProjectsPage = lazy(() => import("./pages/admin/AdminProjectsPage"));
const AdminJobsPage = lazy(() => import("./pages/admin/AdminJobsPage"));
const AdminHiringOrgsPage = lazy(
  () => import("./pages/admin/AdminHiringOrgsPage"),
);
const AdminHiringPage = lazy(() => import("./pages/admin/AdminHiringPage"));
const AdminCollabsPage = lazy(() => import("./pages/admin/AdminCollabsPage"));
const AdminChatsPage = lazy(() => import("./pages/admin/AdminChatsPage"));
const AdminCommentsPage = lazy(() => import("./pages/admin/AdminCommentsPage"));
const AdminCollectionsPage = lazy(
  () => import("./pages/admin/AdminCollectionsPage"),
);
const AdminPackagesPage = lazy(() => import("./pages/admin/AdminPackagesPage"));
const AdminObjectsPage = lazy(() => import("./pages/admin/AdminObjectsPage"));
const AdminGiftsPage = lazy(() => import("./pages/admin/AdminGiftsPage"));
// Gifts, wallet and identity check: only in the preview build (src/redesign/gift/flag.ts), written out so other builds leave the files out.
const AdminGiftPayoutsPage = import.meta.env.VITE_MARKET_PREVIEW === "true" ? lazy(() => import("./pages/admin/AdminGiftPayoutsPage")) : null;
const AdminNotificationsPage = lazy(
  () => import("./pages/admin/AdminNotificationsPage"),
);
const AdminStoragePage = lazy(() => import("./pages/admin/AdminStoragePage"));
const AdminAuditPage = lazy(() => import("./pages/admin/AdminAuditPage"));
const AdminActivityPage = lazy(() => import("./pages/admin/AdminActivityPage"));
const AdminContractsPage = lazy(
  () => import("./pages/admin/AdminContractsPage"),
);
const AdminWalletPage = lazy(() => import("./pages/admin/AdminWalletPage"));
const AdminFinancePage = lazy(() => import("./pages/admin/AdminFinancePage"));
const AdminApplicationsPage = lazy(
  () => import("./pages/admin/AdminApplicationsPage"),
);
const AdminAnalyticsPage = lazy(
  () => import("./pages/admin/AdminAnalyticsPage"),
);
const AdminDataHubPage = lazy(() => import("./pages/admin/AdminDataHubPage"));
const AdminContentInsightsPage = lazy(
  () => import("./pages/admin/AdminContentInsightsPage"),
);
const AdminPageDwellPage = lazy(
  () => import("./pages/admin/AdminPageDwellPage"),
);
const AdminSeoPage = lazy(() => import("./pages/admin/AdminSeoPage"));
const AdminSystemPage = lazy(() => import("./pages/admin/AdminSystemPage"));
const AdminAdsPage = lazy(() => import("./pages/admin/AdminAdsPage"));
const AdminReportsPage = lazy(() => import("./pages/admin/AdminReportsPage"));
const AdminFeedbackPage = lazy(() => import("./pages/admin/AdminFeedbackPage"));
const AdminAmlPage = lazy(() => import("./pages/admin/AdminAmlPage"));
const AdminKycPage = lazy(() => import("./pages/admin/AdminKycPage"));
const AdminInspirePage = lazy(() => import("./pages/admin/AdminInspirePage"));
const AdminAiMonitorPage = lazy(
  () => import("./pages/admin/AdminAiMonitorPage"),
);
const AdminDevTasksPage = lazy(() => import("./pages/admin/AdminDevTasksPage"));
const AdminMarketingPage = lazy(
  () => import("./pages/admin/AdminMarketingPage"),
);
const MarketingOverviewPage = lazy(
  () => import("./components/admin/marketing/MarketingOverviewPage"),
);
const MarketingBusinessSetup = lazy(
  () => import("./components/admin/marketing/MarketingBusinessSetup"),
);
const MarketingLeadTable = lazy(
  () => import("./components/admin/marketing/MarketingLeadTable"),
);
const MarketingCompetitorTable = lazy(
  () => import("./components/admin/marketing/MarketingCompetitorTable"),
);
const MarketingContentTable = lazy(
  () => import("./components/admin/marketing/MarketingContentTable"),
);
const MarketingInsightPanel = lazy(
  () => import("./components/admin/marketing/MarketingInsightPanel"),
);
const MarketingAdsPlanner = lazy(
  () => import("./components/admin/marketing/MarketingAdsPlanner"),
);
const MarketingOfferBuilder = lazy(
  () => import("./components/admin/marketing/MarketingOfferBuilder"),
);
const MarketingContentPlanner = lazy(
  () => import("./components/admin/marketing/MarketingContentPlanner"),
);
const MarketingOutreachPanel = lazy(
  () => import("./components/admin/marketing/MarketingOutreachPanel"),
);
const MarketingReportsPanel = lazy(
  () => import("./components/admin/marketing/MarketingReportsPanel"),
);
const MarketingSettingsPanel = lazy(
  () => import("./components/admin/marketing/MarketingSettingsPanel"),
);
const MarketingManualPage = lazy(
  () => import("./components/admin/marketing/MarketingManualPage"),
);
const MarketingSignalsPage = lazy(
  () => import("./components/admin/marketing/MarketingSignalsPage"),
);
const LegacyMarketingRedirect = lazy(
  () => import("./components/admin/marketing/LegacyMarketingRedirect"),
);
const PrivacyPage = lazy(() => import("./pages/legal/PrivacyPage.tsx"));
const TermsPage = lazy(() => import("./pages/legal/TermsPage.tsx"));
const CookiesPage = lazy(() => import("./pages/legal/CookiesPage.tsx"));
const DataRightsPage = lazy(() => import("./pages/legal/DataRightsPage.tsx"));
const DeleteAccountPage = lazy(
  () => import("./pages/legal/DeleteAccountPage.tsx"),
);
const IntellectualPropertyPage = lazy(
  () => import("./pages/legal/IntellectualPropertyPage.tsx"),
);
const CommunityGuidelinesPage = lazy(
  () => import("./pages/legal/CommunityGuidelinesPage.tsx"),
);
const CopyrightReportPage = lazy(
  () => import("./pages/legal/CopyrightReportPage.tsx"),
);
const PaymentRefundPage = lazy(
  () => import("./pages/legal/PaymentRefundPage.tsx"),
);
const ServiceAgreementPage = lazy(
  () => import("./pages/legal/ServiceAgreementPage.tsx"),
);
const PackagesPolicyPage = lazy(
  () => import("./pages/legal/PackagesPolicyPage.tsx"),
);
const KycAmlPage = lazy(() => import("./pages/legal/KycAmlPage.tsx"));
const LegalIndexPage = lazy(() => import("./pages/legal/LegalIndexPage.tsx"));
const CommunityPostDetailPage = lazy(
  () => import("./pages/CommunityPostDetailPage.tsx"),
);
const CommunityPostEditorPage = lazy(
  () => import("./pages/CommunityPostEditorPage.tsx"),
);
const CommunityFeedPage = lazy(() => import("./pages/CommunityFeedPage.tsx"));
const AdminCommunityPage = lazy(
  () => import("./pages/admin/AdminCommunityPage"),
);
const AdminForumPage = lazy(() => import("./pages/admin/AdminForumPage"));
const AdminModerationPage = lazy(
  () => import("./pages/admin/AdminModerationPage"),
);
const JournalArticlePage = lazy(
  () => import("./pages/journal/JournalArticlePage"),
);
const ForumHomePage = lazy(() => import("./pages/forum/ForumHomePage"));
const ForumCategoryPage = lazy(() => import("./pages/forum/ForumCategoryPage"));
const ForumTopicPage = lazy(() => import("./pages/forum/ForumTopicPage"));
const ForumNewTopicPage = lazy(() => import("./pages/forum/ForumNewTopicPage"));
const ForumSearchPage = lazy(() => import("./pages/forum/ForumSearchPage"));
const ForumAdminPage = lazy(() => import("./pages/forum/ForumAdminPage"));
const ForumMyPage = lazy(() => import("./pages/forum/ForumMyPage"));
const ForumLayoutRoute = lazy(() => import("./components/forum/ForumLayout"));
const AdminCompliancePage = lazy(
  () => import("./pages/admin/AdminCompliancePage"),
);
const AdminCopyrightReportsPage = lazy(
  () => import("./pages/admin/AdminCopyrightReportsPage"),
);
const AdminPrivacyRequestsPage = lazy(
  () => import("./pages/admin/AdminPrivacyRequestsPage"),
);
const AdminEventsPage = lazy(() => import("./pages/admin/AdminEventsPage"));
const AdminCreatorInvitationsPage = lazy(
  () => import("./pages/admin/AdminCreatorInvitationsPage"),
);
const AdminCreatorInvitationNewPage = lazy(
  () => import("./pages/admin/AdminCreatorInvitationNewPage"),
);
const AdminCreatorInvitationDetailPage = lazy(
  () => import("./pages/admin/AdminCreatorInvitationDetailPage"),
);
const GrowthLayout = lazy(() => import("./pages/admin/growth/GrowthLayout"));
const GrowthOverviewPage = lazy(
  () => import("./pages/admin/growth/GrowthOverviewPage"),
);
const GrowthCampaignPage = lazy(
  () => import("./pages/admin/growth/GrowthCampaignPage"),
);
const CreatorInvitePage = lazy(
  () => import("./pages/invite/CreatorInvitePage"),
);
const CreatorReviewPage = lazy(
  () => import("./pages/invite/CreatorReviewPage"),
);
const SetFirstPasswordPage = lazy(
  () => import("./pages/invite/SetFirstPasswordPage"),
);
const ExploreProjectsPage = lazy(
  () => import("./pages/ExploreProjectsPage.tsx"),
);
const EarningsPage = lazy(() => import("./pages/EarningsPage.tsx"));
const WithdrawPage = lazy(() => import("./pages/WithdrawPage.tsx"));
const WithdrawPinPage = lazy(() => import("./pages/WithdrawPinPage.tsx"));
const ResearchPage = lazy(() => import("./pages/ResearchPage.tsx"));
const UxResearchFeedbackPage = lazy(
  () => import("./pages/UxResearchFeedbackPage.tsx"),
);
const AdvertisePage = lazy(() => import("./pages/AdvertisePage.tsx"));
const LearnShell = lazy(() =>
  import("./components/learn/LearnShell.tsx").then((m) => ({
    default: m.LearnShell,
  })),
);
const PlatformLandingPage = lazy(
  () => import("./pages/learn/PlatformLandingPage.tsx"),
);
const HelpShell = lazy(() =>
  import("./components/help/HelpShell.tsx").then((m) => ({
    default: m.HelpShell,
  })),
);
const HelpHubPage = lazy(() => import("./pages/help/HelpHubPage.tsx"));
const HelpCategoryPage = lazy(
  () => import("./pages/help/HelpCategoryPage.tsx"),
);
const HelpArticlePage = lazy(() => import("./pages/help/HelpArticlePage.tsx"));
const UpgradePage = lazy(() => import("./pages/UpgradePage.tsx"));
const AdDetailPage = lazy(() => import("./pages/AdDetailPage.tsx"));
const ContractEditorPage = lazy(() => import("./pages/ContractEditorPage.tsx"));
const ContractsListPage = lazy(() => import("./pages/ContractsListPage.tsx"));
const DrillGalleryPage = lazy(() => import("./pages/DrillGalleryPage.tsx"));
const SavedPostsPage = lazy(() => import("./pages/SavedPostsPage.tsx"));
const ReferralPage = lazy(() => import("./pages/ReferralPage.tsx"));
const FollowConnectionsPage = lazy(
  () => import("./pages/FollowConnectionsPage.tsx"),
);
const ReviewFormPreviewPage = lazy(
  () => import("./pages/dev/ReviewFormPreviewPage.tsx"),
);
const HireCancelPreviewPage = lazy(
  () => import("./pages/dev/HireCancelPreviewPage.tsx"),
);
const OfferDialogPreviewPage = lazy(
  () => import("./pages/dev/OfferDialogPreviewPage.tsx"),
);
const BillingPreviewPage = lazy(
  () => import("./pages/dev/BillingPreviewPage.tsx"),
);

const RedesignShell = lazy(() => import("./redesign/shell/RedesignShell.tsx"));
const RedesignNotFound = lazy(() => import("./redesign/pages/NotFound.tsx"));
const RedesignMain = lazy(() => import("./redesign/pages/Main.tsx"));
const RedesignWork = lazy(() => import("./redesign/pages/Work.tsx"));
const RedesignProfile = lazy(() => import("./redesign/pages/Profile.tsx"));
const RedesignEvent = lazy(() => import("./redesign/pages/Event.tsx"));
const RedesignLogin = lazy(() => import("./redesign/pages/Login.tsx"));
const RedesignSettings = lazy(() => import("./redesign/pages/Settings.tsx"));
const RedesignMyProfile = lazy(() => import("./redesign/pages/MyProfile.tsx"));
const RedesignUpload = lazy(() => import("./redesign/pages/Upload.tsx"));
const RedesignMyStudio = lazy(() => import("./redesign/pages/MyStudio.tsx"));
const RedesignEventPost = lazy(() => import("./redesign/pages/EventPost.tsx"));
const RedesignExplore = lazy(() => import("./redesign/pages/Explore.tsx"));
const RedesignSimilar = lazy(() => import("./redesign/pages/Similar.tsx"));
const RedesignLocations = lazy(() => import("./redesign/pages/Locations.tsx"));
const RedesignWorkOverlay = lazy(() =>
  import("./redesign/pages/Work.tsx").then((m) => ({ default: m.WorkOverlay })),
);
const RedesignTerms = lazy(() => import("./redesign/pages/Terms.tsx"));
const RedesignPrivacy = lazy(() => import("./redesign/pages/Privacy.tsx"));
const RedesignHelp = lazy(() => import("./redesign/pages/Help.tsx"));
const RedesignHelpCategory = lazy(() => import("./redesign/pages/HelpCategory.tsx"));
const RedesignHelpArticle = lazy(() => import("./redesign/pages/HelpArticle.tsx"));
const RedesignHttpError = lazy(() => import("./redesign/pages/HttpError.tsx"));
const RedesignSetPassword = lazy(() => import("./redesign/pages/SetPassword.tsx"));
const RedesignFeedback = lazy(() => import("./redesign/pages/Feedback.tsx"));
const RedesignFirstStepPrize = lazy(() => import("./redesign/pages/FirstStepPrize.tsx"));
const RedesignGetInTouch = lazy(() => import("./redesign/pages/GetInTouch.tsx"));
const RedesignChat = lazy(() => import("./redesign/pages/Chat.tsx"));
const RedesignNotifications = lazy(() => import("./redesign/pages/Notifications.tsx"));
const RedesignStudioPeople = lazy(() => import("./redesign/pages/StudioPeople.tsx"));
const RedesignFuture = lazy(() => import("./redesign/future/FuturePage.tsx"));
const RedesignGift = import.meta.env.VITE_MARKET_PREVIEW === "true" ? lazy(() => import("./redesign/pages/Gift.tsx")) : null;
const RedesignWallet = import.meta.env.VITE_MARKET_PREVIEW === "true" ? lazy(() => import("./redesign/pages/Wallet.tsx")) : null;
const RedesignVerify = import.meta.env.VITE_MARKET_PREVIEW === "true" ? lazy(() => import("./redesign/pages/Verify.tsx")) : null;
// Written out here (not MARKET_ON) so builds without the flag leave the marketplace's files out altogether.
const MarketPage = import.meta.env.VITE_MARKET_PREVIEW === "true" ? lazy(() => import("./market/MarketPage.tsx")) : null;
const RedesignRouteGate = lazy(() => import("./redesign/shell/RouteGate.tsx"));

/** Old site chrome (top nav, floating nav, banners, prompts): never mounted on a page of the new design. */
const LegacyChrome = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  return isRedesignEnabled() && isRedesignPath(pathname) ? null : <>{children}</>;
};

/** App-wide toasts, bars and popups: the new design's look on its pages, the old one everywhere else. */
const ByLook = ({ next, old }: { next: ReactNode; old: ReactNode }) => {
  const { pathname } = useLocation();
  return <>{isRedesignEnabled() && isRedesignPath(pathname) ? next : old}</>;
};

/**
 * Popups mounted app-wide, but loaded only when they can show (first page loads less JavaScript):
 * the sign-in dialog once it is first opened (then kept, for its closing animation), the feedback
 * composer while it is open (its host renders nothing when idle), the "accept the new policy" ask
 * only for a signed-in member (it never opens for a guest).
 */
const AuthDialogWhenOpened = () => {
  const open = useAuthDialog((s) => s.open);
  const [on, setOn] = useState(false);
  if (open && !on) setOn(true);
  return on ? <AuthDialog /> : null;
};
const FeedbackWhenOpen = () => {
  const phase = useFeedbackComposer((s) => s.phase);
  return phase === "idle" ? null : <FeedbackTicketHost />;
};
const SignedInOnly = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  return user ? <>{children}</> : null;
};

/** Routes render the page underneath; a work opened with router state `backgroundLocation` sits on top as an overlay. */
const BackgroundAwareRoutes = ({ children }: { children: ReactNode }) => {
  const location = useLocation();
  const background = getBackgroundLocation(location.state);
  return (
    <>
      <Routes location={background ?? location}>{children}</Routes>
      {background ? (
        <Routes>
          <Route
            path="/showcase/:id"
            element={
              isRedesignEnabled() ? (
                <Suspense fallback={null}>
                  <RedesignWorkOverlay />
                </Suspense>
              ) : (
                <ProjectOverlay />
              )
            }
          />
          <Route path="*" element={null} />
        </Routes>
      ) : null}
    </>
  );
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

/** /survey and /survey/results are their own pages (survey.html, survey-results.html): a link inside the app
 * (e.g. the redirect after logging in) loads them in full. */
const FullPageLoad = () => {
  useEffect(() => {
    // Once only: if the server ever sent this app for the path, a second load would loop.
    const k = "sc:full-load";
    const last = Number(window.sessionStorage?.getItem(k) ?? 0);
    if (Date.now() - last < 10_000) return;
    window.sessionStorage?.setItem(k, String(Date.now()));
    window.location.replace(window.location.pathname + window.location.search);
  }, []);
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <SensitiveActionReauthProvider>
        <ThemeProvider>
          <TooltipProvider>
            {/* startTransition: keep the current page on screen while a lazy route chunk loads (no full-screen loader flash). */}
            <BrowserRouter
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <ScrollToTop />
              <ByLook next={<RedesignToaster />} old={<Sonner />} />
              <OAuthErrorGate />
              <ProductEventTracker />
              <ErrorBoundary>
                <SkipLink />
                <DemoModeBanner />
                <AvatarPoolBootstrap />
                <ReferralAttribution />
                <CreatorInviteAccountGuards />
                <LegacyChrome>
                  <Suspense fallback={null}>
                    <DesktopTopNav />
                  </Suspense>
                </LegacyChrome>
                <Suspense fallback={<RouteFallback />}>
                  <BackgroundAwareRoutes>
                    {/* New design (VITE_REDESIGN): its own frame, no old chrome, no PageTransition. */}
                    {isRedesignEnabled() ? (
                      <Route element={<RedesignShell />}>
                        <Route path="/" element={<RedesignMain />} />
                        <Route path="/showcase/:id" element={<RedesignWork />} />
                        <Route path="/sc/shell" element={<RedesignNotFound />} />
                        {/* Same paths as old pages below: on equal rank React Router takes the first route, so these win. */}
                        <Route path="/legal/terms" element={<RedesignTerms />} />
                        <Route path="/legal/privacy" element={<RedesignPrivacy />} />
                        {/* Same nesting as the old /help, so the routes rank the same; topics and articles keep their old URLs. */}
                        <Route path="/help">
                          <Route index element={<RedesignHelp />} />
                          <Route path=":categoryId" element={<RedesignHelpCategory />} />
                          <Route path=":categoryId/:slug" element={<RedesignHelpArticle />} />
                        </Route>
                        {/* Open to everyone; sending asks to log in (the old page needed a login to open). */}
                        <Route path="/me/feedback" element={<RedesignFeedback />} />
                        {/* First Step winners: where to send the prize (404 while VITE_FIRST_STEP_ENABLED is off). */}
                        <Route path="/firststep/prize" element={<RedesignFirstStepPrize />} />
                        {/* Unknown URLs still reach the old 404 (catch-all) until step 14; single-segment ones go to /error/404 (Profile). */}
                        <Route path="/error/404" element={<RedesignNotFound />} />
                        {/* The other error pages in the 404's look (the mock has a 404 only); ?kind=…&code=…&msg=… as before. */}
                        <Route path="/error" element={<RedesignHttpError />} />
                        <Route path="/error/400" element={<RedesignHttpError defaultKind="400" />} />
                        <Route path="/error/403" element={<RedesignHttpError defaultKind="403" />} />
                        <Route path="/error/405" element={<RedesignHttpError defaultKind="405" />} />
                        <Route path="/error/500" element={<RedesignHttpError defaultKind="500" />} />
                        <Route path="/error/502" element={<RedesignHttpError defaultKind="502" />} />
                        <Route path="/error/503" element={<RedesignHttpError defaultKind="503" />} />
                        <Route path="/learn">
                          <Route index element={<RedesignGetInTouch />} />
                        </Route>
                        {/* Profile on its old URLs: /@handle reaches /:vanityHandle (React Router cannot match `/@:x`). */}
                        {/* Login, sign-up and password pages on their old URLs (step 7). */}
                        <Route path="/auth" element={<RedesignLogin />} />
                        <Route path="/auth/forgot" element={<RedesignLogin />} />
                        <Route path="/reset-password" element={<RedesignLogin />} />
                        {/* Accounts the team created (creator invitations) set their own password first. */}
                        <Route
                          path="/account/set-password"
                          element={
                            <RequireAuth>
                              <RedesignSetPassword />
                            </RequireAuth>
                          }
                        />
                        <Route path="/settings" element={<RedesignSettings />} />
                        {/* My profile (step 8) on the old URLs; /portfolio/saved and /collections open Saved, /portfolio/followers Following. */}
                        <Route path="/portfolio" element={<RedesignMyProfile />} />
                        <Route path="/portfolio/saved" element={<RedesignMyProfile />} />
                        <Route path="/portfolio/followers" element={<RedesignMyProfile />} />
                        <Route path="/collections" element={<RedesignMyProfile />} />
                        {/* Post or edit a work (step 9) on the old editor URLs; one element so the first save (new → :id/edit) keeps the page. */}
                        <Route path="/portfolio/new" element={<RedesignUpload />} />
                        <Route path="/portfolio/:id/edit" element={<RedesignUpload />} />
                        {/* My Studio (step 10) on /dashboard; the old studio URLs open the matching tab. */}
                        <Route path="/dashboard" element={<RedesignMyStudio />} />
                        <Route path="/dashboard/projects" element={<RedesignMyStudio />} />
                        <Route path="/dashboard/catalogs" element={<RedesignMyStudio />} />
                        <Route path="/dashboard/insights" element={<RedesignMyStudio />} />
                        <Route path="/dashboard/exhibition" element={<RedesignMyStudio />} />
                        {/* Quotations / invoices / receipts came back (owner 2026-11-28): the Documents tab. */}
                        <Route path="/dashboard/documents" element={<RedesignMyStudio />} />
                        <Route path="/dashboard/billing" element={<RedesignMyStudio />} />
                        <Route path="/portfolio/manage" element={<RedesignMyStudio />} />
                        {/* My Studio → People → "See all" (owner 2026-12-12). */}
                        <Route path="/dashboard/people" element={<RedesignStudioPeople />} />
                        {/* Post or edit an event (step 11) on the old editor URLs; one element so the first save (new → :id/edit) keeps the page. */}
                        <Route path="/dashboard/exhibition/new" element={<RedesignEventPost />} />
                        <Route path="/dashboard/exhibition/:id/edit" element={<RedesignEventPost />} />
                        {/* Works of one tag / one tool, and pictures like one picture: old URLs, new look (owner 2026-11-28; not in the mock). */}
                        <Route path="/explore/tag/:value" element={<RedesignExplore />} />
                        <Route path="/explore/tool/:value" element={<RedesignExplore />} />
                        <Route path="/similar/:projectId" element={<RedesignSimilar />} />
                        {/* Event or venue on its old URL (step 6). */}
                        <Route path="/exhibition/:id" element={<RedesignEvent />} />
                        <Route path="/exhibition/:id/locations" element={<RedesignLocations />} />
                        {/* Chat (step 12) on the old URLs; the same page opens as the big popup of ChatDock. */}
                        <Route path="/survey/results" element={<FullPageLoad />} />
                        <Route path="/chat" element={<RedesignChat />} />
                        <Route path="/chat/:id" element={<RedesignChat />} />
                        {/* Notifications in the new look (owner 2026-11-29; was the old dark page). */}
                        <Route path="/notifications" element={<RedesignNotifications />} />
                        {/* Future tab (owner 2026-12-15): Desk and Shops (Jobs parked 2026-12-16), coming in 2027, with their waitlist. */}
                        <Route path="/future" element={<RedesignFuture />} />
                        {/* Creator gifts (owner 2026-12-25): preview build only; there a 404 while gifts are closed for the person. */}
                        {RedesignGift ? <Route path="/gift/:userId" element={<RedesignGift />} /> : null}
                        {RedesignWallet ? <Route path="/wallet" element={<RedesignWallet />} /> : null}
                        {RedesignVerify ? <Route path="/verify" element={<RedesignVerify />} /> : null}
                        {MarketPage ? <Route path="/market/*" element={<MarketPage />} /> : null}
                        <Route path="/u/:userId" element={<RedesignProfile />} />
                        <Route path="/:vanityHandle" element={<RedesignProfile />} />
                      </Route>
                    ) : null}
                    {/* New design: cut old routes and unknown URLs (the `*` below) move to their new page
                        or show the new 404 in the new frame; kept old pages go on (RouteGate, step 14). */}
                    <Route element={isRedesignEnabled() ? <RedesignRouteGate /> : <LaunchMinimalGate />}>
                      <Route element={<PageTransition />}>
                        {isRedesignEnabled() ? null : <Route path="/" element={<Index />} />}
                        <Route path="/learn" element={<LearnShell />}>
                          <Route index element={<PlatformLandingPage />} />
                        </Route>
                        <Route
                          path="/search"
                          element={<SearchShortcutRedirect />}
                        />
                        <Route
                          path="/learn/who"
                          element={<RedirectTo to="/learn#who" />}
                        />
                        <Route
                          path="/learn/start"
                          element={<RedirectTo to="/learn#start" />}
                        />
                        <Route
                          path="/learn/creators"
                          element={<RedirectTo to="/learn#creators" />}
                        />
                        <Route
                          path="/learn/hirers"
                          element={<RedirectTo to="/learn#hirers" />}
                        />
                        <Route
                          path="/learn/opportunity-loop"
                          element={<RedirectTo to="/learn#opportunity-loop" />}
                        />
                        <Route
                          path="/learn/features"
                          element={<RedirectTo to="/learn#features" />}
                        />
                        <Route
                          path="/learn/trust"
                          element={<RedirectTo to="/learn#trust" />}
                        />
                        <Route
                          path="/learn/px"
                          element={<RedirectTo to="/learn" />}
                        />
                        <Route
                          path="/learn/faq"
                          element={<RedirectTo to="/help" />}
                        />
                        <Route
                          path="/journal"
                          element={
                            <Navigate
                              to="/exhibition/category/journal"
                              replace
                            />
                          }
                        />
                        <Route
                          path="/journal/:slug"
                          element={<JournalArticlePage />}
                        />
                        <Route path="/changelog" element={<ChangelogPage />} />
                        <Route path="/help" element={<HelpShell />}>
                          <Route index element={<HelpHubPage />} />
                          <Route
                            path=":categoryId"
                            element={<HelpCategoryPage />}
                          />
                          <Route
                            path=":categoryId/:slug"
                            element={<HelpArticlePage />}
                          />
                        </Route>
                        {import.meta.env.DEV ? (
                          <>
                            <Route
                              path="/dev/review-form"
                              element={<ReviewFormPreviewPage />}
                            />
                            <Route
                              path="/dev/hire-cancel"
                              element={<HireCancelPreviewPage />}
                            />
                            <Route
                              path="/dev/offer-dialog"
                              element={<OfferDialogPreviewPage />}
                            />
                            <Route
                              path="/dev/billing"
                              element={<BillingPreviewPage />}
                            />
                            {/* Creator invitation admin screens with sample data (no login, no edge functions) */}
                            <Route
                              path="/dev/creator-invitations"
                              element={<AdminLayout preview />}
                            >
                              <Route
                                index
                                element={<AdminCreatorInvitationsPage />}
                              />
                              <Route
                                path="new"
                                element={<AdminCreatorInvitationNewPage />}
                              />
                              <Route
                                path=":id"
                                element={<AdminCreatorInvitationDetailPage />}
                              />
                            </Route>
                            {/* Growth Engine mock dashboard without login (DEV only) */}
                            <Route
                              path="/dev/growth"
                              element={<AdminLayout preview />}
                            >
                              <Route element={<GrowthLayout />}>
                                <Route index element={<GrowthOverviewPage />} />
                                <Route
                                  path="campaigns/:campaignId"
                                  element={<GrowthCampaignPage />}
                                />
                              </Route>
                            </Route>
                          </>
                        ) : null}
                        <Route path="/research" element={<ResearchPage />} />
                        <Route
                          path="/research/feedback"
                          element={<UxResearchFeedbackPage />}
                        />
                        <Route path="/auth" element={<AuthPage />} />
                        <Route
                          path="/auth/forgot"
                          element={<AuthForgotPage />}
                        />
                        <Route
                          path="/auth/callback"
                          element={<AuthCallbackPage />}
                        />
                        <Route
                          path="/reset-password"
                          element={<ResetPasswordPage />}
                        />
                        {/* Creator Invitation V1 — private, token-gated, noindex */}
                        <Route
                          path="/invite/creator/:token"
                          element={<CreatorInvitePage />}
                        />
                        <Route
                          path="/invite/creator/:token/form"
                          element={<CreatorInvitePage />}
                        />
                        <Route
                          path="/invite/review/:token"
                          element={<CreatorReviewPage />}
                        />
                        <Route
                          path="/account/set-password"
                          element={
                            <RequireAuth>
                              <SetFirstPasswordPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio"
                          element={
                            <RequireAuth>
                              <SeoHead
                                title="My Studio"
                                path="/portfolio"
                                noindex
                              />
                              <PortfolioProfilePage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/saved"
                          element={
                            <RequireAuth>
                              <SavedPostsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/manage"
                          element={
                            <RequireAuth>
                              <PortfolioManagePage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard"
                          element={
                            <RequireAuth>
                              <DashboardHomePage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/hire"
                          element={
                            <RequireAuth>
                              <DashboardPage mode="hire" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/collab"
                          element={
                            <RequireAuth>
                              <DashboardPage mode="collab" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/projects"
                          element={
                            <RequireAuth>
                              <DashboardPortfolioPage mode="projects" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/packages"
                          element={
                            <RequireAuth>
                              <DashboardPortfolioPage mode="packages" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/objects"
                          element={
                            <RequireAuth>
                              <DashboardPortfolioPage mode="objects" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/catalogs"
                          element={
                            <RequireAuth>
                              <DashboardPortfolioPage mode="catalogs" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/insights"
                          element={
                            <RequireAuth>
                              <DashboardInsightsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/billing"
                          element={
                            <RequireAuth>
                              <DashboardBillingPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/reviews"
                          element={
                            <RequireAuth>
                              <DashboardReviewsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/exhibition"
                          element={
                            <RequireAuth>
                              <MyExhibitionPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/exhibition/new"
                          element={
                            <RequireAuth>
                              <ExhibitionEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/exhibition/:id/edit"
                          element={
                            <RequireAuth>
                              <ExhibitionEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/documents"
                          element={
                            <RequireAuth>
                              <DashboardDocumentsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/dashboard/payout"
                          element={
                            <RequireAuth>
                              <DashboardPayoutPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/followers"
                          element={
                            <RequireAuth>
                              <FollowConnectionsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/hire/start"
                          element={
                            <RequireAuth>
                              <RedirectTo to="/verify" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/hire-requests"
                          element={
                            <RequireAuth>
                              <RedirectTo to="/dashboard/hire" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/collab-requests"
                          element={
                            <RequireAuth>
                              <RedirectTo to="/dashboard/collab" />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/packages"
                          element={
                            <Navigate to="/dashboard/packages" replace />
                          }
                        />
                        <Route
                          path="/portfolio/packages/new"
                          element={
                            <RequireAuth>
                              <PackageEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/packages/:id/edit"
                          element={
                            <RequireAuth>
                              <PackageEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/new"
                          element={
                            <RequireAuth>
                              <ProjectEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/portfolio/:id/edit"
                          element={
                            <RequireAuth>
                              <ProjectEditorPage />
                            </RequireAuth>
                          }
                        />
                        {isRedesignEnabled() ? null : (
                          <Route
                            path="/showcase/:id"
                            element={<ProjectDetailPage />}
                          />
                        )}
                        <Route
                          path="/project/:id"
                          element={<ProjectToShowcaseRedirect />}
                        />
                        <Route
                          path="/exhibition"
                          element={<ExhibitionPage />}
                        />
                        <Route
                          path="/exhibition/category/:cat"
                          element={<ExhibitionPage />}
                        />
                        <Route
                          path="/exhibition/:id"
                          element={<ExhibitionDetailPage />}
                        />
                        {/* Support Us: hidden by LaunchMinimalGate until VITE_SUPPORT_SPACE_ENABLED=true */}
                        <Route path="/support" element={<SupportPage />} />
                        <Route
                          path="/support/donate"
                          element={<DonatePage />}
                        />
                        <Route
                          path="/support/partners"
                          element={<PartnersPage />}
                        />
                        <Route path="/shop" element={<ShopPage />} />
                        <Route path="/shop/bag" element={<ShopBagPage />} />
                        <Route
                          path="/shop/order/:ref"
                          element={<ShopOrderPage />}
                        />
                        <Route
                          path="/shop/:slug"
                          element={<ShopProductPage />}
                        />
                        {/* Founding Projects: hidden by LaunchMinimalGate until VITE_FOUNDING_ENABLED=true */}
                        <Route
                          path="/founding"
                          element={<Navigate to="/founding/picker" replace />}
                        />
                        <Route
                          path="/founding/:slug"
                          element={<FoundingPickerPage />}
                        />
                        <Route
                          path="/service/:id"
                          element={<ServiceDetailPage />}
                        />
                        <Route
                          path="/object/:id"
                          element={<ObjectDetailPage />}
                        />
                        <Route path="/drill" element={<DrillGalleryPage />} />
                        <Route
                          path="/explore/:kind/:value"
                          element={<ExploreProjectsPage />}
                        />
                        <Route
                          path="/similar/:projectId"
                          element={<SimilarImagesPage />}
                        />
                        {isInspireEnabled() ? (
                          <>
                            <Route
                              path="/inspire"
                              element={
                                <RequireAuth>
                                  <InspireBoardsPage />
                                </RequireAuth>
                              }
                            />
                            <Route
                              path="/inspire/:boardId"
                              element={
                                <RequireAuth>
                                  <InspireBoardDetailPage />
                                </RequireAuth>
                              }
                            />
                          </>
                        ) : (
                          <Route
                            path="/inspire/*"
                            element={<Navigate to="/portfolio" replace />}
                          />
                        )}
                        <Route
                          path="/u/:userId"
                          element={<PublicProfilePage />}
                        />
                        <Route
                          path="/u/:userId/followers"
                          element={<FollowConnectionsPage />}
                        />
                        <Route
                          path="/earnings"
                          element={
                            <RequireAuth>
                              <EarningsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/earnings/withdraw/pin"
                          element={
                            <RequireAuth>
                              <WithdrawPinPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/earnings/withdraw"
                          element={
                            <RequireAuth>
                              <WithdrawPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/referrals"
                          element={
                            <RequireAuth>
                              <ReferralPage />
                            </RequireAuth>
                          }
                        />

                        <Route
                          path="/settings"
                          element={
                            <RequireAuth>
                              <SeoHead
                                title={TITLES.settings}
                                path="/settings"
                                noindex
                              />
                              <SettingsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/notifications"
                          element={
                            <RequireAuth>
                              <NotificationsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/chat/:id?"
                          element={
                            <RequireAuth>
                              <SeoHead
                                title={TITLES.chat}
                                path="/chat"
                                noindex
                              />
                              <ChatInboxPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/community/new"
                          element={
                            <RequireAuth>
                              <CommunityPostEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/community/:id/edit"
                          element={
                            <RequireAuth>
                              <CommunityPostEditorPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/community"
                          element={<CommunityFeedPage />}
                        />
                        <Route
                          path="/community/:id"
                          element={<CommunityPostDetailPage />}
                        />
                        <Route path="/forum" element={<ForumLayoutRoute />}>
                          <Route index element={<ForumHomePage />} />
                          <Route path="search" element={<ForumSearchPage />} />
                          <Route
                            path="me"
                            element={
                              <RequireAuth>
                                <ForumMyPage />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="new"
                            element={
                              <RequireAuth>
                                <ForumNewTopicPage />
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="admin"
                            element={
                              <RequireAuth>
                                <AdminGuard>
                                  <ForumAdminPage />
                                </AdminGuard>
                              </RequireAuth>
                            }
                          />
                          <Route
                            path="c/:slug"
                            element={<ForumCategoryPage />}
                          />
                          <Route path="t/:id" element={<ForumTopicPage />} />
                        </Route>
                        <Route
                          path="/collections"
                          element={
                            <RequireAuth>
                              <CollectionsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/collections/:id"
                          element={<CollectionDetailPage />}
                        />
                        <Route
                          path="/series"
                          element={
                            <RequireAuth>
                              <SeriesListPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/series/:id"
                          element={<SeriesDetailPage />}
                        />
                        <Route
                          path="/me/reports"
                          element={
                            <RequireAuth>
                              <MyReportsPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/me/feedback"
                          element={
                            <RequireAuth>
                              <MyFeedbackPage />
                            </RequireAuth>
                          }
                        />
                        <Route
                          path="/reports"
                          element={<RedirectTo to="/me/reports" />}
                        />
                        <Route
                          path="/feedback"
                          element={<RedirectTo to="/me/feedback" />}
                        />
                        <Route
                          path="/verify"
                          element={
                            <RequireAuth>
                              <VerificationPage />
                            </RequireAuth>
                          }
                        />
                        <Route path="/admin" element={<AdminLayout />}>
                          <Route index element={<OverviewPage />} />
                          {/* Growth Engine Phase 1: mock data only (docs/growth-engine) */}
                          <Route path="growth" element={<GrowthLayout />}>
                            <Route index element={<GrowthOverviewPage />} />
                            <Route
                              path="campaigns/:campaignId"
                              element={<GrowthCampaignPage />}
                            />
                          </Route>
                          <Route
                            path="dev-tasks"
                            element={<AdminDevTasksPage />}
                          />
                          <Route
                            path="marketing"
                            element={<AdminMarketingPage />}
                          >
                            <Route index element={<MarketingOverviewPage />} />
                            <Route
                              path="setup"
                              element={<MarketingBusinessSetup />}
                            />
                            <Route
                              path="signals"
                              element={<MarketingSignalsPage />}
                            />
                            <Route
                              path="leads"
                              element={<MarketingLeadTable />}
                            />
                            <Route
                              path="competitors"
                              element={<MarketingCompetitorTable />}
                            />
                            <Route
                              path="content"
                              element={<MarketingContentTable />}
                            />
                            <Route
                              path="insights"
                              element={<MarketingInsightPanel />}
                            />
                            <Route
                              path="ads"
                              element={<MarketingAdsPlanner />}
                            />
                            <Route
                              path="offers"
                              element={<MarketingOfferBuilder />}
                            />
                            <Route
                              path="planner"
                              element={<MarketingContentPlanner />}
                            />
                            <Route
                              path="outreach"
                              element={<MarketingOutreachPanel />}
                            />
                            <Route
                              path="reports"
                              element={<MarketingReportsPanel />}
                            />
                            <Route
                              path="settings"
                              element={<MarketingSettingsPanel />}
                            />
                            <Route
                              path="manual"
                              element={<MarketingManualPage />}
                            />
                          </Route>
                          <Route
                            path="marketing-module/*"
                            element={<Navigate to="/admin/marketing" replace />}
                          />
                          <Route
                            path="kuy-radar/*"
                            element={<LegacyMarketingRedirect />}
                          />
                          <Route
                            path="activity"
                            element={<AdminActivityPage />}
                          />
                          <Route
                            path="analytics"
                            element={<AdminAnalyticsPage />}
                          />
                          <Route path="data" element={<AdminDataHubPage />} />
                          <Route
                            path="insights"
                            element={<AdminContentInsightsPage />}
                          />
                          <Route
                            path="page-time"
                            element={<AdminPageDwellPage />}
                          />
                          <Route path="seo" element={<AdminSeoPage />} />
                          <Route
                            path="contracts"
                            element={<AdminContractsPage />}
                          />
                          <Route path="wallet" element={<AdminWalletPage />} />
                          <Route
                            path="finance"
                            element={<AdminFinancePage />}
                          />
                          <Route
                            path="applications"
                            element={<AdminApplicationsPage />}
                          />
                          <Route path="users" element={<AdminUsersPage />} />
                          <Route
                            path="studios"
                            element={<AdminStudiosPage />}
                          />
                          <Route
                            path="projects"
                            element={<AdminProjectsPage />}
                          />
                          <Route path="jobs" element={<AdminJobsPage />} />
                          <Route
                            path="employer-orgs"
                            element={<AdminHiringOrgsPage />}
                          />
                          <Route path="hiring" element={<AdminHiringPage />} />
                          <Route
                            path="collabs"
                            element={<AdminCollabsPage />}
                          />
                          <Route path="chats" element={<AdminChatsPage />} />
                          <Route
                            path="comments"
                            element={<AdminCommentsPage />}
                          />
                          <Route
                            path="collections"
                            element={<AdminCollectionsPage />}
                          />
                          <Route
                            path="packages"
                            element={<AdminPackagesPage />}
                          />
                          <Route
                            path="objects"
                            element={<AdminObjectsPage />}
                          />
                          <Route
                            path="inspire"
                            element={<AdminInspirePage />}
                          />
                          <Route path="gifts" element={<AdminGiftsPage />} />
                          {AdminGiftPayoutsPage ? <Route path="gift-payouts" element={<AdminGiftPayoutsPage />} /> : null}
                          <Route path="aml" element={<AdminAmlPage />} />
                          <Route path="kyc" element={<AdminKycPage />} />
                          <Route path="ads" element={<AdminAdsPage />} />
                          <Route
                            path="notifications"
                            element={<AdminNotificationsPage />}
                          />
                          <Route
                            path="storage"
                            element={<AdminStoragePage />}
                          />
                          <Route path="audit" element={<AdminAuditPage />} />
                          <Route
                            path="reports"
                            element={<AdminReportsPage />}
                          />
                          <Route
                            path="community"
                            element={<AdminCommunityPage />}
                          />
                          <Route path="forum" element={<AdminForumPage />} />
                          <Route
                            path="moderation"
                            element={<AdminModerationPage />}
                          />
                          <Route
                            path="compliance"
                            element={<AdminCompliancePage />}
                          />
                          <Route
                            path="compliance/copyright"
                            element={<AdminCopyrightReportsPage />}
                          />
                          <Route
                            path="compliance/privacy"
                            element={<AdminPrivacyRequestsPage />}
                          />
                          <Route path="events" element={<AdminEventsPage />} />
                          <Route
                            path="creator-invitations"
                            element={<AdminCreatorInvitationsPage />}
                          />
                          <Route
                            path="creator-invitations/new"
                            element={<AdminCreatorInvitationNewPage />}
                          />
                          <Route
                            path="creator-invitations/:id"
                            element={<AdminCreatorInvitationDetailPage />}
                          />
                          <Route
                            path="events/new"
                            element={<ExhibitionEditorPage team />}
                          />
                          <Route
                            path="events/:id/edit"
                            element={<ExhibitionEditorPage team />}
                          />
                          <Route
                            path="feedback"
                            element={<AdminFeedbackPage />}
                          />
                          <Route path="system" element={<AdminSystemPage />} />
                          <Route path="ai" element={<AdminAiMonitorPage />} />
                        </Route>
                        <Route path="/hiring" element={<JobsPage />} />
                        <Route path="/hiring/new" element={<JobNewPage />} />
                        <Route path="/hiring/:id" element={<JobDetailPage />} />
                        <Route path="/jobs" element={<JobsSeekingPage />} />
                        <Route
                          path="/jobs/new"
                          element={<RedirectTo to="/hiring/new" />}
                        />
                        <Route
                          path="/jobs/:id"
                          element={<JobsToHiringRedirect />}
                        />
                        <Route
                          path="/org/register"
                          element={<HiringOrgRegisterPage />}
                        />
                        <Route
                          path="/org/status"
                          element={<HiringOrgStatusPage />}
                        />
                        <Route path="/advertise" element={<AdvertisePage />} />
                        <Route path="/upgrade" element={<UpgradePage />} />
                        <Route path="/ads/:id" element={<AdDetailPage />} />
                        <Route
                          path="/contracts"
                          element={<ContractsListPage />}
                        />
                        <Route
                          path="/contracts/new"
                          element={<ContractEditorPage />}
                        />
                        <Route
                          path="/s/:slug"
                          element={<StudioProfilePage />}
                        />
                        <Route
                          path="/studio/new"
                          element={<StudioCreatePage />}
                        />
                        <Route
                          path="/studio/invites"
                          element={<StudioInvitesPage />}
                        />
                        <Route
                          path="/studio/manage"
                          element={<StudioManagePage />}
                        />
                        <Route path="/legal" element={<LegalIndexPage />} />
                        <Route
                          path="/legal/privacy"
                          element={<PrivacyPage />}
                        />
                        <Route path="/legal/terms" element={<TermsPage />} />
                        <Route
                          path="/legal/cookies"
                          element={<CookiesPage />}
                        />
                        <Route
                          path="/legal/rights"
                          element={<DataRightsPage />}
                        />
                        <Route
                          path="/legal/delete-account"
                          element={<DeleteAccountPage />}
                        />
                        <Route
                          path="/legal/ip"
                          element={<IntellectualPropertyPage />}
                        />
                        <Route
                          path="/legal/community"
                          element={<CommunityGuidelinesPage />}
                        />
                        <Route
                          path="/legal/copyright-report"
                          element={<CopyrightReportPage />}
                        />
                        <Route
                          path="/legal/payment-refund"
                          element={<PaymentRefundPage />}
                        />
                        <Route
                          path="/legal/service-agreement"
                          element={<ServiceAgreementPage />}
                        />
                        <Route
                          path="/legal/packages"
                          element={<PackagesPolicyPage />}
                        />
                        <Route path="/legal/kyc-aml" element={<KycAmlPage />} />
                        <Route path="/error" element={<ErrorPage />} />
                        <Route
                          path="/error/400"
                          element={<ErrorPage defaultKind="400" />}
                        />
                        <Route
                          path="/error/403"
                          element={<ErrorPage defaultKind="403" />}
                        />
                        <Route
                          path="/error/404"
                          element={<ErrorPage defaultKind="404" />}
                        />
                        <Route
                          path="/error/405"
                          element={<ErrorPage defaultKind="405" />}
                        />
                        <Route
                          path="/error/500"
                          element={<ErrorPage defaultKind="500" />}
                        />
                        <Route
                          path="/error/502"
                          element={<ErrorPage defaultKind="502" />}
                        />
                        <Route
                          path="/error/503"
                          element={<ErrorPage defaultKind="503" />}
                        />
                        {/*
                react-router v6 cannot match `/@:username` (literal @ before param).
                Vanity URLs use `/:vanityHandle` with a leading @ — see VanityProfileRoute.
              */}
                        <Route
                          path="/:vanityHandle"
                          element={<VanityProfileRoute />}
                        />
                        <Route path="/survey/results" element={<FullPageLoad />} />
                        <Route path="*" element={<NotFound />} />
                      </Route>
                    </Route>
                  </BackgroundAwareRoutes>
                </Suspense>
                <ByLook next={<OfflineNote />} old={<OfflineBanner />} />
                <LegacyChrome>
                  <Suspense fallback={null}>
                    <CookieConsent />
                  </Suspense>
                </LegacyChrome>
                <GoogleAnalytics />
                <SignedInOnly>
                  <Suspense fallback={null}>
                    <ByLook next={<ReconsentBox />} old={<PolicyReconsentGate />} />
                  </Suspense>
                </SignedInOnly>
                <LegacyChrome>
                  <Suspense fallback={null}>
                    <FloatingNav />
                    <AndroidAppBanner />
                  </Suspense>
                </LegacyChrome>
                {/* Store app older than APP_UPDATE.minimum (src/lib/appUpdate.ts): must update before going on. */}
                <Suspense fallback={null}>
                  <UpdateRequiredGate />
                </Suspense>
                <Suspense fallback={null}>
                  <AuthDialogWhenOpened />
                </Suspense>
                <Suspense fallback={null}>
                  <FeedbackWhenOpen />
                </Suspense>
                {/* Pull down at the top of any page to refresh it (iOS and Android app only), on the new
                    design's pages too: it lived inside LegacyChrome and vanished when the new look went live. */}
                <Suspense fallback={null}>
                  <PullToRefresh />
                </Suspense>
                <LegacyChrome>
                  <Suspense fallback={null}>
                    <RatingPrompt />
                  </Suspense>
                </LegacyChrome>
                {/* Push opt-in asks: the new look's box on its pages, the old Dialog elsewhere (same usePushAsk). */}
                <Suspense fallback={null}>
                  <ByLook next={<PushAskBox />} old={<PushAskHost />} />
                </Suspense>
                <CloudPrefsSync />
                <LegacyChrome>
                  <Suspense fallback={null}>
                    <InterestSurveyGate />
                  </Suspense>
                </LegacyChrome>
              </ErrorBoundary>
            </BrowserRouter>
          </TooltipProvider>
        </ThemeProvider>
      </SensitiveActionReauthProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
