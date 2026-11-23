import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { BANDS, GRADES, GRADE_IDS, LESSON_COUNT, METHODS, STRANDS, gradeById } from "@/lib/school";
import framework from "../../../../data/school/framework.json";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school;
  return { title: t.title, description: t.metaDesc };
}

export default async function School({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = dict(lang).school;
  const L = (p: string) => lp(lang, p);
  const meta = new Map(framework.grades.map((g) => [g.id, g]));
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">{t.kicker}</p>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.95] mt-2 max-w-[14ch]">{t.title}</h1>
      <p className="mt-5 max-w-[62ch] text-lg text-ink-2 leading-relaxed">{t.lede}</p>
      {t.lesson.english && <p className="mt-3 text-sm text-ochre">{t.lesson.english}</p>}
      <div className="mt-7 flex flex-wrap gap-3">
        <Link href={L("/school/portal")} className="btn btn-solid !px-6 !py-3">
          {t.open}
        </Link>
        <a href="#years" className="btn !px-6 !py-3">
          {t.browse}
        </a>
      </div>

      <dl className="mt-10 grid grid-cols-3 max-w-[640px] border-y-[3px] border-double border-ink">
        {t.stats(GRADES.length, LESSON_COUNT, METHODS.length).map(([n, label]) => (
          <div key={label} className="py-4 text-center border-l rule first:border-l-0">
            <dd className="font-display text-4xl leading-none">{n}</dd>
            <dt className="label text-ink-2 mt-2">{label}</dt>
          </div>
        ))}
      </dl>

      <section className="mt-16">
        <h2 className="font-display text-3xl border-b border-ink pb-2">{t.how.title}</h2>
        <ol className="mt-6 grid md:grid-cols-3 gap-8">
          {t.how.steps.map(([h, p], i) => (
            <li key={h}>
              <p className="font-display text-5xl text-moss leading-none">{i + 1}</p>
              <h3 className="font-display text-2xl mt-2">{h}</h3>
              <p className="mt-2 text-ink-2 leading-relaxed">{p}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className="font-display text-3xl border-b border-ink pb-2">{t.bandsTitle}</h2>
        <p className="mt-3 text-ink-2 max-w-[62ch]">{t.bandsLede}</p>
        <div className="mt-6 grid md:grid-cols-2 xl:grid-cols-5 gap-5">
          {BANDS.map((b) => (
            <article key={b.id} className="border border-ink/70 bg-card p-5 flex flex-col">
              <p className="label text-moss">{t.ages(b.ages)}</p>
              <h3 className="font-display text-2xl mt-1">{b.title}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed">{b.blurb}</p>
              <p className="label text-ink-2 mt-4">{t.howWeObserve}</p>
              <p className="mt-1 text-sm text-ink-2 leading-relaxed flex-1">{b.observe}</p>
              <p className="mt-4 flex flex-wrap gap-2">
                {b.grades.map((id) =>
                  gradeById(id) ? (
                    <Link key={id} href={L(`/school/grade/${id}`)} className="chip hover:border-ink">
                      {meta.get(id)!.label}
                    </Link>
                  ) : (
                    <span key={id} className="chip opacity-50">
                      {meta.get(id)!.label}
                    </span>
                  )
                )}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section id="years" className="mt-16 scroll-mt-28">
        <h2 className="font-display text-3xl border-b border-ink pb-2">{t.yearsTitle}</h2>
        <p className="mt-3 text-ink-2 max-w-[62ch]">{t.yearsLede}</p>
        <ul className="mt-6 border-t rule">
          {GRADE_IDS.map((id) => {
            const m = meta.get(id)!;
            const g = gradeById(id);
            const row = (
              <span className="grid sm:grid-cols-[9rem_14rem_1fr] gap-x-6 gap-y-1 py-4 items-baseline">
                <span>
                  <span className="font-display text-2xl block leading-tight">{m.label}</span>
                  <span className="label text-ink-2">{t.ages(m.ages)}</span>
                </span>
                <span className="font-display text-xl text-moss">{m.theme}</span>
                <span className="text-ink-2 leading-relaxed">{g ? m.focus : `${m.focus} (${t.comingSoon})`}</span>
              </span>
            );
            return (
              <li key={id} className="border-b rule">
                {g ? (
                  <Link href={L(`/school/grade/${id}`)} className="block hover:bg-paper-2 -mx-3 px-3 transition-colors">
                    {row}
                  </Link>
                ) : (
                  <div className="opacity-60">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-16">
        <h2 className="font-display text-3xl border-b border-ink pb-2">{t.strandsTitle}</h2>
        <dl className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-6">
          {STRANDS.map((s) => (
            <div key={s.id}>
              <dt className="font-display text-xl">{s.title}</dt>
              <dd className="mt-1 text-ink-2 leading-relaxed">{s.blurb}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav className="mt-16 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            ["/school/toolkit", t.toolkit.title, t.toolkit.lede],
            ["/school/safety", t.safety.title, t.safety.lede],
            ["/school/standards", t.standards.title, t.standards.lede],
            ["/school/review", t.review.title, t.review.lede],
          ] as const
        ).map(([href, h, p]) => (
          <Link key={href} href={L(href)} className="group border border-ink bg-card p-5 hover:bg-paper-2">
            <span className="font-display text-2xl group-hover:text-moss block">{h} →</span>
            <span className="block mt-2 text-sm text-ink-2 leading-relaxed">{p}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
