import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asLang, lp, LANGS } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { ALL_LESSONS, lessonBySlug, methodById, strandById } from "@/lib/school";
import { CODEX_IDS } from "@/lib/codex";
import LifeNear from "@/components/near/LifeNear";
import PrintButton from "@/components/school/PrintButton";
import TaughtButton from "@/components/school/TaughtButton";
import { LessonLink } from "@/components/school/StudyView";

export function generateStaticParams() {
  return LANGS.flatMap((lang) => ALL_LESSONS.map((x) => ({ lang, slug: x.lesson.slug })));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = await params;
  const x = lessonBySlug(slug);
  const t = dict(asLang(lang)).school;
  return x ? { title: `${x.lesson.title} · ${x.grade.label} · ${t.short}`, description: x.lesson.objective } : {};
}

export default async function LessonPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: raw, slug } = await params;
  const lang = asLang(raw);
  const x = lessonBySlug(slug);
  if (!x) notFound();
  const { lesson: l, unit, grade, n, prev, next } = x;
  const T = dict(lang);
  const t = T.school;
  const s = t.lesson;
  const L = (p: string) => lp(lang, p);
  const method = methodById(l.method);
  const ngss = l.standards.ngss ?? [];
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="label text-ink-2 border-b rule pb-2 mb-3">{children}</h2>;

  return (
    <article className="school-lesson mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {t.short}
        </Link>{" "}
        ·{" "}
        <Link href={L(`/school/grade/${grade.id}`)} className="hover:text-moss">
          {grade.label}
        </Link>{" "}
        ·{" "}
        <Link href={L(`/school/grade/${grade.id}#${unit.id}`)} className="hover:text-moss">
          {unit.title}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-none mt-2">{l.title}</h1>
      <p className="label text-ink-2 mt-3">
        {s.lesson(n)} · {s.minutes(l.minutes)} · {s.setting[l.setting]} · {l.when} · {strandById(l.strand)?.title}
      </p>
      {s.english && <p className="mt-3 text-sm text-ochre print:hidden">{s.english}</p>}

      <div className="specimen-label mt-7 p-5 sm:p-6 max-w-[760px]">
        <p className="label text-moss">{s.objective}</p>
        <p className="font-display text-2xl leading-snug mt-1">{l.objective.replace(/^(Pupils|Students) can\s+/i, "")}</p>
      </div>

      <div className="mt-10 grid lg:grid-cols-[1fr_300px] gap-10">
        <div className="min-w-0">
          <H>{s.steps}</H>
          <ol className="grid gap-5">
            {l.steps.map((st, i) => (
              <li key={i} className="grid grid-cols-[3.2rem_1fr] gap-4">
                <span className="text-right">
                  <span className="font-display text-3xl leading-none text-moss block">{i + 1}</span>
                  <span className="label text-ink-2">{st.minutes}′</span>
                </span>
                <div>
                  <h3 className="font-display text-xl leading-tight">{st.title}</h3>
                  <p className="mt-1 leading-relaxed">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-10 grid sm:grid-cols-2 gap-8">
            <section>
              <H>{s.record}</H>
              <p className="leading-relaxed">{l.record}</p>
            </section>
            <section>
              <H>{s.check}</H>
              <ul className="grid gap-2 list-disc pl-5 leading-relaxed">
                {l.check.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </section>
            <section>
              <H>{s.adapt}</H>
              <p className="leading-relaxed">{l.adapt}</p>
            </section>
            {l.extend && (
              <section>
                <H>{s.extend}</H>
                <p className="leading-relaxed">{l.extend}</p>
              </section>
            )}
          </div>

          {(l.safety.length > 0 || (method?.safety.length ?? 0) > 0) && (
            <section className="mt-10 border-l-2 border-stamp pl-4">
              <h2 className="label text-stamp mb-2">{s.safety}</h2>
              <ul className="grid gap-1.5 leading-relaxed">
                {[...l.safety, ...(method?.safety ?? []).filter((m) => !l.safety.includes(m))].map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <Link href={L("/school/safety")} className="link-ink text-sm mt-3 inline-block print:hidden">
                {t.safety.title} →
              </Link>
            </section>
          )}
        </div>

        <aside className="grid gap-8 content-start">
          <section>
            <H>{s.materials}</H>
            <ul className="grid gap-1.5 text-[0.95rem] leading-snug">
              {l.materials.map((m) => (
                <li key={m} className="flex gap-2">
                  <span className="text-moss" aria-hidden>
                    □
                  </span>
                  {m}
                </li>
              ))}
            </ul>
          </section>
          {l.prep && (
            <section>
              <H>{s.prep}</H>
              <p className="text-[0.95rem] leading-relaxed">{l.prep}</p>
            </section>
          )}
          <section>
            <H>{s.words}</H>
            <p className="flex flex-wrap gap-2">
              {l.vocabulary.map((v) => (
                <span key={v} className="chip !whitespace-normal">
                  {v}
                </span>
              ))}
            </p>
          </section>
          {method && (
            <section>
              <H>{s.method}</H>
              <p className="font-display text-xl">{method.title}</p>
              <p className="text-sm text-ink-2 leading-relaxed mt-1">{method.summary}</p>
              <Link href={L(`/school/toolkit#${method.id}`)} className="link-ink text-sm mt-2 inline-block print:hidden">
                {s.openMethod}
              </Link>
            </section>
          )}
          {ngss.length > 0 && (
            <section>
              <H>
                {s.standards} · {s.ngss}
              </H>
              <p className="flex flex-wrap gap-2 font-mono text-sm">
                {ngss.map((c) => (
                  <Link key={c} href={L(`/school/standards#${c}`)} className="chip hover:border-ink">
                    {c}
                  </Link>
                ))}
              </p>
            </section>
          )}
          <section className="print:hidden grid gap-3">
            <PrintButton label={s.print} />
            <TaughtButton lesson={l.slug} grade={grade.id} />
          </section>
        </aside>
      </div>

      {l.near.length > 0 && (
        <section className="mt-12 print:hidden">
          <LifeNear room="school" groups={l.near} codex={CODEX_IDS} />
        </section>
      )}

      <section className="mt-12 print:hidden">
        <H>{s.library}</H>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {l.library.map((x) => (
            <li key={x.href}>
              <LessonLink href={L(x.href)} className="group block border border-ink/70 bg-card p-4 h-full hover:bg-paper-2">
                <span className="font-display text-xl group-hover:text-moss">{x.label} →</span>
                <span className="block text-sm text-ink-2 leading-relaxed mt-1">{x.why}</span>
              </LessonLink>
            </li>
          ))}
        </ul>
      </section>

      <nav className="mt-14 border-t-[3px] border-double border-ink pt-5 flex flex-wrap justify-between gap-4 print:hidden">
        {prev ? (
          <Link href={L(`/school/lesson/${prev.slug}`)} className="group max-w-[45%]">
            <span className="label text-ink-2 block">← {s.prev}</span>
            <span className="font-display text-xl group-hover:text-moss">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={L(`/school/lesson/${next.slug}`)} className="group max-w-[45%] text-right ml-auto">
            <span className="label text-ink-2 block">{s.next} →</span>
            <span className="font-display text-xl group-hover:text-moss">{next.title}</span>
          </Link>
        ) : (
          <Link href={L(`/school/grade/${grade.id}`)} className="link-ink ml-auto">
            {s.backTo(grade.label)}
          </Link>
        )}
      </nav>
    </article>
  );
}
