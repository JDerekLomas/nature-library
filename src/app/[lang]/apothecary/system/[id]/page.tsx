import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { EVIDENCE_ORDER, REMEDIES, SYSTEMS, conditionsIn, countFor } from "@/lib/apothecary";
import RemedyCard from "@/components/apothecary/RemedyCard";

export function generateStaticParams() {
  return SYSTEMS.map((id) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const t = dict(asLang(lang)).apothecary;
  return { title: `${t.systems[id] ?? id} · ${t.title}` };
}

export default async function SystemPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang: l, id } = await params;
  const lang = asLang(l);
  const t = dict(lang).apothecary;
  if (!(SYSTEMS as readonly string[]).includes(id)) notFound();
  const L = (p: string) => lp(lang, p);
  const conds = conditionsIn(id).filter((c) => countFor(c.id) > 0);
  const remedies = REMEDIES.filter((r) => r.systems.includes(id)).sort(
    (a, b) => EVIDENCE_ORDER.indexOf(a.evidence) - EVIDENCE_ORDER.indexOf(b.evidence) || a.common.localeCompare(b.common)
  );
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <Link href={L("/apothecary")} className="label text-ink-2 hover:text-moss">{t.r.back}</Link>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.95] mt-3">{t.systems[id]}</h1>
      <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 border-t rule">
        {conds.map((c) => (
          <li key={c.id} className="border-b rule">
            <Link href={L(`/apothecary/condition/${c.id}`)} className="flex justify-between items-baseline py-3 group">
              <span className="text-xl font-display group-hover:text-moss">{t.conditionName(c.id, c.name)}</span>
              <span className="label text-ink-2">{t.r.remediesFor(countFor(c.id))}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mt-12">
        {remedies.map((r) => (
          <RemedyCard key={r.slug} r={r} href={L(`/apothecary/${r.slug}`)} evidence={r.evidence} evidenceLabel={t.evidenceShort[r.evidence]} />
        ))}
      </div>
    </div>
  );
}
