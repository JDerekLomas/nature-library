"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { sb } from "@/lib/me/supabase";
import type { Profile } from "@/lib/me/session";
import MeShell, { MeHeading } from "./MeShell";

export default function Settings() {
  return <MeShell>{({ user, profile, reloadProfile }) => <Form email={user.email ?? ""} profile={profile} reload={reloadProfile} />}</MeShell>;
}

function Form({ email, profile, reload }: { email: string; profile: Profile | null; reload: () => Promise<void> }) {
  const lang = useLang();
  const t = useT().me;
  const s = t.settings;
  const [f, setF] = useState({ display_name: "", handle: "", bio: "", home_place: "", is_public: false });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile)
      setF({ display_name: profile.display_name ?? "", handle: profile.handle ?? "", bio: profile.bio ?? "", home_place: profile.home_place ?? "", is_public: profile.is_public });
  }, [profile]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const handle = f.handle.trim().toLowerCase();
    if (handle && !/^[a-z0-9_]{3,24}$/.test(handle)) return setMsg(s.bad);
    if (f.is_public && !handle) return setMsg(s.bad);
    setBusy(true);
    const { error } = await sb()
      .from("profiles")
      .update({ display_name: f.display_name || null, handle: handle || null, bio: f.bio || null, home_place: f.home_place || null, is_public: f.is_public })
      .eq("id", profile!.id);
    setBusy(false);
    if (error) return setMsg(error.code === "23505" ? s.taken : error.message);
    setMsg(s.saved);
    reload();
  };

  return (
    <div className="max-w-[620px]">
      <MeHeading title={s.title} lede={s.signedInAs(email)} />
      {!profile ? (
        <p className="label text-ink-2">{t.loading}</p>
      ) : (
        <form onSubmit={save} className="grid gap-5">
          <label className="field">
            <span>{s.name}</span>
            <input value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} maxLength={60} />
          </label>
          <label className="field">
            <span>{s.handle}</span>
            <input value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase() })} maxLength={24} autoCapitalize="none" spellCheck={false} />
            <small className="block text-xs text-ink-2 mt-1">{s.handleHint}</small>
          </label>
          <label className="field">
            <span>{s.bio}</span>
            <textarea rows={3} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={400} />
          </label>
          <label className="field">
            <span>{s.home}</span>
            <input value={f.home_place} onChange={(e) => setF({ ...f, home_place: e.target.value })} />
          </label>
          <label className="flex gap-3 items-start border rule bg-card p-4">
            <input type="checkbox" checked={f.is_public} onChange={(e) => setF({ ...f, is_public: e.target.checked })} className="mt-1.5 accent-[var(--moss)]" />
            <span>
              <span className="block">{s.public}</span>
              <span className="block text-sm text-ink-2 mt-1">{s.publicHint}</span>
              {profile.is_public && profile.handle && (
                <Link href={lp(lang, `/naturalist/${profile.handle}`)} className="link-ink text-sm mt-2 inline-block">
                  {s.view}
                </Link>
              )}
            </span>
          </label>
          {msg && <p className={`text-sm ${msg === s.saved ? "text-moss" : "text-stamp"}`}>{msg}</p>}
          <div className="flex gap-3 justify-between">
            <button type="submit" disabled={busy} className="btn btn-solid">
              {s.save}
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                await sb().auth.signOut();
                location.href = lp(lang, "/");
              }}
            >
              {t.signOut}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
