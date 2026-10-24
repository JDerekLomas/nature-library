import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { REMEDIES } from "@/lib/apothecary";
import InteractionChecker, { type Ix } from "@/components/apothecary/InteractionChecker";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).apothecary;
  return { title: `${t.interactions} · ${t.title}`, description: t.interactionsLede };
}

export default async function InteractionsPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = dict(lang).apothecary;
  const list: Ix[] = REMEDIES.flatMap((r) =>
    (r.safety.interactions ?? []).map((x) => ({ drug: x.with, slug: r.slug, remedy: r.common, sci: r.scientific, effect: x.effect, severity: x.severity }))
  );
  return (
    <div className="mx-auto max-w-[1000px] px-4 sm:px-6 pt-10">
      <Link href={lp(lang, "/apothecary")} className="label text-ink-2 hover:text-moss">{t.r.back}</Link>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.95] mt-3">{t.interactions}</h1>
      <p className="mt-4 text-lg text-ink-2 max-w-[60ch]">{t.interactionsLede}</p>
      <div className="mt-8">
        <InteractionChecker list={list} />
      </div>
      <p className="mt-10 text-sm text-ink-2 border-t rule pt-4">{t.notAdvice}</p>
    </div>
  );
}
