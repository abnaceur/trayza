"use client";
import { useHallLocale } from "./use-hall-language";
import { useEffect, useRef, useState } from "react";
import { ShieldCheck, KeyRound, LogOut } from "lucide-react";
import { Button, Card, Field, Badge, Dialog } from "@hall/ui";
import StaffTeam from "./staff-team";
import StaffWorkspaces from "./staff-workspaces";
import workspaceStyles from "./staff-workspaces.module.css";
const words = {
  en: {
    brand: "Trayza",
    staff: "STAFF ACCESS",
    title: "A good service starts here.",
    intro: "Sign in to your venue or kitchen account.",
    email: "Email",
    password: "Password",
    role: "Workspace",
    venue: "Venue administration",
    vendor: "Vendor team",
    login: "Sign in",
    code: "Authenticator code",
    verify: "Verify and sign in",
    challenge: "One more check",
    challengeHint:
      "Enter the six-digit code from your authenticator, or use a recovery code.",
    recoveryMethod: "Use a recovery code",
    totpMethod: "Use authenticator",
    account: "Your restaurant workspace",
    accountHint: "View orders, collect payments and keep service moving.",
    logout: "Sign out",
    security: "Account security",
    enabled: "Authenticator enabled",
    missing: "Authenticator not set up",
    setup: "Set up authenticator",
    setupTitle: "Connect your authenticator",
    setupHint:
      "Add a new account in your authenticator using this setup key. Then enter the current six-digit code. Keep the key private.",
    setupKey: "Authenticator setup key",
    confirm: "Confirm setup",
    confirmed: "Authenticator enabled. Sign in again to complete verification.",
    codes: "Generate new recovery codes",
    codesHint:
      "Store these codes somewhere private. Each code works once. Generating new codes replaces the previous set.",
    codesLabel: "Recovery codes",
    done: "Hide recovery codes",
    waiting: "Please wait…",
    error:
      "The request could not be completed. Check your details and verification code, then try again.",
    offline: "The staff service is unavailable. Please try again shortly.",
    back: "Back to sign in",
    notice:
      "The ordering and kitchen applications are still under development.",
    loading: "Checking your session…",
    signedOut: "You have signed out.",
    restart: "Restart authenticator setup",
    restartHint:
      "This replaces the unfinished setup key. You will need to add the new key to your authenticator.",
    cancel: "Cancel setup",
    cancelHint: "Discard this unfinished authenticator setup?",
    close: "Close",
    confirmAction: "Confirm",
  },
  ar: {
    brand: "تريزا",
    staff: "دخول الموظفين",
    title: "خدمة مميزة تبدأ هنا.",
    intro: "سجّل الدخول إلى حساب القاعة أو المطبخ.",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    role: "مساحة العمل",
    venue: "إدارة القاعة",
    vendor: "فريق المطعم",
    login: "تسجيل الدخول",
    code: "رمز تطبيق المصادقة",
    verify: "تحقق وسجّل الدخول",
    challenge: "خطوة تحقق إضافية",
    challengeHint:
      "أدخل الرمز المكون من ستة أرقام من تطبيق المصادقة، أو استخدم رمز استرداد.",
    recoveryMethod: "استخدم رمز استرداد",
    totpMethod: "استخدم تطبيق المصادقة",
    account: "مساحة عمل المطعم",
    accountHint: "تابع الطلبات وحصّل المدفوعات وأدِر الخدمة.",
    logout: "تسجيل الخروج",
    security: "أمان الحساب",
    enabled: "تطبيق المصادقة مفعّل",
    missing: "لم يتم إعداد تطبيق المصادقة",
    setup: "إعداد تطبيق المصادقة",
    setupTitle: "اربط تطبيق المصادقة",
    setupHint:
      "أضف حساباً جديداً في تطبيق المصادقة باستخدام مفتاح الإعداد. ثم أدخل الرمز الحالي المكون من ستة أرقام. احتفظ بالمفتاح بسرية.",
    setupKey: "مفتاح إعداد المصادقة",
    confirm: "تأكيد الإعداد",
    confirmed: "تم تفعيل المصادقة. سجّل الدخول مجدداً لإكمال التحقق.",
    codes: "إنشاء رموز استرداد جديدة",
    codesHint:
      "احفظ هذه الرموز في مكان خاص. كل رمز يُستخدم مرة واحدة. الرموز الجديدة تستبدل المجموعة السابقة.",
    codesLabel: "رموز الاسترداد",
    done: "إخفاء رموز الاسترداد",
    waiting: "يرجى الانتظار…",
    error: "تعذر إكمال الطلب. تحقق من البيانات ورمز المصادقة ثم حاول مجدداً.",
    offline: "خدمة الموظفين غير متاحة. يرجى المحاولة بعد قليل.",
    back: "العودة لتسجيل الدخول",
    notice: "تطبيقات الطلبات والمطبخ قيد التطوير.",
    loading: "جارٍ التحقق من الجلسة…",
    signedOut: "تم تسجيل الخروج.",
    restart: "إعادة إعداد المصادقة",
    restartHint:
      "يستبدل هذا مفتاح الإعداد غير المكتمل. أضف المفتاح الجديد إلى تطبيق المصادقة.",
    cancel: "إلغاء الإعداد",
    cancelHint: "هل تريد إلغاء إعداد المصادقة غير المكتمل؟",
    close: "إغلاق",
    confirmAction: "تأكيد",
  },
} as const;
async function call(operation: string, body: Record<string, unknown> = {}) {
  const response = await fetch(`/api/staff/${operation}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.code || "FAILED");
  return data;
}
export default function StaffAccess() {
  const initialized = useRef(false);
  const [locale, setLocale] = useHallLocale();
  const t = words[locale];
  const [stage, setStage] = useState<
    "loading" | "login" | "challenge" | "account" | "setup" | "reset" | "link"
  >("loading");
  const [link, setLink] = useState<{
    kind: "invite" | "reset";
    token: string;
  } | null>(null);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [actor, setActor] = useState("user");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState("");
  const [method, setMethod] = useState("totp");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [setup, setSetup] = useState<{ id: string; secret: string } | null>(
    null,
  );
  const [codes, setCodes] = useState<string[]>([]);
  const [pending, setPending] = useState("");
  const [prompt, setPrompt] = useState("");
  const loadAccount = async () => {
    const identity = await call("me");
    const factors = await call("factors");
    if (identity.user?.email) setEmail(identity.user.email);
    setPending(
      factors.mfa_factors?.find(
        (f: { status: string }) => f.status === "pending",
      )?.id || "",
    );
    setEnabled(
      factors.mfa_factors?.some(
        (f: { status: string }) => f.status === "enabled",
      ) || false,
    );
    setStage("account");
    const next = new URLSearchParams(window.location.search).get("next");
    if (next?.startsWith("/subscribe?") || next === "/subscribe") {
      const target = new URL(next, window.location.origin);
      if (
        target.origin === window.location.origin &&
        target.pathname === "/subscribe"
      )
        window.location.assign(target.pathname + target.search);
    }
  };
  useEffect(() => {
    const readLink = () => {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const kind = fragment.has("invite")
        ? "invite"
        : fragment.has("reset")
          ? "reset"
          : null;
      if (!kind) return false;
      setLink({ kind, token: fragment.get(kind) || "" });
      setPassword("");
      setNotice("");
      setError("");
      window.history.replaceState(null, "", window.location.pathname);
      setStage("link");
      return true;
    };
    if (!initialized.current) {
      initialized.current = true;
      if (new URLSearchParams(window.location.search).get("actor") === "member")
        setActor("member");
      if (!readLink()) void loadAccount().catch(() => setStage("login"));
    }
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(
        e instanceof Error && e.message.includes("UNAVAILABLE")
          ? t.offline
          : t.error,
      );
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    await call("logout");
    setPassword("");
    setCode("");
    setSetup(null);
    setCodes([]);
    setStage("login");
    setNotice(t.signedOut);
  };
  return (
    <>
      <header className="site-header">
        <a href="/" className="wordmark">
          {t.brand}
          <span>{t.staff}</span>
        </a>
        <Button
          variant="ghost"
          onClick={() => setLocale(locale === "en" ? "ar" : "en")}
          lang={locale === "en" ? "ar" : "en"}
        >
          {locale === "en" ? "العربية" : "English"}
        </Button>
      </header>
      <Dialog
        closeLabel={t.close}
        open={prompt === "logout-all"}
        onClose={() => setPrompt("")}
        title={
          locale === "ar"
            ? "تسجيل الخروج من جميع الأجهزة؟"
            : "Sign out all devices?"
        }
      >
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await call("logout-all");
              setPrompt("");
              setStage("login");
              setCodes([]);
              setNotice(t.signedOut);
            })
          }
        >
          {t.confirmAction}
        </Button>
      </Dialog>
      <main
        id="main"
        tabIndex={-1}
        className={`staff-access ${stage === "account" ? workspaceStyles.account : ""}`}
      >
        <div className="staff-intro">
          <p className="eyebrow">{t.staff}</p>
          <h1>
            {stage === "account"
              ? t.account
              : stage === "challenge"
                ? t.challenge
                : stage === "setup"
                  ? t.setupTitle
                  : stage === "reset"
                    ? locale === "ar"
                      ? "استعادة كلمة المرور"
                      : "Reset your password"
                    : stage === "link"
                      ? locale === "ar"
                        ? "أكمل إعداد حسابك"
                        : "Complete your account setup"
                      : t.title}
          </h1>
          <p className="muted">
            {stage === "account"
              ? t.accountHint
              : stage === "challenge"
                ? t.challengeHint
                : stage === "setup"
                  ? t.setupHint
                  : t.intro}
          </p>
          <div className="staff-emblem" aria-hidden="true">
            <ShieldCheck size={64} />
          </div>
        </div>
        {stage === "account" && (
          <>
            <StaffWorkspaces locale={locale} />
            <p>
              <a href="/enquiries">
                {locale === "ar"
                  ? "طلبات العروض · لمسؤولي المنصة"
                  : "Demo enquiries · Platform administrators"}
              </a>
            </p>
            <p>
              <a href="/billing-settings">
                {locale === "ar"
                  ? "إعدادات فوترة Stripe · لمسؤولي المنصة"
                  : "Stripe billing settings · Platform administrators"}
              </a>
            </p>
          </>
        )}
        <Card>
          {stage === "loading" && <p role="status">{t.loading}</p>}
          {notice && (
            <p role="status" className="ui-banner">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="ui-error">
              {error}
            </p>
          )}
          {stage === "login" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  const result = await call("login", {
                    actor,
                    email,
                    password,
                  });
                  setPassword("");
                  setNotice("");
                  if (result.mfa_required) {
                    setChallenge(result.mfa_challenge.id);
                    setStage("challenge");
                  } else await loadAccount();
                });
              }}
            >
              <Field label={t.role}>
                <select
                  value={actor}
                  onChange={(e) => setActor(e.target.value)}
                >
                  <option value="user">{t.venue}</option>
                  <option value="member">{t.vendor}</option>
                </select>
              </Field>
              <Field label={t.email}>
                <input
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  dir="ltr"
                />
              </Field>
              <Field label={t.password}>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={1024}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Button type="submit" className="full" disabled={busy}>
                {busy ? t.waiting : t.login}
              </Button>
              <Button
                variant="ghost"
                className="full"
                onClick={() => {
                  setStage("reset");
                  setNotice("");
                  setError("");
                }}
              >
                {locale === "ar" ? "نسيت كلمة المرور؟" : "Forgot password?"}
              </Button>
            </form>
          )}
          {stage === "reset" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await call("reset-request", { email, actor });
                  setNotice(
                    locale === "ar"
                      ? "إذا كان الحساب موجوداً، سيصلك رابط استعادة مؤقت."
                      : "If the account exists, you will receive a temporary reset link.",
                  );
                });
              }}
            >
              <Field label={t.role}>
                <select
                  value={actor}
                  onChange={(e) => setActor(e.target.value)}
                >
                  <option value="user">{t.venue}</option>
                  <option value="member">{t.vendor}</option>
                </select>
              </Field>
              <Field label={t.email}>
                <input
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  dir="ltr"
                />
              </Field>
              <Button type="submit" disabled={busy}>
                {locale === "ar" ? "إرسال رابط الاستعادة" : "Send reset link"}
              </Button>
              <Button variant="ghost" onClick={() => setStage("login")}>
                {t.back}
              </Button>
            </form>
          )}
          {stage === "link" && link && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  const result = await call("link", {
                    ...link,
                    password,
                    firstName,
                  });
                  setLink(null);
                  setPassword("");
                  setStage("login");
                  setActor(result.actor === "member" ? "member" : "user");
                  setNotice(
                    locale === "ar"
                      ? "تم تحديث الحساب. سجّل الدخول للمتابعة."
                      : "Account updated. Sign in to continue.",
                  );
                });
              }}
            >
              <p>
                {locale === "ar"
                  ? "استخدم ١٢ حرفاً على الأقل. لقبول دعوة لحساب موجود، أدخل كلمة المرور الحالية."
                  : "Use at least 12 characters. To accept an invitation for an existing account, enter your current password."}
              </p>
              {link.kind === "invite" && (
                <Field label={locale === "ar" ? "الاسم" : "First name"}>
                  <input
                    autoComplete="given-name"
                    maxLength={100}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </Field>
              )}
              <Field label={t.password}>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={busy}>
                {locale === "ar" ? "تأكيد" : "Confirm account"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setLink(null);
                  setPassword("");
                  setStage("login");
                }}
              >
                {t.back}
              </Button>
            </form>
          )}
          {stage === "challenge" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await call("challenge", { id: challenge, method, code });
                  setCode("");
                  await loadAccount();
                });
              }}
            >
              <Field label={method === "totp" ? t.code : t.codesLabel}>
                <input
                  autoComplete="one-time-code"
                  inputMode={method === "totp" ? "numeric" : "text"}
                  required
                  maxLength={100}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  dir="ltr"
                />
              </Field>
              <Button type="submit" className="full" disabled={busy}>
                {busy ? t.waiting : t.verify}
              </Button>
              <Button
                variant="ghost"
                className="full"
                onClick={() => {
                  setMethod(method === "totp" ? "recovery_code" : "totp");
                  setCode("");
                }}
              >
                {method === "totp" ? t.recoveryMethod : t.totpMethod}
              </Button>
              <Button
                variant="ghost"
                className="full"
                onClick={() => void run(logout)}
              >
                {t.back}
              </Button>
            </form>
          )}
          {stage === "account" && (
            <>
              <p>
                <strong>{email}</strong>
              </p>
              <h2>{t.security}</h2>
              <Badge tone={enabled ? "success" : "warning"}>
                {enabled ? t.enabled : t.missing}
              </Badge>
              <div className="staff-actions">
                {enabled ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setPrompt("recovery")}
                  >
                    <KeyRound size={16} />
                    {t.codes}
                  </Button>
                ) : (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      pending
                        ? setPrompt("restart")
                        : void run(async () => {
                            const result = await call("enroll");
                            setSetup({
                              id: result.mfa_factor.id,
                              secret: result.secret,
                            });
                            setStage("setup");
                          })
                    }
                  >
                    {pending ? t.restart : t.setup}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(logout)}
                >
                  <LogOut size={16} />
                  {t.logout}
                </Button>
              </div>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setPrompt("logout-all")}
              >
                {locale === "ar"
                  ? "تسجيل الخروج من جميع الأجهزة"
                  : "Sign out all devices"}
              </Button>
              <StaffTeam locale={locale} call={call} />
              {codes.length > 0 && (
                <>
                  <p className="ui-banner">{t.codesHint}</p>
                  <Field label={t.codesLabel}>
                    <textarea
                      readOnly
                      value={codes.join("\n")}
                      rows={8}
                      dir="ltr"
                      spellCheck={false}
                    />
                  </Field>
                  <Button variant="secondary" onClick={() => setCodes([])}>
                    {t.done}
                  </Button>
                </>
              )}
            </>
          )}
          {stage === "setup" && setup && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await call("confirm", { id: setup.id, code });
                  await logout();
                  setNotice(t.confirmed);
                });
              }}
            >
              <Field label={t.setupKey}>
                <input
                  readOnly
                  value={setup.secret}
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
              <Field label={t.code}>
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  dir="ltr"
                />
              </Field>
              <Button type="submit" className="full" disabled={busy}>
                {busy ? t.waiting : t.confirm}
              </Button>
              <Button
                variant="ghost"
                className="full"
                disabled={busy}
                onClick={() => setPrompt("cancel")}
              >
                {t.cancel}
              </Button>
            </form>
          )}
        </Card>
        <p className="staff-development-note">{t.notice}</p>
      </main>
      <Dialog
        open={!!prompt && prompt !== "logout-all"}
        title={
          prompt === "recovery"
            ? t.codes
            : prompt === "restart"
              ? t.restart
              : t.cancel
        }
        closeLabel={t.close}
        onClose={() => setPrompt("")}
      >
        <p>
          {prompt === "recovery"
            ? t.codesHint
            : prompt === "restart"
              ? t.restartHint
              : t.cancelHint}
        </p>
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (prompt === "recovery") {
                const result = await call("recovery");
                setCodes(result.recovery_codes);
              } else {
                await call("cancel-setup", {
                  id: prompt === "restart" ? pending : setup?.id,
                });
                setSetup(null);
                setCode("");
                if (prompt === "restart") {
                  const result = await call("enroll");
                  setSetup({ id: result.mfa_factor.id, secret: result.secret });
                  setStage("setup");
                } else await loadAccount();
              }
              setPrompt("");
            })
          }
        >
          {busy ? t.waiting : t.confirmAction}
        </Button>
      </Dialog>
    </>
  );
}
