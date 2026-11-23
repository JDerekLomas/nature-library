"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { ACCOUNTS_ON, sb, sessionUid } from "@/lib/me/supabase";
import { notReady, type SchoolClass, type Taught } from "@/lib/school-portal";

/** On a lesson plan: lets a teacher tick the lesson off for each of their classes in that year. */
export default function TaughtButton({ lesson, grade }: { lesson: string; grade: string }) {
  const lang = useLang();
  const t = useT().school.taught;
  const [state, setState] = useState<"hidden" | "out" | "ready">("hidden");
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [taught, setTaught] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ACCOUNTS_ON) return;
    const uid = await sessionUid();
    if (!uid) return setState("out");
    const c = sb();
    const cls = await c.from("school_classes").select("id,institution_id,teacher_id,name,grade,year,pupils,archived,students_can_join,created_at").eq("teacher_id", uid).eq("grade", grade).eq("archived", false);
    if (cls.error) return setState(notReady(cls.error) ? "hidden" : "out");
    const list = (cls.data ?? []) as SchoolClass[];
    setClasses(list);
    if (list.length) {
      const tau = await c.from("school_lessons_taught").select("class_id,taught_on").eq("lesson", lesson).in("class_id", list.map((x) => x.id));
      setTaught(Object.fromEntries(((tau.data ?? []) as Taught[]).map((x) => [x.class_id, x.taught_on])));
    }
    setState("ready");
  }, [grade, lesson]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (cls: SchoolClass) => {
    setErr(null);
    const c = sb();
    const done = taught[cls.id];
    const { error } = done
      ? await c.from("school_lessons_taught").delete().eq("class_id", cls.id).eq("lesson", lesson)
      : await c.from("school_lessons_taught").upsert({ class_id: cls.id, lesson }, { onConflict: "class_id,lesson" });
    if (error) return setErr(error.message);
    load();
  };

  if (state === "hidden") return null;
  if (state === "out")
    return (
      <Link href={`${lp(lang, "/signin")}?next=${encodeURIComponent(lp(lang, `/school/lesson/${lesson}`))}`} className="text-sm link-ink text-ink-2">
        {t.signIn}
      </Link>
    );
  if (!classes.length)
    return (
      <Link href={lp(lang, "/school/portal")} className="text-sm link-ink text-ink-2">
        {t.none}
      </Link>
    );
  return (
    <div className="grid gap-2">
      {classes.map((cls) => {
        const d = taught[cls.id];
        return (
          <button key={cls.id} type="button" onClick={() => toggle(cls)} aria-pressed={!!d} className={`btn w-full !justify-start text-left ${d ? "!border-moss text-moss" : ""}`}>
            <span aria-hidden>{d ? "✓" : "□"}</span>
            <span className="min-w-0">
              {d ? t.already(cls.name, new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short" })) : `${t.mark}: ${cls.name}`}
            </span>
          </button>
        );
      })}
      {err && <p className="text-sm text-stamp">{err}</p>}
    </div>
  );
}
