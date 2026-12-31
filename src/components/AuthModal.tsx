"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { authCallbackUrl } from "@/lib/site-origin";
import { currentAccountDestination, selfAddCapabilityAction } from "@/app/(app)/self-actions";
import { isSupabaseBrowserConfigured, supabaseBrowser } from "@/lib/supabase/client";
import { useData } from "@/ui/data/DataProvider";
import { track } from "@/ui/tracking/tracker";
import { SignIn, SignUp } from "@clerk/nextjs";
import { useClerkBrowserSession } from "./ClerkBrowserSession";
import { MarketDialog } from "@/ui/components/MarketDialog";

const OPEN_EVENT = "plotss:auth";
const googleEnabled = process.env.NEXT_PUBLIC_PLOTSS_GOOGLE_SIGN_IN === "1";
export const openAuth = () => window.dispatchEvent(new Event(OPEN_EVENT));
export const openEnquiryAuth = (holdDraft: () => Promise<boolean>) =>
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: holdDraft }));
const continueWithoutDraft = () => window.confirm('This sign-in leaves the page and clears this draft. Continue to sign in?');

export function LoginTrigger({ children, className }: { children: React.ReactNode; className?: string }) {
  return <button type="button" onClick={openAuth} className={className}>{children}</button>;
}

type Step = "choose" | "role";
const ROLES = [
  { id: "buyer", title: "Buyer", text: "Find and compare properties" },
  { id: "seller", title: "Seller", text: "List your own land" },
  { id: "broker", title: "Broker", text: "Manage many listings & leads" },
] as const;

/** `inline` renders the same sign-in flow as a full page (/login, /register) instead of a pop-up. */
export function AuthModal({ inline }: { inline?: "login" | "register" } = {}) {
  const clerk = useClerkBrowserSession();
  return clerk ? <ClerkAuthEntry inline={inline} /> : <SupabaseAuthModal inline={inline} />;
}

