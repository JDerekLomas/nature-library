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

  // filled in once per reader: a profile re-read in the background must not wipe what is being typed
  const pid = profile?.id;
  useEffect(() => {
    if (profile)
      setF({ display_name: profile.display_name ?? "", handle: profile.handle ?? "", bio: profile.bio ?? "", home_place: profile.home_place ?? "", is_public: profile.is_public });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);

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
      <p className="mt-10 text-sm">
        <Link href={lp(lang, "/about/privacy")} className="link-ink text-ink-2">
          {s.privacy} →
        </Link>
      </p>
      <DeleteAccount />
    </div>
  );
}

/** Leaving for good: the account and everything in the journal, removed by the reader themselves. */
function DeleteAccount() {
  const lang = useLang();
  const s = useT().me.settings;
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const c = sb();
      const { data } = await c.auth.getUser();
      const uid = data.user?.id;
      if (!uid) throw new Error(s.deleteNeedsSignal);
      // photographs first: they live in file storage, which the database's own clean-up does not reach
      for (;;) {
        const { data: files, error } = await c.storage.from("sightings").list(uid, { limit: 100 });
        if (error || !files?.length) break;
        const { error: e2 } = await c.storage.from("sightings").remove(files.map((f) => `${uid}/${f.name}`));
        if (e2) break;
      }
      const { error } = await c.rpc("delete_my_account");
      if (error) throw error;
      // nothing of the journal stays on this device either
      try {
        localStorage.removeItem("nl-user");
        localStorage.removeItem("nl-outing-draft");
        indexedDB.deleteDatabase("nature-library");
      } catch {}
      await c.auth.signOut().catch(() => {});
      location.href = lp(lang, "/");
    } catch (e) {
      setErr((e as Error).message || s.deleteFailed);
      setBusy(false);
    }
  };
  return (
    <section className="mt-6 border-t rule pt-6">
      <h2 className="label text-ink-2">{s.deleteTitle}</h2>
      {!open ? (
        <button type="button" className="link-ink text-sm text-stamp mt-3" onClick={() => setOpen(true)}>
          {s.deleteOpen}
        </button>
      ) : (
        <div className="mt-3 grid gap-3 border border-stamp/60 bg-card p-4">
          <p className="text-sm leading-relaxed">{s.deleteWarn}</p>
          <label className="field">
            <span>{s.deleteType(s.deleteWord)}</span>
            <input value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
          </label>
          {err && <p className="text-sm text-stamp">{err}</p>}
          <div className="flex gap-3">
            <button type="button" className="btn !border-stamp text-stamp hover:!bg-stamp hover:!text-paper" disabled={busy || word.trim().toUpperCase() !== s.deleteWord} onClick={go}>
              {busy ? s.deleting : s.deleteGo}
            </button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              {s.deleteCancel}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
