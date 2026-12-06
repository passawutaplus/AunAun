import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { TITLES } from "@/lib/i18n/pageTitles";
import { passwordChangeFormError } from "@/lib/passwordChange";
import { userFacingError } from "@/lib/userFacingError";
import { setFirstPassword } from "@/server/mutations/auth";
import { SC_LINKS } from "../routes";
import { AuthBox, NewPasswordFields, Rich } from "../auth/AuthBox";
import { useLang } from "@/lib/i18n";
import { ta } from "../text/auth";
import { usePageSeo } from "../lib/usePageSeo";

/**
 * `/account/set-password` (inside RequireAuth): first sign-in of an account the team created from a creator
 * invitation — replace the one-time password (old pages/invite/SetFirstPasswordPage: same call and checks).
 * The Login centre box with its new-password step; no ×, the account must set its own password first.
 */
export default function SetPasswordPage() {
  useLang(); // re-render when the language changes (ta() reads the saved language)
  usePageSeo({ title: TITLES.setPassword.th, path: "/account/set-password", noindex: true });
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [eye, setEye] = useState(false);
  const [tried, setTried] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const formError = passwordChangeFormError({ current: "", next: pw, confirm: pw2, needsCurrent: false });

  const save = async () => {
    if (busy) return;
    setTried(true);
    setErr("");
    if (formError) return;
    setBusy(true);
    try {
      await setFirstPassword(pw);
      toast.success(ta("pwSetWelcome"));
      navigate(SC_LINKS.myProfile, { replace: true });
    } catch (e) {
      setErr(userFacingError(e));
    } finally {
      setBusy(false);
    }
  };

  const line = (tried && formError) || err;
  return (
    <main className="sc-main lg-page">
      <AuthBox heading={ta("setPwT")} sub={ta("setPwSub")}>
        {user?.email ? (
          <div className="lg-status">
            <span>
              <Rich text={ta("account")} slots={{ email: <b>{user.email}</b> }} />
            </span>
          </div>
        ) : null}
        <div className="lg-col">
          <NewPasswordFields pw={pw} pw2={pw2} onPw={setPw} onPw2={setPw2} show={eye} onToggle={() => setEye((v) => !v)} tried={tried} onEnter={() => void save()} />
          {line ? (
            <p role="alert" className="lg-err">
              {line}
            </p>
          ) : null}
          <button type="button" className="lg-main" aria-busy={busy} onClick={() => void save()}>
            {ta("savePw")}
          </button>
        </div>
      </AuthBox>
    </main>
  );
}
