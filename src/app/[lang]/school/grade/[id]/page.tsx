import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asLang, lp, LANGS } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { GRADES, bandOf, gradeById, methodById, strandById } from "@/lib/school";

export function generateStaticParams() {
  return LANGS.flatMap((lang) => GRADES.map((g) => ({ lang, id: g.id })));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const g = gradeById(id);
  const t = dict(asLang(lang)).school;
  return g ? { title: `${g.label}: ${g.theme} · ${t.short}`, description: g.overview } : {};
}

export default async function GradePage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang: raw, id } = await params;
  const lang = asLang(raw);
  const g = gradeById(id);
  if (!g) notFound();
  const t = dict(lang).school;
  const L = (p: string) => lp(lang, p);
  const band = bandOf(g);
  let n = 0;
  return (
    <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {t.short}
        </Link>{" "}
        · {t.grade.stage}: {band.title} · {t.ages(g.ages)}
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5.5vw,4.2rem)] leading-none mt-2">{g.label}</h1>
      <p className="font-display text-3xl text-moss mt-2">{g.theme}</p>
      <p className="mt-5 max-w-[66ch] text-lg text-ink-2 leading-relaxed">{g.overview}</p>
      {t.lesson.english && <p className="mt-3 text-sm text-ochre">{t.lesson.english}</p>}

      <div className="mt-10 grid md:grid-cols-2 gap-10">
        <section>
          <h2 className="label text-ink-2 border-b rule pb-2">{t.grade.outcomes}</h2>
          <ul className="mt-3 grid gap-2 list-disc pl-5 leading-relaxed">
            {g.outcomes.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="label text-ink-2 border-b rule pb-2">{t.grade.routines}</h2>
          <ul className="mt-3 grid gap-3">
            {g.routines.map((r) => (
              <li key={r.method} className="leading-relaxed">
                <Link href={L(`/school/toolkit#${r.method}`)} className="link-ink font-display text-lg">
                  {methodById(r.method)?.title ?? r.method}
                </Link>
                <span className="block text-ink-2">{r.how}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {g.units.map((u, ui) => (
        <section key={u.id} id={u.id} className="mt-14 scroll-mt-28">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-ink pb-2">
            <h2 className="font-display text-3xl">
              <span className="label text-ink-2 block mb-1">
                {t.grade.unit(ui + 1)} · {t.grade.weeks(u.weeks)}
              </span>
              {u.title}
            </h2>
          </div>
          <p className="font-display italic text-xl text-moss mt-3">{u.question}</p>
          <p className="mt-2 text-ink-2 max-w-[66ch] leading-relaxed">{u.summary}</p>
          <ol className="mt-4 border-t rule">
            {u.lessons.map((l) => (
              <li key={l.slug} className="border-b rule">
                <Link href={L(`/school/lesson/${l.slug}`)} className="grid sm:grid-cols-[3rem_1fr_auto] gap-x-4 gap-y-1 py-3.5 items-baseline hover:bg-paper-2 -mx-3 px-3 transition-colors group">
                  <span className="font-display text-2xl text-ink-2">{++n}</span>
                  <span>
                    <span className="font-display text-xl group-hover:text-moss">{l.title}</span>
                    <span className="block text-sm text-ink-2 leading-relaxed">{l.objective}</span>
                  </span>
                  <span className="label text-ink-2 sm:text-right">
                    {t.lesson.minutes(l.minutes)} · {t.lesson.setting[l.setting]}
                    <span className="block mt-1">{strandById(l.strand)?.title}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}

      <p className="mt-14">
        <Link href={L("/school#years")} className="link-ink">
          ← {t.grade.allYears}
        </Link>
      </p>
    </div>
  );
}
