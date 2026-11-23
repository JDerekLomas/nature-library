"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { sb, sessionUid } from "@/lib/me/supabase";
import { localNow } from "@/lib/me/actions";
import type { TaxonHit } from "@/lib/me/taxa";
import { GROUPS } from "@/lib/me/naturalist";
import type { NearGroup } from "@/lib/near";
import { allRows, csv, notReady, obsKey, type Institution, type Member, type Obs, type SchoolClass, type Taught } from "@/lib/school-portal";
import type { GradeOutline } from "@/lib/school";
import TaxonPicker from "@/components/me/TaxonPicker";
import LifeNear from "@/components/near/LifeNear";

type Tab = "journal" | "species" | "lessons" | "people";
interface Place { institution: string; place: string | null; lat: number | null; lon: number | null }
type Taxon = Pick<TaxonHit, "inat_id" | "sci" | "common" | "grp" | "img"> | { inat_id: null; sci: string; common: null; grp: "other"; img: null };

// what a class of each age mostly meets on school grounds
const NEAR_FOR: Record<string, NearGroup[]> = {
  young: ["birds", "plants", "trees", "insects", "butterflies"],
  older: ["birds", "plants", "trees", "insects", "butterflies", "arachnids", "mammals", "fungi", "amphibians", "reptiles"],
};

