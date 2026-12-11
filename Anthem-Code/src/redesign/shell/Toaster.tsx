import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Toaster as Sonner } from "sonner";
import { setToastReportRoute } from "@/lib/reportableToasts";
import { keepFeedbackDraft } from "../lib/feedbackDraft";
import { SC_LINKS } from "../routes";
import "../styles/toaster.css";

/**
 * Sonner toasts (fired by shared hooks and old editors) on pages of the new design:
 * the pages' dark pill at the bottom centre (like ms-toast / st-toast), failures in red.
 * Rendered outside `.sc-app`, so toaster.css is scoped to `.sc-toaster`.
 * "แจ้งปัญหานี้" on an error toast opens the new Feedback page (Bug, text filled in) instead of the old dialogs.
 */
export function RedesignToaster() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const here = useRef(pathname + search);
  here.current = pathname + search;

  useEffect(() => {
    setToastReportRoute((message) => {
      keepFeedbackDraft(message);
      navigate(`${SC_LINKS.feedback}?type=bug`, { state: { from: here.current } });
    });
    return () => setToastReportRoute(null);
  }, [navigate]);

  return (
    <Sonner
      theme="light"
      position="bottom-center"
      offset={{ bottom: "calc(40px + env(safe-area-inset-bottom, 0px))" }}
      /* phones: above the floating tab bar, like the pages' own pills */
      mobileOffset={{ bottom: "calc(100px + env(safe-area-inset-bottom, 0px))", left: 16, right: 16 }}
      className="sc-toaster"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "sc-tst",
          title: "sc-tst-title",
          description: "sc-tst-desc",
          actionButton: "sc-tst-btn",
          cancelButton: "sc-tst-btn sc-tst-btn-ghost",
          closeButton: "sc-tst-close",
        },
      }}
    />
  );
}
