import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { REMEDIES } from "@/lib/apothecary";
import RemedyCard from "@/components/apothecary/RemedyCard";

const GRADES = ["strong", "moderate", "limited", "traditional"] as const;
export function generateStaticParams() {
  return GRADES.map((grade) => ({ grade }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; grade: string }> }): Promise<Metadata> {
  const { lang, grade } = await params;
  const t = dict(asLang(lang)).apothecary;
  return { title: `${t.evidence[grade] ?? grade} · ${t.title}` };
}

export default async function EvidencePage({ params }: { params: Promise<{ lang: string; grade: string }> }) {
  const { lang: l, grade } = await params;
  const lang = asLang(l);
  const t = dict(lang).apothecary;
  if (!(GRADES as readonly string[]).includes(grade)) notFound();
  const L = (p: string) => lp(lang, p);
  const list = REMEDIES.filter((r) => r.evidence === grade);
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <Link href={L("/apothecary")} className="label text-ink-2 hover:text-moss">{t.r.back}</Link>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.95] mt-3">{t.evidence[grade]}</h1>
      <p className="mt-3 text-lg text-ink-2 max-w-[62ch]">{t.evidenceHow[grade]}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mt-10">
        {list.map((r) => (
          <RemedyCard key={r.slug} r={r} href={L(`/apothecary/${r.slug}`)} evidence={r.evidence} evidenceLabel={t.evidenceShort[r.evidence]} />
        ))}
      </div>
    </div>
  );
}
