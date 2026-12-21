"use client";

import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { useRouter } from "next/navigation";
import { currentAccountDestination, selfAddCapabilityAction } from "@/app/(app)/self-actions";
import { isSupabaseBrowserConfigured, supabaseBrowser } from "@/lib/supabase/client";
import { useData } from "@/ui/data/DataProvider";
import { track } from "@/ui/tracking/tracker";
import { SignIn, SignUp } from "@clerk/nextjs";
import { useClerkBrowserSession } from "./PlotssAuthProvider";

const OPEN_EVENT = "plotss:auth";
export const openAuth = () => window.dispatchEvent(new Event(OPEN_EVENT));

export function LoginTrigger({ children, className }: { children: React.ReactNode; className?: string }) {
  return <button type="button" onClick={openAuth} className={className}>{children}</button>;
}

type Step = "choose" | "role";
const ROLES = [
  { id: "buyer", title: "Buyer", text: "Find and compare verified land" },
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
    const open = () => router.push("/login");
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
  const live = isSupabaseBrowserConfigured;
  const hydrated = useHydrated();

  // Focus management refs — used only in popup (non-inline) mode.
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (inline) return; // the full-page version has no pop-up behaviour; the global pop-up handles Google returns
    const on = () => {
      // Capture the element that triggered the modal so we can return focus when it closes.
      previousFocusRef.current = document.activeElement as HTMLElement;
      setOpen(true); setStep("choose"); setErr(""); track('auth_open');
    };
    window.addEventListener(OPEN_EVENT, on);
    // e.g. redirected from a protected page with /?login=1
    if (new URLSearchParams(location.search).get('login') === '1') on();
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, [inline]);

  // Focus management: move focus into dialog on open, restore on close.
  useEffect(() => {
    if (open && !inline && dialogRef.current) {
      const el = dialogRef.current.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      el?.focus();
    } else if (!open && previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open, inline]);

  if (!open) return null;

  const done = async (demoDashboard?: string) => {
    track('auth_success', undefined, { method: live ? 'live' : 'demo' });
    if (!inline) setOpen(false);
    if (demoDashboard) {
      window.location.assign(demoDashboard);
      return;
    }
    if (live) {
      const destination = await currentAccountDestination();
      if (inline || destination === "/admin" || destination === "/onboarding") {
        window.location.assign(destination);
        return;
      }
    }
    router.refresh();
  };

  async function guard(fn: () => Promise<void>) {
    setBusy(true); setErr(""); setNotice("");
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong"); }
    setBusy(false);
  }

  const google = () => guard(async () => {
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=/onboarding` },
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
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/reset-password` });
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
    const sb = supabaseBrowser();
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName.trim(), phone: `+91${digits}` }, emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding` } });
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

  const headline = step === "role" ? "How will you use PLOTSS?" : inline ? (mode === "login" ? "Welcome back" : "Create your free account") : "Sign in or create account";
  const POINTS = [
    ["Verified owner contacts", "Names and numbers unlock the moment you sign in."],
    ["New matches", "See listings that fit your saved requirement."],
    ["Site visits", "Request a time and track the confirmation."],
  ];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !inline) setOpen(false);
  };

  const shell = inline ? "" : "fixed inset-0 z-50 grid place-items-center bg-graphite/70 p-3";
  return (
    <div
      className={shell}
      {...(inline ? {} : {
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": "auth-dialog-title",
        onClick: () => setOpen(false),
      })}
    >
      <div
        ref={dialogRef}
        className={`grid w-full max-w-4xl overflow-hidden rounded-lg md:grid-cols-[1.05fr_1fr] ${inline ? "mx-auto border border-line bg-white shadow-sm" : "bg-ivory"}`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <aside className="paint-graphite hidden flex-col justify-between p-8 text-ivory md:flex">
          <div>
            <div className="font-display text-2xl">PLOTSS</div>
            <h3 className="mt-10 text-3xl leading-tight" style={{ color: "var(--c-ivory)" }}>
              Land for Ghaziabad, Noida &amp; New Delhi. <span className="text-signal">Free to join.</span>
            </h3>
            <ul className="mt-8 space-y-3">
              {POINTS.map(([t, d]) => (
                <li key={t} className="rounded-md border border-ivory/15 bg-ivory/5 p-3">
                  <div className="text-sm font-semibold">{t}</div>
                  <div className="text-xs opacity-70">{d}</div>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs opacity-50">Sign in with Google, or your email and password.</p>
        </aside>

        <section className="relative p-6 sm:p-8">
          {!inline && <button aria-label="Close" onClick={() => setOpen(false)} className="absolute right-4 top-4 text-stone">✕</button>}
          {inline
            ? <h1 id="auth-dialog-title" className="pr-6 text-2xl">{headline}</h1>
            : <h4 id="auth-dialog-title" className="pr-6 text-2xl">{headline}</h4>}
          <p className="mt-1 text-sm text-stone">
            {step === "role" ? "Pick one — you can change it later from your dashboard." : "One step. Your details are never shared without consent."}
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
              {live && (
                <button disabled={busy || !hydrated} onClick={google} className="hairline w-full rounded-md bg-white px-4 py-3 font-medium">
                  Continue with Google
                </button>
              )}
              {live && <div className="flex items-center gap-3 text-xs text-stone"><span className="h-px flex-1 bg-line" />or {mode === "login" ? "login" : "register"} with email<span className="h-px flex-1 bg-line" /></div>}
              {live ? (
                <fieldset disabled={!hydrated} className="min-w-0 space-y-2">
                  {mode === "register" && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-stone">Full name</label>
                        <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" className="hairline mt-1 w-full rounded-md bg-white px-3 py-2.5" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-stone">Mobile number</label>
                        <div className="mt-1 flex gap-2">
                          <span className="hairline rounded-md bg-white px-3 py-2.5 num">+91</span>
                          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="numeric" placeholder="10-digit number" className="hairline w-full rounded-md bg-white px-3 py-2.5 num" />
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-stone">Email address</label>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" className="hairline mt-1 w-full rounded-md bg-white px-3 py-2.5" />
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
                          <label className="block text-xs font-semibold uppercase tracking-wide text-stone">Password</label>
                          {mode === "login" && (
                            <button type="button" disabled={busy} onClick={() => { setForgotMode(true); setErr(""); setNotice(""); }} className="text-xs font-semibold text-clay underline">Forgot password?</button>
                          )}
                        </div>
                        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "register" ? "Minimum 6 characters" : "Your password"} className="hairline mt-1 w-full rounded-md bg-white px-3 py-2.5" />
                      </div>
                      {mode === "register" && (
                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wide text-stone">Confirm password</label>
                          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter your password" className="hairline mt-1 w-full rounded-md bg-white px-3 py-2.5" />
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
    </div>
  );
}
