"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sb, sessionUid } from "@/lib/me/supabase";
import { notReady } from "@/lib/school-portal";

/** A student with their own account joins a class with the code from their teacher. */
export default function JoinClass() {
  const lang = useLang();
  const T = useT();
  const t = T.school.join;
  const L = (p: string) => lp(lang, p);
  const router = useRouter();
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [old, setOld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!ACCOUNTS_ON) return setUid(null);
    sessionUid().then(setUid);
    // a code may arrive in the link the teacher shares; across a sign-in it is carried in this tab's own storage, not in the address
    try {
      const c = new URLSearchParams(location.search).get("code") ?? sessionStorage.getItem("nl-class-code");
      if (c) setCode(c.toUpperCase().slice(0, 16));
    } catch {}
  }, []);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { data, error } = await sb().rpc("school_join_class", { p_code: code.trim(), p_name: name.trim() });
    setBusy(false);
    if (error) return setErr(notReady(error) ? T.school.portal.notReady : /not open/i.test(error.message) ? t.closed : /no class/i.test(error.message) ? t.bad : error.message);
    router.replace(`${L("/school/portal/class")}?id=${data}`);
  };

  return (
    <div className="mx-auto max-w-[620px] px-4 sm:px-6 pt-12">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {T.school.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none mt-2">{t.title}</h1>
      {uid === undefined ? (
        <p className="label text-ink-2 mt-6">{T.school.portal.loading}</p>
      ) : uid === null ? (
        <div className="mt-6">
          <p className="text-lg text-ink-2 leading-relaxed">{t.signInLede}</p>
          <Link
            href={`${L("/signin")}?next=${encodeURIComponent(L("/school/join"))}`}
            onClick={() => {
              try {
                if (code) sessionStorage.setItem("nl-class-code", code);
              } catch {}
            }}
            className="btn btn-solid mt-5"
          >
            {t.signIn}
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-5 text-lg text-ink-2 leading-relaxed">{t.lede}</p>
          <form onSubmit={join} className="specimen-label mt-7 p-5 sm:p-6 grid grid-cols-1 gap-5">
            <label className="field">
              <span>{t.code}</span>
              <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t.codePh} className="font-mono tracking-widest text-lg" autoCapitalize="characters" spellCheck={false} autoComplete="off" />
            </label>
            <label className="field">
              <span>{t.name}</span>
              <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
            </label>
            <label className="flex gap-3 items-start text-sm leading-relaxed">
              <input type="checkbox" required checked={old} onChange={(e) => setOld(e.target.checked)} className="mt-1 accent-[var(--moss)]" />
              {t.old}
            </label>
            {err && <p className="text-sm text-stamp">{err}</p>}
            <div>
              <button type="submit" disabled={busy || !old || code.trim().length < 8 || !name.trim()} className="btn btn-solid">
                {busy ? t.going : t.go}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
