"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sb } from "@/lib/me/supabase";
import { useUser } from "@/lib/me/session";
import Mark from "@/components/Mark";

export default function SignIn() {
  const lang = useLang();
  const t = useT().me.signinPage;
  const params = useSearchParams();
  const router = useRouter();
  const user = useUser();
  const next = params.get("next") || lp(lang, "/me");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState<string | null>(params.get("error") ? t.error : null);

  useEffect(() => {
    if (user) router.replace(next);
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
            <button className="link-ink text-sm mt-4" onClick={() => setState("idle")}>
              {t.again}
            </button>
          </div>
        ) : (
          <div className="grid gap-5">
            <button onClick={google} className="btn w-full !py-3 bg-card">
              <GoogleG /> {t.google}
            </button>
            <p className="label text-ink-2 text-center flex items-center gap-3 before:flex-1 before:border-t before:rule after:flex-1 after:border-t after:rule">{t.or}</p>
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