/** One class: its journal, the species it has found, the lessons it has done, and (for the teacher) its pupils. */
export default function ClassDesk({ outlines }: { outlines: GradeOutline[] }) {
  const lang = useLang();
  const T = useT();
  const t = T.school.cls;
  const L = (p: string) => lp(lang, p);
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [cls, setCls] = useState<SchoolClass | null | undefined>(undefined);
  const [inst, setInst] = useState<Institution | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [obs, setObs] = useState<Obs[]>([]);
  const [taught, setTaught] = useState<Taught[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [tab, setTab] = useState<Tab>("journal");
  const [err, setErr] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState<string | null>(null);

  const seq = useRef(0); // a slower answer for a class no longer on screen is dropped
  const load = useCallback(async () => {
    const at = ++seq.current;
    setFailed(false);
    const me = await sessionUid();
    if (at !== seq.current) return;
    setUid(me);
    if (!me || !id) return setCls(null);
    const c = sb();
    try {
      const k = await c.from("school_classes").select("*").eq("id", id).maybeSingle();
      if (k.error) throw k.error;
      const klass = k.data as SchoolClass | null;
      if (at !== seq.current) return;
      if (!klass) return setCls(null);
      const [i, p, ta, m, kc, o] = await Promise.all([
        c.from("school_institutions").select("*").eq("id", klass.institution_id).maybeSingle(),
        c.rpc("school_class_place", { p_class: id }),
        c.from("school_lessons_taught").select("*").eq("class_id", id),
        c.from("school_members").select("*").eq("class_id", id).order("joined_at"),
        c.from("school_class_codes").select("code").eq("class_id", id).maybeSingle(),
        allRows<Obs>((x, y) => c.from("school_observations").select("*").eq("class_id", id).order("seen_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(x, y)),
      ]);
      // a failed read must never look like an empty class
      const bad = [i, p, ta, m, kc].find((r) => r.error);
      if (bad?.error) throw bad.error;
      if (at !== seq.current) return;
      setCls(klass);
      setInst((i.data as Institution | null) ?? null);
      setPlace(((p.data as Place[] | null) ?? [])[0] ?? null);
      setObs(o);
      setTaught((ta.data ?? []) as Taught[]);
      setMembers((m.data ?? []) as Member[]);
      setCode((kc.data as { code: string } | null)?.code ?? null);
    } catch (e) {
      if (at !== seq.current) return;
      if (notReady(e as { code?: string; message?: string })) {
        setUnavailable(true);
        return setCls(null);
      }
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    // another class: nothing of the last one may linger on screen while this one loads
    setCls(undefined);
    setInst(null);
    setPlace(null);
    setObs([]);
    setTaught([]);
    setMembers([]);
    setCode(null);
    setTab("journal");
    load();
  }, [load]);

  const outline = outlines.find((g) => g.id === cls?.grade);
  const isTeacher = !!cls && !!uid && (cls.teacher_id === uid || inst?.owner_id === uid);
  const me = members.find((m) => m.user_id === uid);
  const fmt = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" });

  const species = useMemo(() => {
    const m = new Map<string, { o: Obs; times: number; first: string; total: number }>();
    for (const o of obs) {
      const k = obsKey(o);
      const cur = m.get(k);
      if (!cur) m.set(k, { o, times: 1, first: o.seen_on, total: o.count ?? 1 });
      else {
        cur.times++;
        cur.total += o.count ?? 1;
        if (o.seen_on < cur.first) cur.first = o.seen_on;
        if (!cur.o.img && o.img) cur.o = o;
      }
    }
    return [...m.values()].sort((a, b) => (a.o.common ?? a.o.sci).localeCompare(b.o.common ?? b.o.sci, LOCALE[lang]));
  }, [obs, lang]);

  if (failed)
    return (
      <Shell>
        <p className="text-stamp">
          {t.loadError}{" "}
          <button className="underline" onClick={load}>
            {T.school.portal.retry}
          </button>
        </p>
      </Shell>
    );
  if (uid === undefined || cls === undefined) return <Shell><p className="label text-ink-2">{T.school.portal.loading}</p></Shell>;
  if (uid === null)
    return (
      <Shell>
        <Link href={`${L("/signin")}?next=${encodeURIComponent(`${L("/school/portal/class")}?id=${id}`)}`} className="btn btn-solid">
          {T.school.portal.signIn}
        </Link>
      </Shell>
    );
  if (!cls)
    return (
      <Shell>
        <p className="text-ink-2">{unavailable ? T.school.portal.notReady : t.notFound}</p>
        <Link href={L("/school/portal")} className="link-ink mt-4 inline-block">
          {t.back}
        </Link>
      </Shell>
    );

  const tabs: Tab[] = isTeacher ? ["journal", "species", "lessons", "people"] : ["journal", "species", "lessons"];
  const count = { journal: obs.length, species: species.length, lessons: taught.length, people: cls.pupils.length + members.length };
  const lessonTitle = (slug: string | null) => outline?.units.flatMap((u) => u.lessons).find((l) => l.slug === slug)?.title;

  const download = () => {
    const rows: (string | number | null)[][] = [["date", "common name", "scientific name", "group", "count", "observer", "where", "lesson", "notes"]];
    for (const o of [...obs].reverse()) rows.push([o.seen_on, o.common, o.sci, o.grp, o.count, o.observer, o.habitat, lessonTitle(o.lesson) ?? "", o.notes]);
    const url = URL.createObjectURL(new Blob([`﻿${csv(rows)}`], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cls.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "class"}-journal.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <Shell>
      <p className="label text-ink-2">
        <Link href={L("/school/portal")} className="hover:text-moss">
          {t.back}
        </Link>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 mt-2">
        <div>
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-none">{cls.name}</h1>
          <p className="text-ink-2 mt-2">
            {place?.institution ?? inst?.name}
            {outline ? ` · ${outline.label}: ${outline.theme}` : ""}
            {cls.year ? ` · ${cls.year}` : ""}
          </p>
        </div>
        {outline && (
          <Link href={L(`/school/grade/${cls.grade}`)} className="link-ink text-moss">
            {T.school.portal.curriculum}
          </Link>
        )}
      </div>
      {!isTeacher && <p className="mt-4 text-sm text-ink-2 border-l-2 border-moss pl-3">{t.readOnly}</p>}

      <nav className="flex scroll-x border-b rule mt-8" role="tablist">
        {tabs.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2.5 shrink-0 border-b-2 -mb-px ${tab === k ? "border-moss text-moss" : "border-transparent text-ink-2 hover:text-ink"}`}>
            {t.tabs[k]} <span className="text-ink-2 text-sm">· {count[k]}</span>
          </button>
        ))}
      </nav>
      {err && <p className="text-sm text-stamp mt-3">{err}</p>}

      <div className="pt-8">
        {tab === "journal" && (
          <>
            <AddForm key={me?.display_name ?? "teacher"} cls={cls} place={place} outline={outline} fixedObserver={isTeacher ? null : (me?.display_name ?? null)} onAdded={load} />
            {!obs.length ? (
              <p className="text-ink-2 mt-8">{t.empty}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-3 mt-10 border-b border-ink pb-2">
                  <h2 className="font-display text-2xl">{t.entries(obs.length)}</h2>
                  <button type="button" className="text-sm underline" onClick={download}>
                    {t.export}
                  </button>
                </div>
                <ul>
                  {obs.map((o) => (
                    <li key={o.id} className="flex items-center gap-4 py-3 border-b rule">
                      <span className="w-12 h-12 shrink-0 bg-paper-3 overflow-hidden border rule">{o.img && <img src={o.img} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block leading-tight">
                          {o.inat_id ? (
                            <Link href={L(`/taxon/${o.inat_id}`)} className="hover:text-moss">
                              {o.common ?? o.sci}
                            </Link>
                          ) : (
                            (o.common ?? o.sci)
                          )}
                          {o.count ? <span className="text-ink-2"> × {o.count}</span> : null}
                        </span>
                        <span className="block text-sm text-ink-2 truncate">
                          {[fmt(o.seen_on), o.observer, o.habitat, lessonTitle(o.lesson)].filter(Boolean).join(" · ")}
                        </span>
                        {o.notes && <span className="block text-sm italic text-ink-2">{o.notes}</span>}
                      </span>
                      {(isTeacher || o.created_by === uid) && (
                        <button
                          type="button"
                          className="text-sm text-ink-2 hover:text-stamp underline shrink-0"
                          onClick={async () => {
                            if (!confirm(t.confirmDel)) return;
                            const { error } = await sb().from("school_observations").delete().eq("id", o.id);
                            if (error) return setErr(error.message);
                            load();
                          }}
                        >
                          {t.del}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}

        {tab === "species" && (
          <>
            <p className="text-ink-2">{t.speciesLede(species.length, obs.length)}</p>
            {GROUPS.filter((g) => species.some((s) => s.o.grp === g)).map((g) => (
              <section key={g} className="mt-8">
                <h2 className="label text-ink-2 border-b rule pb-2">
                  {T.me.groups[g]} · {species.filter((s) => s.o.grp === g).length}
                </h2>
                <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mt-4">
                  {species
                    .filter((s) => s.o.grp === g)
                    .map(({ o, times, first }) => {
                      const card = (
                        <>
                          <span className="block aspect-square bg-paper-3 border rule overflow-hidden">{o.img && <img src={o.img} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>
                          <span className="block mt-1.5 leading-tight">{o.common ?? o.sci}</span>
                          {o.common && <span className="block latin text-sm text-ink-2 truncate">{o.sci}</span>}
                          <span className="block text-xs text-ink-2 mt-0.5">
                            {t.times(times)} · {t.firstSeen.toLowerCase()} {fmt(first)}
                          </span>
                        </>
                      );
                      return (
                        <li key={obsKey(o)}>
                          {o.inat_id ? (
                            <Link href={L(`/taxon/${o.inat_id}`)} className="block hover:text-moss">
                              {card}
                            </Link>
                          ) : (
                            card
                          )}
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
          </>
        )}

        {tab === "lessons" && outline && (
          <>
            <p className="text-ink-2">{t.lessonsLede(taught.length, outline.units.reduce((n, u) => n + u.lessons.length, 0))}</p>
            {outline.units.map((u, ui) => (
              <section key={u.id} className="mt-8">
                <h2 className="font-display text-2xl border-b border-ink pb-2">
                  <span className="label text-ink-2 mr-3">{T.school.grade.unit(ui + 1)}</span>
                  {u.title}
                </h2>
                <ul>
                  {u.lessons.map((l) => {
                    const done = taught.find((x) => x.lesson === l.slug);
                    return (
                      <li key={l.slug} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 border-b rule">
                        <span className={`w-5 ${done ? "text-moss" : "text-ink-2/50"}`} aria-hidden>
                          {done ? "✓" : "□"}
                        </span>
                        <Link href={L(`/school/lesson/${l.slug}`)} className="flex-1 min-w-0 hover:text-moss">
                          {l.title}
                          <span className="text-sm text-ink-2">
                            {" "}
                            · {T.school.lesson.minutes(l.minutes)} · {T.school.lesson.setting[l.setting]}
                          </span>
                        </Link>
                        {done && <span className="text-sm text-moss">{t.taughtOn(fmt(done.taught_on))}</span>}
                        {isTeacher && (
                          <button
                            type="button"
                            className="text-sm underline text-ink-2"
                            onClick={async () => {
                              const c = sb();
                              const { error } = done
                                ? await c.from("school_lessons_taught").delete().eq("class_id", cls.id).eq("lesson", l.slug)
                                : await c.from("school_lessons_taught").upsert({ class_id: cls.id, lesson: l.slug }, { onConflict: "class_id,lesson" });
                              if (error) return setErr(error.message);
                              load();
                            }}
                          >
                            {done ? t.undo : t.markTaught}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}

        {tab === "people" && isTeacher && <People cls={cls} code={code} members={members} onChanged={load} onGone={() => router.replace(L("/school/portal"))} setErr={setErr} />}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">{children}</div>;
}

function AddForm({ cls, place, outline, fixedObserver, onAdded }: { cls: SchoolClass; place: Place | null; outline?: GradeOutline; fixedObserver: string | null; onAdded: () => void }) {
  const T = useT();
  const t = T.school.cls;
  const [open, setOpen] = useState(false);
  const [taxon, setTaxon] = useState<Taxon | null>(null);
  const [observer, setObserver] = useState(fixedObserver ?? "");
  const [when, setWhen] = useState(localNow().slice(0, 10));
  const [count, setCount] = useState("");
  const [habitat, setHabitat] = useState("");
  const [notes, setNotes] = useState("");
  const [lesson, setLesson] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const young = ["k", "1", "2", "3", "4", "5"].includes(cls.grade);
  const picked = useMemo(() => new Map(taxon?.inat_id ? [[taxon.inat_id, 1]] : []), [taxon]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxon) return;
    setBusy(true);
    setErr(null);
    const { error } = await sb().from("school_observations").insert({
      class_id: cls.id, observer: observer.trim() || null, lesson: lesson || null, inat_id: taxon.inat_id, sci: taxon.sci, common: taxon.common,
      grp: taxon.grp, img: taxon.img, seen_on: when, count: count && Number(count) > 0 ? Math.round(Number(count)) : null,
      habitat: habitat.trim() || null, notes: notes.trim() || null,
    });
    setBusy(false);
    if (error) return setErr(error.message);
    setAdded(taxon.common ?? taxon.sci);
    setTaxon(null);
    setCount("");
    setNotes("");
    onAdded();
  };

  if (!open)
    return (
      <button className="btn btn-solid" onClick={() => setOpen(true)}>
        + {t.add}
      </button>
    );
  return (
    <form onSubmit={save} className="border border-ink/70 bg-card/60 p-5 sm:p-6 grid grid-cols-1 gap-5">
      <div className="field">
        <span>{t.what}</span>
        <TaxonPicker
          onPick={(h) => setTaxon(h)}
          placeholder={t.whatPh}
          clearOnPick
          onFreeText={(name) => setTaxon({ inat_id: null, sci: name, common: null, grp: "other", img: null })}
        />
        {taxon && (
          <p className="flex items-center gap-3 mt-3">
            <span className="w-12 h-12 bg-paper-3 border rule overflow-hidden shrink-0">{taxon.img && <img src={taxon.img} alt="" className="w-full h-full object-cover" />}</span>
            <span className="leading-tight">
              {taxon.common ?? taxon.sci}
              {taxon.common && <span className="block latin text-sm text-ink-2">{taxon.sci}</span>}
            </span>
            <button type="button" className="text-ink-2 hover:text-stamp px-2" aria-label="✕" onClick={() => setTaxon(null)}>
              ✕
            </button>
          </p>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <label className="field">
          <span>{t.who}</span>
          {fixedObserver ? (
            <input value={observer} readOnly />
          ) : (
            <select value={observer} onChange={(e) => setObserver(e.target.value)}>
              <option value="">{t.whoAll}</option>
              {cls.pupils.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="field">
          <span>{t.when}</span>
          <input type="date" required value={when} max={localNow().slice(0, 10)} onChange={(e) => setWhen(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.count}</span>
          <input type="number" min={1} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.habitat}</span>
          <input maxLength={80} value={habitat} onChange={(e) => setHabitat(e.target.value)} placeholder={t.habitatPh} />
        </label>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {outline && (
          <label className="field">
            <span>{t.lesson}</span>
            <select value={lesson} onChange={(e) => setLesson(e.target.value)}>
              <option value="">{t.noLesson}</option>
              {outline.units.map((u) => (
                <optgroup key={u.id} label={u.title}>
                  {u.lessons.map((l) => (
                    <option key={l.slug} value={l.slug}>
                      {l.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>{t.notes}</span>
          <input maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      {err && <p className="text-sm text-stamp">{err}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !taxon} className="btn btn-solid">
          {busy ? t.saving : t.save}
        </button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>
          {T.me.form.cancel}
        </button>
        {added && <span className="text-sm text-moss">✓ {added}</span>}
      </div>
      {place?.lat != null && place.lon != null ? (
        <LifeNear room="school" groups={young ? NEAR_FOR.young : NEAR_FOR.older} at={{ lat: place.lat, lon: place.lon, label: place.place ?? place.institution }} onPick={(s) => setTaxon(s)} picked={picked} radius={5} />
      ) : (
        <p className="text-sm text-ink-2 border border-dashed border-ink/30 px-4 py-3">{t.setPlace}</p>
      )}
    </form>
  );
}

function People({ cls, code, members, onChanged, onGone, setErr }: { cls: SchoolClass; code: string | null; members: Member[]; onChanged: () => void; onGone: () => void; setErr: (e: string | null) => void }) {
  const t = useT().school.cls;
  const [text, setText] = useState(cls.pupils.join("\n"));
  const [saved, setSaved] = useState(false);
  const run = async (p: PromiseLike<{ error: { message: string } | null }>, after: () => void = onChanged) => {
    setErr(null);
    const { error } = await p;
    if (error) return setErr(error.message);
    after();
  };
  const savePupils = () => {
    // labels only: trimmed, no duplicates, at most 60 of 40 characters each
    const pupils = [...new Set(text.split("\n").map((s) => s.trim().slice(0, 40)).filter(Boolean))].slice(0, 60);
    run(sb().from("school_classes").update({ pupils }).eq("id", cls.id), () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      onChanged();
    });
  };
  return (
    <div className="grid lg:grid-cols-2 gap-12">
      <section>
        <h2 className="font-display text-2xl">{t.pupilsTitle}</h2>
        <p className="text-sm text-ink-2 mt-2 leading-relaxed">{t.pupilsLede}</p>
        <label className="field mt-4">
          <span className="sr-only">{t.pupilsTitle}</span>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className="btn btn-solid" onClick={savePupils}>
            {t.savePupils}
          </button>
          {saved && <span className="text-sm text-moss">✓ {t.saved}</span>}
        </div>
      </section>
      <section>
        <h2 className="font-display text-2xl">{t.joinTitle}</h2>
        <label className="flex gap-3 items-start border rule bg-card p-4 mt-3">
          <input
            type="checkbox"
            checked={cls.students_can_join}
            onChange={(e) => run(sb().from("school_classes").update({ students_can_join: e.target.checked }).eq("id", cls.id))}
            className="mt-1.5 accent-[var(--moss)]"
          />
          <span>
            <span className="block">{t.joinAllow}</span>
            <span className="block text-sm text-ink-2 mt-1 leading-relaxed">{t.joinAllowHint}</span>
          </span>
        </label>
        {cls.students_can_join && (
          <>
            <p className="label text-ink-2 mt-5">{t.code}</p>
            <p className="font-mono text-2xl tracking-widest mt-1 select-all">{code ?? "—"}</p>
            <p className="text-sm text-ink-2 mt-2 leading-relaxed">{t.codeHint}</p>
            <button type="button" className="text-sm underline mt-2" onClick={() => run(sb().rpc("school_new_class_code", { p_class: cls.id }))}>
              {t.newCode}
            </button>
          </>
        )}

        <h3 className="label text-ink-2 border-b rule pb-2 mt-8">{t.joinedTitle}</h3>
        {!members.length ? (
          <p className="text-ink-2 mt-3">{t.noJoined}</p>
        ) : (
          <ul>
            {members.map((m) => (
              <li key={m.user_id} className="flex items-baseline justify-between gap-4 py-2.5 border-b rule">
                <span>{m.display_name}</span>
                <button type="button" className="text-sm underline text-ink-2 hover:text-stamp" onClick={() => run(sb().from("school_members").delete().eq("class_id", cls.id).eq("user_id", m.user_id))}>
                  {t.remove}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <button type="button" className="underline text-ink-2" onClick={() => run(sb().from("school_classes").update({ archived: !cls.archived }).eq("id", cls.id))}>
            {cls.archived ? t.unarchive : t.archive}
          </button>
          <button
            type="button"
            className="underline text-ink-2 hover:text-stamp"
            onClick={() => {
              if (confirm(t.confirmDeleteClass)) run(sb().from("school_classes").delete().eq("id", cls.id), onGone);
            }}
          >
            {t.deleteClass}
          </button>
        </div>
      </section>
    </div>
  );
}
