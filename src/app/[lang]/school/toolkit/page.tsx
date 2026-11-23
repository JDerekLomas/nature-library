import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { ALL_LESSONS, METHODS } from "@/lib/school";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.toolkit;
  return { title: t.title, description: t.metaDesc };
}

export default async function Toolkit({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang).school;
  const t = T.toolkit;
  const L = (p: string) => lp(lang, p);
  const used = new Map<string, number>();
  for (const x of ALL_LESSONS) used.set(x.lesson.method, (used.get(x.lesson.method) ?? 0) + 1);
  const methods = [...METHODS].sort((a, b) => a.from - b.from);
  return (
    <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {T.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5.5vw,4.2rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-4 max-w-[62ch] text-lg text-ink-2 leading-relaxed">{t.lede}</p>
      {T.lesson.english && <p className="mt-3 text-sm text-ochre">{T.lesson.english}</p>}
      <nav className="mt-6 flex flex-wrap gap-2">
        {methods.map((m) => (
          <a key={m.id} href={`#${m.id}`} className="chip hover:border-ink">
            {m.title}
          </a>
        ))}
      </nav>
      {methods.map((m) => (
        <section key={m.id} id={m.id} className="mt-12 scroll-mt-28 border-t border-ink pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="font-display text-3xl">{m.title}</h2>
            <p className="label text-ink-2">
              {t.from(m.from)} · {t.minutes(m.minutes)}
              {used.get(m.id) ? ` · ${t.usedIn(used.get(m.id)!)}` : ""}
            </p>
          </div>
          <p className="mt-2 max-w-[70ch] text-lg text-ink-2 leading-relaxed">{m.summary}</p>
          <div className="mt-5 grid md:grid-cols-[1fr_2fr] gap-8">
            <div className="grid gap-6 content-start">
              <div>
                <h3 className="label text-ink-2 mb-2">{t.kit}</h3>
                <ul className="grid gap-1.5 text-[0.95rem]">
                  {m.kit.map((k) => (
                    <li key={k} className="flex gap-2">
                      <span className="text-moss" aria-hidden>
                        □
                      </span>
                      {k}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="label text-ink-2 mb-2">{t.inLibrary}</h3>
                <ul className="grid gap-2 text-[0.95rem]">
                  {m.library.map((x) => (
                    <li key={x.href}>
                      <Link href={L(x.href)} className="link-ink">
                        {x.label}
                      </Link>
                      <span className="block text-ink-2 text-sm">{x.why}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <h3 className="label text-ink-2 mb-2">{t.steps}</h3>
              <ol className="grid gap-2 list-decimal pl-5 leading-relaxed">
                {m.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <h3 className="label text-ink-2 mt-5 mb-2">{t.record}</h3>
              <p className="leading-relaxed">{m.record}</p>
              {m.safety.length > 0 && (
                <div className="mt-5 border-l-2 border-stamp pl-4">
                  <h3 className="label text-stamp mb-2">{t.safety}</h3>
                  <ul className="grid gap-1.5 leading-relaxed">
                    {m.safety.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
