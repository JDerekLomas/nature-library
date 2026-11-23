"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sb, sessionUid } from "@/lib/me/supabase";
import { coarse, loadOverview, notReady, type Institution, type Overview, type SchoolClass } from "@/lib/school-portal";
import PlaceField, { type Spot } from "@/components/near/PlaceField";

const KINDS = ["school", "home", "club", "museum", "park", "other"] as const;

/** The teacher's desk: their institution, its classes, and the way in to each class journal. */
export default function Portal({ grades }: { grades: { id: string; label: string; lessons: number }[] }) {
  const lang = useLang();
  const T = useT();
  const t = T.school.portal;
  const L = (p: string) => lp(lang, p);
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [data, setData] = useState<Overview | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "not-ready" | "error">("loading");

  const load = useCallback(async () => {
    if (!ACCOUNTS_ON) return setState("not-ready");
    const id = await sessionUid();
    setUid(id);
    if (!id) return;
    try {
      setData(await loadOverview());
      setState("ok");
    } catch (e) {
      setState(notReady(e as { code?: string; message?: string }) ? "not-ready" : "error");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // (a function, not a component: a component declared here would be a new type on every render and remount the forms inside it)
  const frame = (children: React.ReactNode) => (
    <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {T.school.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5.5vw,4.2rem)] leading-none mt-2 mb-8">{t.title}</h1>
      {children}
    </div>
  );

  if (state === "not-ready")
    return frame(
      <>
        <p className="text-lg text-ink-2 max-w-[60ch]">{t.notReady}</p>
        <Link href={L("/school#years")} className="btn mt-5">
          {T.school.browse}
        </Link>
      </>
    );
  if (uid === undefined) return frame(<p className="label text-ink-2">{t.loading}</p>);
  if (uid === null)
    return frame(
      <>
        <p className="text-lg max-w-[60ch]">{t.signInLede}</p>
        <Link href={`${L("/signin")}?next=${encodeURIComponent(L("/school/portal"))}`} className="btn btn-solid mt-5">
          {t.signIn}
        </Link>
      </>
    );
  if (state === "error")
    return frame(
      <>
        <p className="text-stamp">
          {t.loadError}{" "}
          <button className="underline" onClick={load}>
            {t.retry}
          </button>
        </p>
      </>
    );
  if (!data) return frame(<p className="label text-ink-2">{t.loading}</p>);

  const staffed = new Set(data.institutions.map((i) => i.id));
  const joined = data.classes.filter((c) => !staffed.has(c.institution_id));
  const lessonsIn = (g: string) => grades.find((x) => x.id === g)?.lessons ?? 0;
  const gradeLabel = (g: string) => grades.find((x) => x.id === g)?.label ?? g;

  const classRow = (c: SchoolClass) => (
    <li key={c.id} className="border-b rule">
      <Link href={`${L("/school/portal/class")}?id=${c.id}`} className="grid sm:grid-cols-[1fr_auto_auto] gap-x-6 gap-y-1 py-3.5 items-baseline hover:bg-paper-2 -mx-3 px-3 group">
        <span>
          <span className="font-display text-xl group-hover:text-moss">{c.name}</span>
          <span className="text-sm text-ink-2">
            {" "}
            · {gradeLabel(c.grade)}
            {c.year ? ` · ${c.year}` : ""}
            {c.teacher_id === uid ? ` · ${t.yours}` : ""}
            {c.archived ? " · ⌂" : ""}
          </span>
        </span>
        <span className="label text-ink-2">{t.species(data.species[c.id] ?? 0)}</span>
        <span className="label text-ink-2">{t.taught(data.taught[c.id] ?? 0, lessonsIn(c.grade))}</span>
      </Link>
    </li>
  );

  return frame(
    <>
      {data.institutions.map((inst) => (
        <InstitutionCard key={inst.id} inst={inst} staffCode={data.staffCodes[inst.id]} uid={uid} classes={data.classes.filter((c) => c.institution_id === inst.id)} grades={grades} classRow={classRow} onChanged={load} />
      ))}

      {joined.length > 0 && (
        <section className="mb-12">
          <h2 className="font-display text-2xl border-b border-ink pb-2">{t.memberOf}</h2>
          <ul>
            {joined.map(classRow)}
          </ul>
        </section>
      )}

      {data.institutions.length === 0 && <Start onDone={load} hasClasses={joined.length > 0} />}
      {data.institutions.length > 0 && <JoinStaff onDone={load} compact />}
    </>
  );
}

function InstitutionCard({
  inst, staffCode, uid, classes, grades, classRow, onChanged,
}: {
  inst: Institution; staffCode?: string; uid: string; classes: SchoolClass[]; grades: { id: string; label: string; lessons: number }[];
  classRow: (c: SchoolClass) => React.ReactNode; onChanged: () => void;
}) {
  const T = useT();
  const t = T.school.portal;
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", grade: "3", year: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const owner = inst.owner_id === uid;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await sb().from("school_classes").insert({ institution_id: inst.id, name: f.name.trim(), grade: f.grade, year: f.year.trim() || null });
    setBusy(false);
    if (error) return setErr(error.message);
    setF({ name: "", grade: f.grade, year: f.year });
    setAdding(false);
    onChanged();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(staffCode ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  const leave = async () => {
    const c = sb();
    const { error } = owner
      ? confirm(t.confirmDeleteInst)
        ? await c.from("school_institutions").delete().eq("id", inst.id)
        : { error: null }
      : await c.from("school_staff").delete().eq("institution_id", inst.id).eq("user_id", uid);
    if (error) return setErr(error.message);
    onChanged();
  };

  return (
    <section className="mb-12">
      <div className="specimen-label p-5 sm:p-6">
        <p className="label text-ink-2">
          {t.institution} · {t.kinds[inst.kind] ?? inst.kind}
          {inst.place ? ` · ${inst.place}` : ""}
        </p>
        <h2 className="font-display text-3xl sm:text-4xl leading-tight mt-1">{inst.name}</h2>
        {staffCode && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="label text-ink-2">{t.staffCodeIs}</span>
              <code className="font-mono text-lg tracking-widest select-all">{staffCode}</code>
              <button type="button" className="text-sm underline" onClick={copy}>
                {copied ? t.copied : t.copy}
              </button>
              <button
                type="button"
                className="text-sm underline text-ink-2"
                onClick={async () => {
                  const { error } = await sb().rpc("school_new_staff_code", { p_institution: inst.id });
                  if (error) return setErr(error.message);
                  onChanged();
                }}
              >
                {t.newStaffCode}
              </button>
            </div>
            <p className="text-sm text-ink-2 mt-1 max-w-[60ch]">{t.staffCodeHint}</p>
          </>
        )}
      </div>

      <div className="flex items-baseline justify-between border-b border-ink pb-2 mt-8">
        <h3 className="font-display text-2xl">{t.classes}</h3>
        {!adding && (
          <button className="btn btn-solid" onClick={() => setAdding(true)}>
            + {t.newClass}
          </button>
        )}
      </div>
      {adding && (
        <form onSubmit={add} className="mt-4 border border-ink/70 bg-card/60 p-4 sm:p-5 grid sm:grid-cols-[2fr_1fr_1fr_auto] gap-4 items-end">
          <label className="field">
            <span>{t.className}</span>
            <input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t.classNamePh} autoFocus />
          </label>
          <label className="field">
            <span>{t.grade}</span>
            <select value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })}>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.year}</span>
            <input maxLength={20} value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} placeholder={t.yearPh} />
          </label>
          <button type="submit" disabled={busy || !f.name.trim()} className="btn btn-solid">
            {t.addClass}
          </button>
        </form>
      )}
      {err && <p className="text-sm text-stamp mt-2">{err}</p>}
      {!classes.length ? <p className="text-ink-2 mt-4">{t.noClasses}</p> : <ul>{classes.map(classRow)}</ul>}
      <p className="mt-4">
        <button type="button" className="text-sm link-ink text-ink-2 hover:text-stamp" onClick={leave}>
          {owner ? t.deleteInst : t.leave}
        </button>
      </p>
    </section>
  );
}

