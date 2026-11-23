import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.safety;
  return { title: t.title, description: t.metaDesc };
}

export default async function Safety({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang).school;
  const t = T.safety;
  return (
    <div className="mx-auto max-w-[760px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={lp(lang, "/school")} className="hover:text-moss">
          {T.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-5 text-lg text-ink-2 leading-relaxed">{t.lede}</p>
      {t.sections.map((s) => (
        <section key={s.h} className="mt-10">
          <h2 className="font-display text-2xl border-b border-ink pb-2">{s.h}</h2>
          <ul className="mt-3 grid gap-3 leading-relaxed">
            {s.p.map((p) => (
              <li key={p.slice(0, 40)} className="flex gap-3">
                <span className="text-moss mt-0.5" aria-hidden>
                  ❧
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-12">
        <Link href={lp(lang, "/about/privacy")} className="link-ink">
          {dict(lang).me.settings.privacy} →
        </Link>
      </p>
    </div>
  );
}
