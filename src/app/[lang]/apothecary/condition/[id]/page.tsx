import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { CONDITIONS, EVIDENCE_ORDER, getCondition, remediesFor, conditionsIn } from "@/lib/apothecary";
import { redFlagsIn } from "@/lib/apothecary-i18n";
import RemedyCard from "@/components/apothecary/RemedyCard";
import { EvidenceBadge } from "@/components/apothecary/Bits";

export function generateStaticParams() {
  return CONDITIONS.map((c) => ({ id: c.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const c = getCondition(id);
  if (!c) return {};
  const t = dict(asLang(lang)).apothecary;
  return { title: `${t.conditionName(c.id, c.name)} · ${t.title}` };
}

export default async function ConditionPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang: l, id } = await params;
  const lang = asLang(l);
  const t = dict(lang).apothecary;
  const c = getCondition(id);
  if (!c) notFound();
  const L = (p: string) => lp(lang, p);
  const list = remediesFor(id);
  const flags = redFlagsIn(lang, c);
  const siblings = conditionsIn(c.system).filter((x) => x.id !== id);
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={L("/apothecary")} className="hover:text-moss">{t.title}</Link>
        {" / "}
        <Link href={L(`/apothecary/system/${c.system}`)} className="hover:text-moss">{t.systems[c.system]}</Link>
      </p>
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-10 items-end mt-3">
        <div>
          <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.95]">{t.conditionName(c.id, c.name)}</h1>
          <p className="label text-ink-2 mt-3">{t.r.remediesFor(list.length)}</p>
        </div>
        {flags && (
          <div role="note" className="border-2 border-stamp bg-stamp/[0.06] p-4">
            <p className="label text-stamp">{t.r.redFlags}</p>
            <p className="mt-1 leading-snug">{flags}</p>
          </div>
        )}
      </div>
      <p className="mt-6 text-sm text-ink-2 max-w-[80ch]">{t.notAdvice}</p>

      {EVIDENCE_ORDER.map((e) => {
        const group = list.filter((x) => x.u.evidence === e);
        if (!group.length) return null;
        return (
          <section key={e} className="mt-12">
            <div className="flex flex-wrap items-baseline gap-4 border-b-[3px] border-double border-ink pb-2 mb-5">
              <h2 className="font-display text-3xl">{t.evidence[e]}</h2>
              <EvidenceBadge e={e} label={t.evidenceShort[e]} compact />
              <span className="text-sm text-ink-2">{t.evidenceHow[e]}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {group.map(({ r, u }) => (
                <RemedyCard key={r.slug} r={r} href={L(`/apothecary/${r.slug}`)} evidence={u.evidence} evidenceLabel={t.evidenceShort[u.evidence]} note={u.summary} />
              ))}
            </div>
          </section>
        );
      })}

      {siblings.length > 0 && (
        <nav className="mt-16 border-t rule pt-5 flex flex-wrap gap-2">
          {siblings.map((s) => (
            <Link key={s.id} href={L(`/apothecary/condition/${s.id}`)} className="chip">
              {t.conditionName(s.id, s.name)}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