function Start({ onDone, hasClasses }: { onDone: () => void; hasClasses: boolean }) {
  const lang = useLang();
  const t = useT().school.portal;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>("school");
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<Spot | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const lat = geo ? coarse(geo.lat) : null;
    const lon = geo ? coarse(geo.lon) : null;
    const { error } = await sb().from("school_institutions").insert({ name: name.trim(), kind, place: place.trim() || null, lat, lon, country: country && /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : null });
    setBusy(false);
    if (error) return setErr(error.message);
    // the lessons' "around your school" lists start from here
    if (lat != null && lon != null) {
      try {
        localStorage.setItem("nl-near-place", JSON.stringify({ label: place.trim(), lat, lon, radius: 10 }));
      } catch {}
    }
    onDone();
  };

  return (
    <div className="grid lg:grid-cols-[1.3fr_1fr] gap-10">
      <section>
        <h2 className="font-display text-3xl">{t.startTitle}</h2>
        <p className="mt-2 text-ink-2 leading-relaxed max-w-[60ch]">{t.startLede}</p>
        <form onSubmit={register} className="mt-6 border border-ink/70 bg-card/60 p-5 sm:p-6 grid grid-cols-1 gap-5">
          <label className="field">
            <span>{t.instName}</span>
            <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.instNamePh} />
          </label>
          <div className="field">
            <span>{t.kind}</span>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {t.kinds[k]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <PlaceField label={t.place} place={place} geo={geo} onPlace={setPlace} onGeo={setGeo} onHit={(h) => setCountry(h.country ?? null)} />
            <p className="text-xs text-ink-2 mt-1.5 leading-relaxed">{t.placeHint}</p>
          </div>
          {err && <p className="text-sm text-stamp">{err}</p>}
          <div>
            <button type="submit" disabled={busy || name.trim().length < 2} className="btn btn-solid">
              {busy ? t.creating : t.create}
            </button>
          </div>
        </form>
      </section>
      <div className="grid gap-10 content-start">
        <JoinStaff onDone={onDone} />
        {!hasClasses && (
          <section>
            <h2 className="font-display text-2xl">{t.student}</h2>
            <p className="mt-2 text-ink-2 leading-relaxed">{t.studentLede}</p>
            <Link href={lp(lang, "/school/join")} className="link-ink mt-3 inline-block">
              {t.studentGo}
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}

function JoinStaff({ onDone, compact = false }: { onDone: () => void; compact?: boolean }) {
  const t = useT().school.portal;
  const [open, setOpen] = useState(!compact);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await sb().rpc("school_join_staff", { p_code: code.trim(), p_name: name.trim() || null });
    setBusy(false);
    if (error) return setErr(error.message);
    setCode("");
    onDone();
  };
  if (!open)
    return (
      <button type="button" className="text-sm link-ink text-ink-2" onClick={() => setOpen(true)}>
        {t.orJoinStaff} →
      </button>
    );
  return (
    <section>
      <h2 className="font-display text-2xl">{t.orJoinStaff}</h2>
      <form onSubmit={join} className="mt-4 grid grid-cols-1 gap-4 max-w-[420px]">
        <label className="field">
          <span>{t.staffCode}</span>
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXXX-XXXXX" className="font-mono uppercase tracking-widest" autoCapitalize="characters" spellCheck={false} />
        </label>
        <label className="field">
          <span>{t.yourName}</span>
          <input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {err && <p className="text-sm text-stamp">{err}</p>}
        <div>
          <button type="submit" disabled={busy || code.trim().length < 8} className="btn">
            {busy ? t.joining : t.join}
          </button>
        </div>
      </form>
    </section>
  );
}