function ClerkAuthEntry({ inline }: { inline?: "login" | "register" }) {
  const router = useRouter();
  useEffect(() => {
    if (inline) return;
    const open = (event?: Event) => {
      if (event instanceof CustomEvent && event.detail && !continueWithoutDraft()) return;
      router.push("/login");
    };
    window.addEventListener(OPEN_EVENT, open);
    if (new URLSearchParams(location.search).get("login") === "1") open();
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, [inline, router]);
  if (!inline) return null;
  const appearance = { variables: { colorPrimary: "var(--c-clay)", colorText: "var(--c-graphite)" } };
  return <div className="mx-auto flex max-w-lg justify-center">
    {inline === "register"
      ? <SignUp routing="hash" signInUrl="/login" forceRedirectUrl="/auth/account" appearance={appearance} />
      : <SignIn routing="hash" signUpUrl="/register" forceRedirectUrl="/auth/account" appearance={appearance} />}
  </div>;
}

function SupabaseAuthModal({ inline }: { inline?: "login" | "register" }) {
  const formId = useId();
  const router = useRouter();
  const { features } = useData();
  const [open, setOpen] = useState(Boolean(inline));
  const [mode, setMode] = useState<"login" | "register">(inline ?? "login");
  const [intended, setIntended] = useState<string>("buyer");
  const [step, setStep] = useState<Step>("choose");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const enquiry = useRef<(() => Promise<boolean>) | null>(null);
  const returningToDraft = useRef(false);
  const live = isSupabaseBrowserConfigured;
  const hydrated = useHydrated();

  useEffect(() => {
    if (inline) return; // the full-page version has no pop-up behaviour; the global pop-up handles Google returns
    const on = (event?: Event) => {
      enquiry.current = event instanceof CustomEvent && typeof event.detail === 'function' ? event.detail : null;
      setOpen(true); setStep("choose"); setErr(""); track('auth_open');
    };
    window.addEventListener(OPEN_EVENT, on);
    // e.g. redirected from a protected page with /?login=1
    if (new URLSearchParams(location.search).get('login') === '1') on();
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, [inline]);

  if (!open) return null;

  const dismiss = () => {
    if (returningToDraft.current) return;
    enquiry.current = null; setOpen(false);
  };
  const done = async (demoDashboard?: string) => {
    track('auth_success', undefined, { method: live ? 'live' : 'demo' });
    if (demoDashboard) {
      if (!inline) dismiss();
      window.location.assign(demoDashboard);
      return;
    }
    if (live) {
      const destination = await currentAccountDestination();
      const admin = destination === '/admin' || destination.startsWith('/admin/');
      if (enquiry.current) {
        const saved = !admin && await enquiry.current().catch(() => false);
        if (!saved && !continueWithoutDraft()) { dismiss(); return; }
        if (saved && destination !== '/onboarding' && !inline) {
          // The authenticated layout remounts the marketplace. Keep the form covered until that document can recover the draft.
          returningToDraft.current = true;
          window.location.reload();
          return;
        }
      }
      if (inline || admin || destination === "/onboarding") {
        if (!inline) dismiss();
        window.location.assign(destination);
        return;
      }
    }
    if (!inline) dismiss();
    router.refresh();
  };

  async function guard(fn: () => Promise<void>) {
    setBusy(true); setErr(""); setNotice("");
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong"); }
    if (!returningToDraft.current) setBusy(false);
  }

  const google = () => guard(async () => {
    if (enquiry.current && !continueWithoutDraft()) return;
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authCallbackUrl(location.origin, "/onboarding") },
    });
    if (error) throw error;
  });

  const emailLogin = () => guard(async () => {
    if (!email || !password) throw new Error("Enter your email and password");
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    if (error) throw error;
    await done();
  });

  const forgotPassword = () => guard(async () => {
    if (!email) throw new Error("Enter your email address to receive a reset link");
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, { redirectTo: authCallbackUrl(location.origin, "/reset-password") });
    if (error) throw error;
    setNotice("Password reset link sent — check your email.");
    setForgotMode(false);
  });

  const emailRegister = () => guard(async () => {
    if (!fullName.trim()) throw new Error("Enter your full name");
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) throw new Error("Enter a valid 10-digit mobile number");
    if (!email) throw new Error("Enter your email");
    if (password.length < 6) throw new Error("Password must be at least 6 characters");
    if (password !== confirmPassword) throw new Error("Passwords do not match");
    if (enquiry.current && !continueWithoutDraft()) return;
    const sb = supabaseBrowser();
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName.trim(), phone: `+91${digits}` }, emailRedirectTo: authCallbackUrl(location.origin, "/onboarding") } });
    if (error) throw error;
    if (!data.session) {
      // Email confirmation required — show notice WITHOUT switching mode (switchMode clears notice).
      setNotice("Almost done! Check your email and click the confirmation link, then come back to sign in.");
      return;
    }
    if (intended === "seller") {
      const result = await selfAddCapabilityAction("can_sell");
      if (!result.ok) throw new Error(result.error);
    }
    await done();
  });

  const pickRole = (role: string) => guard(async () => {
    if (live) return;
    const response = await fetch("/api/dev-login", { method: "POST", body: JSON.stringify({ role, name: "Demo " + role }) });
    if (!response.ok) throw new Error("Could not start a demo session.");
    await done(`/dashboard/${role}`);
  });

  const switchMode = (m: "login" | "register") => {
    if (m === mode) return;
    setMode(m); setStep("choose"); setErr(""); setForgotMode(false);
    if (inline) router.replace(`/${m}`);
  };

  const headline = step === "role" ? "How will you use PLOTSS?" : inline ? (mode === "login" ? "Sign in to Plotss" : "Create your Plotss account") : "Sign in or create account";
  const POINTS = [
    ["Saved requirements", "Return to the places, space and budget you entered."],
    ["Listing questions", "Ask the lister about missing facts before sharing contact details."],
    ["Visits", "Request a time and track the response."],
  ];
  const panel = (
      <div
        className={`grid w-full max-w-4xl rounded-md bg-white md:grid-cols-[0.85fr_1.15fr] ${inline ? "mx-auto overflow-hidden border border-line" : ""}`}
      >
        <aside className="hidden flex-col border-r border-line bg-ivory p-7 text-graphite md:flex">
          <div>
            <p className="font-display text-2xl font-extrabold">Your property workspace</p>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {POINTS.map(([t, d]) => (
                <li key={t} className="py-3">
                  <div className="text-sm font-semibold">{t}</div>
                  <div className="text-sm text-stone">{d}</div>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="relative p-5 sm:p-8">
          {!inline && <button aria-label="Close" onClick={dismiss} className="market-icon absolute right-2 top-2">✕</button>}
          {inline
            ? <h1 id="auth-dialog-title" className="pr-6 text-2xl">{headline}</h1>
            : <h4 id="auth-dialog-title" className="pr-6 text-2xl">{headline}</h4>}
          <p className="mt-1 text-sm text-stone">
            {step === "role" ? "Choose how to start. You can change this from your dashboard." : "Save listings, ask about a property, or manage your visits."}
          </p>

          {inline && step === "choose" && (
            <div role="tablist" aria-label="Sign in or register" className="mt-5 grid grid-cols-2 gap-1 rounded-md border border-line bg-sand p-1 text-sm font-semibold">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchMode(m)}
                  className={`rounded-sm py-2 transition-colors ${mode === m ? "paint-graphite text-ivory" : "text-stone hover:text-graphite"}`}
                >
                  {m === "login" ? "Login" : "Register"}
                </button>
              ))}
            </div>
          )}

          {step === "choose" && (
            <div className="mt-6 space-y-3">
              {mode === "register" && (
                <fieldset className="pb-2">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-stone">I want to</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {ROLES.filter((r) => r.id !== "broker" || features.brokers).map((r) => (
                      <label key={r.id} className={`cursor-pointer rounded-md border p-3 text-sm ${intended === r.id ? "border-clay bg-white" : "border-line bg-white/60"}`}>
                        <input type="radio" name="intended-role" value={r.id} checked={intended === r.id} onChange={() => setIntended(r.id)} className="sr-only" />
                        <span className="block font-semibold">{r.id === "buyer" ? "Buy land" : r.id === "seller" ? "Sell my land" : "List as a broker"}</span>
                        <span className="block text-xs text-stone">{r.text}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {live && googleEnabled && (
                <button disabled={busy || !hydrated} onClick={google} className="hairline w-full rounded-md bg-white px-4 py-3 font-medium">
                  Continue with Google
                </button>
              )}
              {live && googleEnabled && <div className="flex items-center gap-3 text-xs text-stone"><span className="h-px flex-1 bg-line" />or {mode === "login" ? "login" : "register"} with email<span className="h-px flex-1 bg-line" /></div>}
              {live ? (
                <fieldset disabled={!hydrated} className="min-w-0 space-y-2">
                  {mode === "register" && (
                    <>
                      <div>
                        <label className="market-label" htmlFor={`${formId}-name`}>Full name</label>
                        <input id={`${formId}-name`} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" className="market-field" />
                      </div>
                      <div>
                        <label className="market-label" htmlFor={`${formId}-phone`}>Mobile number</label>
                        <div className="mt-1 flex gap-2">
                          <span className="hairline rounded-md bg-white px-3 py-2.5 num">+91</span>
                          <input id={`${formId}-phone`} autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" placeholder="10-digit number" className="market-field mt-0" />
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="market-label" htmlFor={`${formId}-email`}>Email address</label>
                    <input id={`${formId}-email`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" className="market-field" />
                  </div>
                  {mode === "login" && forgotMode ? (
                    <>
                      <p className="text-sm text-stone">Enter your email address and we&apos;ll send you a reset link.</p>
                      <button disabled={busy} onClick={forgotPassword} className="paint-graphite w-full rounded-md px-4 py-2.5 font-medium text-ivory">
                        Send reset link
                      </button>
                      <button type="button" onClick={() => { setForgotMode(false); setErr(""); }} className="w-full text-center text-xs text-stone underline">
                        Back to login
                      </button>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="market-label" htmlFor={`${formId}-password`}>Password</label>
                          {mode === "login" && (
                            <button type="button" disabled={busy} onClick={() => { setForgotMode(true); setErr(""); setNotice(""); }} className="text-xs font-semibold text-clay underline">Forgot password?</button>
                          )}
                        </div>
                        <input id={`${formId}-password`} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "register" ? "Minimum 6 characters" : "Your password"} className="market-field" />
                      </div>
                      {mode === "register" && (
                        <div>
                          <label className="market-label" htmlFor={`${formId}-confirm`}>Confirm password</label>
                          <input id={`${formId}-confirm`} type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter your password" className="market-field" />
                        </div>
                      )}
                      <button disabled={busy} onClick={mode === "login" ? emailLogin : emailRegister} className="paint-graphite w-full rounded-md px-4 py-2.5 font-medium text-ivory">
                        {mode === "login" ? "Login" : "Create account"}
                      </button>
                    </>
                  )}
                </fieldset>
              ) : (
                <p className="text-xs text-stone">Demo mode: Supabase Auth is not connected. Use the role buttons below to continue.</p>
              )}
            </div>
          )}

          {!live && step === "choose" && (
            <div className="mt-6 grid gap-3">
              {ROLES.filter((r) => r.id !== 'broker' || features.brokers).map((r) => (
                <button key={r.id} disabled={busy || !hydrated} onClick={() => pickRole(r.id)}
                  className="hairline rounded-lg bg-white p-4 text-left transition-colors hover:border-clay">
                  <div className="font-display text-lg">{r.title}</div>
                  <div className="text-sm text-stone">{r.text}</div>
                </button>
              ))}
            </div>
          )}

          {step === "role" && (
            <div className="mt-6 grid gap-3">
              {ROLES.filter((r) => r.id !== 'broker' || features.brokers).map((r) => (
                <button key={r.id} disabled={busy} onClick={() => pickRole(r.id)}
                  className="hairline rounded-lg bg-white p-4 text-left transition-colors hover:border-clay">
                  <div className="font-display text-lg">{r.title}</div>
                  <div className="text-sm text-stone">{r.text}</div>
                </button>
              ))}
            </div>
          )}

          {notice && <p className="mt-4 text-sm text-moss" role="status">{notice}</p>}
          {err && <p className="mt-4 text-sm text-clay" role="alert">{err}</p>}
        </section>
      </div>
  );
  if (inline) return panel;
  return <MarketDialog title={headline} onDismiss={dismiss}
    className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto">{panel}</MarketDialog>;
}
