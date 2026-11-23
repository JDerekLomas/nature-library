import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { ALL_LESSONS } from "@/lib/school";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.standards;
  return { title: t.title, description: t.metaDesc };
}

// K, 1 … 5, then MS, then HS; within a level by discipline and number
const levelOf = (c: string) => {
  const p = c.split("-")[0];
  return p === "K" ? 0 : p === "MS" ? 6 : p === "HS" ? 7 : Number(p);
};

export default async function Standards({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang).school;
  const t = T.standards;
  const L = (p: string) => lp(lang, p);
  const by = new Map<string, typeof ALL_LESSONS>();
  for (const x of ALL_LESSONS) for (const c of x.lesson.standards.ngss ?? []) by.set(c, [...(by.get(c) ?? []), x]);
  const codes = [...by.keys()].sort((a, b) => levelOf(a) - levelOf(b) || a.localeCompare(b, "en", { numeric: true }));
  return (
    <div className="mx-auto max-w-[900px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/school")} className="hover:text-moss">
          {T.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-5 text-lg text-ink-2 leading-relaxed max-w-[66ch]">{t.lede}</p>

      <section className="mt-10">
        <h2 className="font-display text-2xl border-b border-ink pb-2">{t.otherTitle}</h2>
        <ul className="mt-3 grid gap-3 leading-relaxed list-disc pl-5">
          {t.other.map((p) => (
            <li key={p.slice(0, 40)}>{p}</li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl border-b border-ink pb-2">{t.ngssTitle}</h2>
        <p className="mt-3 text-ink-2 leading-relaxed">
          {t.ngssNote}{" "}
          <a href="https://www.nextgenscience.org" className="link-ink" target="_blank" rel="noreferrer">
            nextgenscience.org
          </a>
        </p>
        {!codes.length ? (
          <p className="mt-4 text-ink-2">{t.none}</p>
        ) : (
          <dl className="mt-5 border-t rule">
            {codes.map((c) => (
              <div key={c} id={c} className="grid sm:grid-cols-[8rem_1fr] gap-x-6 gap-y-1 py-3 border-b rule scroll-mt-28">
                <dt className="font-mono">{c}</dt>
                <dd>
                  <ul className="grid gap-1">
                    {by.get(c)!.map((x) => (
                      <li key={x.lesson.slug}>
                        <Link href={L(`/school/lesson/${x.lesson.slug}`)} className="hover:text-moss">
                          {x.lesson.title}
                        </Link>{" "}
                        <span className="text-ink-2 text-sm">· {x.grade.label}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );
}
