"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, enabledProviders, sb, sessionUid } from "@/lib/me/supabase";
import { isNativeApp } from "@/components/offline/AppBar";
import { useUser } from "@/lib/me/session";
import Mark from "@/components/Mark";

export default function SignIn() {
  const lang = useLang();
  const t = useT().me.signinPage;
  const params = useSearchParams();
  const router = useRouter();
  const user = useUser();
  // only ever back into the library: a link must not be able to send a signed-in reader to another site
  const asked = params.get("next");
  // (a path on this site: one leading slash, no backslashes, no control characters, which URL parsing would strip to make "//host")
  const next = asked && /^\/(?![/\\])[^\\\x00-\x1f]*$/.test(asked) ? asked : lp(lang, "/me");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState<string | null>(params.get("error") ? t.error : null);

  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  const [hasGoogle, setHasGoogle] = useState(false);
  useEffect(() => {
    // Google refuses to sign people in from inside an app's embedded browser, so the iPhone app offers email only
    if (isNativeApp()) return;
    enabledProviders().then((p) => setHasGoogle(!!p.google));
  }, []);

  // Google's own button, on this site: the Google window then says "The Nature Library", not the address of the
  // accounts service the old redirect passed through. Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID; without it the redirect is used.
  const gbtn = useRef<HTMLDivElement>(null);
  const sent = state === "sent";
  const [gis, setGis] = useState(false);
  useEffect(() => {
    if (!hasGoogle || !GOOGLE_CLIENT_ID || sent) return;
    let dead = false;
    (async () => {
      try {
        // Google is given the hash of a one-time value and the accounts service the value itself, so a stolen token cannot be replayed
        const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
        const hashed = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw))), (b) => b.toString(16).padStart(2, "0")).join("");
        await loadGis();
        if (dead || !gbtn.current) return;
        const g = (window as unknown as { google: Gsi }).google.accounts.id;
        g.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          use_fedcm_for_prompt: true,
          callback: async (res) => {
            const { error } = await sb().auth.signInWithIdToken({ provider: "google", token: res.credential, nonce: raw });
            if (error) setErr(error.message);
            else router.replace(next);
          },
        });
        g.renderButton(gbtn.current, { theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: Math.min(360, gbtn.current.offsetWidth || 320), locale: lang });
        setGis(true);
      } catch {
        setGis(false);
      }
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasGoogle, sent, lang]);

  // only a real session sends the reader onward: one this device merely remembers (token expired) must be able to sign in again
  useEffect(() => {
    if (user) sessionUid().then((id) => id && router.replace(next));
  }, [user, next, router]);

  const callback = () => `${location.origin}/api/auth/callback?next=${encodeURIComponent(next)}`;

  const google = async () => {
    const { error } = await sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback() } });
    if (error) setErr(error.message);
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setErr(null);
    const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: callback() } });
    if (error) {
      setErr(error.message);
      setState("idle");
    } else setState("sent");
  };
  // the code from the same email: for the app on a phone's home screen, where a link would open in the browser instead
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setErr(null);
    const { error } = await sb().auth.verifyOtp({ email, token: code.replace(/\D/g, ""), type: "email" });
    setChecking(false);
    // a wrong or expired code is the reader's to fix; a dropped connection is not, and must not be reported as one
    if (error) setErr(/fetch|network|load failed/i.test(error.message) ? error.message : t.badCode);
    else router.replace(next);
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 sm:px-6 py-14 sm:py-20 grid md:grid-cols-[1.1fr_1fr] gap-12 items-center">
      <div>
        <Mark size={72} className="text-moss" />
        <h1 className="font-display text-5xl sm:text-6xl leading-[0.95] mt-6">{t.title}</h1>
        <p className="text-lg text-ink-2 leading-relaxed mt-5 max-w-[52ch]">{t.lede}</p>
      </div>
      <div className="specimen-label p-6 sm:p-8">
        {!ACCOUNTS_ON ? (
          <p className="text-ink-2">{t.off}</p>
        ) : state === "sent" ? (
          <div>
            <p className="font-display text-2xl text-moss">✉</p>
            <p className="mt-2 leading-relaxed">{t.sent(email)}</p>
            <form onSubmit={verify} className="grid gap-3 mt-5 border-t rule pt-5">
              <label className="field">
                <span>{t.code}</span>
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9 ]{6,10}"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="font-mono tracking-[0.3em] text-lg"
                  placeholder="••••••••"
                />
              </label>
              <button type="submit" disabled={checking || code.replace(/\D/g, "").length < 6} className="btn btn-solid w-full !py-3">
                {checking ? t.sending : t.useCode}
              </button>
              <p className="text-xs text-ink-2 leading-relaxed">{t.codeHint}</p>
            </form>
            {err && <p className="text-sm text-stamp mt-3">{err}</p>}
            <button
              className="link-ink text-sm mt-4"
              onClick={() => {
                setState("idle");
                setCode("");
                setErr(null);
              }}
            >
              {t.again}
            </button>
          </div>
        ) : (
          <div className="grid gap-5">
            {hasGoogle && (
              <>
                <div ref={gbtn} className={gis ? "flex justify-center min-h-[44px]" : "hidden"} />
                {!gis && (
                  <button onClick={google} className="btn w-full !py-3 bg-card">
                    <GoogleG /> {t.google}
                  </button>
                )}
                <p className="label text-ink-2 text-center flex items-center gap-3 before:flex-1 before:border-t before:rule after:flex-1 after:border-t after:rule">{t.or}</p>
              </>
            )}
            <form onSubmit={send} className="grid gap-3">
              <label className="field">
                <span>{t.email}</span>
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button type="submit" disabled={state === "sending"} className="btn btn-solid w-full !py-3">
                {state === "sending" ? t.sending : t.send}
              </button>
            </form>
            {err && <p className="text-sm text-stamp">{err}</p>}
            <p className="text-xs text-ink-2 leading-relaxed border-t rule pt-4">{t.private}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

interface Gsi {
  accounts: {
    id: {
      initialize: (o: { client_id: string; nonce: string; use_fedcm_for_prompt: boolean; callback: (r: { credential: string }) => void }) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
}

function loadGis() {
  return new Promise<void>((res, rej) => {
    if ((window as unknown as { google?: Gsi }).google?.accounts?.id) return res();
    const src = "https://accounts.google.com/gsi/client";
    const had = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    const el = had ?? document.createElement("script");
    el.addEventListener("load", () => res());
    el.addEventListener("error", () => rej(new Error("gsi")));
    if (!had) {
      el.src = src;
      el.async = true;
      document.head.appendChild(el);
    }
  });
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
