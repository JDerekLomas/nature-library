import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp, LOCALE } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { CONDITIONS, EVIDENCE_ORDER, REMEDIES, SYSTEMS, TRADITION_FAMILIES, conditionsIn, countFor, slugTradition, traditionFamily } from "@/lib/apothecary";
import ApothecarySearch, { type SearchItem } from "@/components/apothecary/ApothecarySearch";
import RemedyCard from "@/components/apothecary/RemedyCard";
import { EvidenceBadge } from "@/components/apothecary/Bits";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).apothecary;
  return { title: t.title, description: t.metaDesc };
}

export default async function Apothecary({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = dict(lang).apothecary;
  const L = (p: string) => lp(lang, p);
  const cname = (id: string, n: string) => t.conditionName(id, n);
  const used = CONDITIONS.filter((c) => countFor(c.id) > 0);
  const items: SearchItem[] = [
    ...used.map((c) => ({ kind: "condition" as const, href: `/apothecary/condition/${c.id}`, title: cname(c.id, c.name), sub: t.r.remediesFor(countFor(c.id)), hay: `${c.name} ${cname(c.id, c.name)}`.toLowerCase() })),
    ...REMEDIES.map((r) => ({
      kind: "remedy" as const, href: `/apothecary/${r.slug}`, title: r.common, sub: r.scientific,
      hay: [r.common, r.scientific, ...(r.synonyms ?? []), ...(r.otherNames ?? []), ...(r.compounds ?? []).map((c) => c.name), ...(r.traditions ?? []).map((x) => x.name ?? "")].join(" ").toLowerCase(),
    })),
  ];
  const byEvidence = Object.fromEntries(EVIDENCE_ORDER.map((e) => [e, REMEDIES.filter((r) => r.evidence === e).length]));
  const traditions = TRADITION_FAMILIES.map((f) => ({ f, n: REMEDIES.filter((r) => (r.traditions ?? []).some((x) => traditionFamily(x.tradition).includes(f))).length })).filter((x) => x.n > 0);
  const alpha = [...used].sort((a, b) => cname(a.id, a.name).localeCompare(cname(b.id, b.name), LOCALE[lang]));

  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-10">
      <header className="grid lg:grid-cols-[1.3fr_1fr] gap-10 items-end">
        <div>
          <p className="label text-ink-2">{t.count(REMEDIES.length, used.length)}</p>
          <h1 className="font-display text-[clamp(3rem,7vw,5.6rem)] leading-[0.92] mt-2">{t.title}</h1>
          <p className="mt-5 text-lg text-ink-2 leading-relaxed max-w-[62ch]">{t.lede}</p>
        </div>
        <div className="border-2 border-stamp/70 bg-stamp/[0.05] p-4 text-[0.95rem] leading-snug">{t.notAdvice}</div>
      </header>

      <div className="mt-10">
        <ApothecarySearch items={items} placeholder={t.search} />
      </div>

      <section className="mt-16">
        <h2 className="font-display text-4xl border-b-[3px] border-double border-ink pb-3">{t.bySystem}</h2>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
          {SYSTEMS.map((s) => {
            const conds = conditionsIn(s).filter((c) => countFor(c.id) > 0);
            const n = REMEDIES.filter((r) => r.systems.includes(s)).length;
            if (!n) return null;
            return (
              <li key={s} className="border-b rule py-4">
                <Link href={L(`/apothecary/system/${s}`)} className="flex items-baseline justify-between gap-3 group">
                  <span className="font-display text-2xl group-hover:text-moss">{t.systems[s]}</span>
                  <span className="label text-ink-2">{n}</span>
                </Link>
                <p className="text-sm text-ink-2 mt-1 leading-relaxed">
                  {conds.slice(0, 6).map((c, i) => (
                    <span key={c.id}>
                      {i > 0 && " · "}
                      <Link href={L(`/apothecary/condition/${c.id}`)} className="hover:text-moss">
                        {cname(c.id, c.name)}
                      </Link>
                    </span>
                  ))}
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-16 grid lg:grid-cols-2 gap-12">
        <div>
          <h2 className="font-display text-3xl mb-4">{t.byEvidence}</h2>
          <ul className="border-t rule">
            {EVIDENCE_ORDER.filter((e) => e !== "against").map((e) => (
              <li key={e} className="border-b rule">
                <Link href={L(`/apothecary/evidence/${e}`)} className="grid grid-cols-[150px_1fr_auto] gap-4 items-baseline py-3 group">
                  <EvidenceBadge e={e} label={t.evidenceShort[e]} />
                  <span className="text-sm text-ink-2">{t.evidenceHow[e]}</span>
                  <span className="label group-hover:text-moss">{byEvidence[e]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="night p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-3xl text-glow">{t.interactions}</h2>
            <p className="mt-3 text-[#e8e2cfcc] leading-relaxed">{t.interactionsLede}</p>
          </div>
          <Link href={L("/apothecary/interactions")} className="btn mt-6 self-start !border-glow !text-glow hover:!bg-glow hover:!text-night">
            {t.interactions} →
          </Link>
        </div>
      </section>

      {traditions.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-3xl mb-4">{t.byTradition}</h2>
          <div className="flex flex-wrap gap-2">
            {traditions.map(({ f, n }) => (
              <Link key={f} href={L(`/apothecary/tradition/${slugTradition(f)}`)} className="chip hover:!border-ink">
                {f} <span className="text-ink-2">· {n}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-16">
        <h2 className="font-display text-3xl mb-4">{t.byCondition}</h2>
        <ul className="columns-2 sm:columns-3 lg:columns-4 gap-8 text-[0.98rem]">
          {alpha.map((c) => (
            <li key={c.id} className="break-inside-avoid py-0.5">
              <Link href={L(`/apothecary/condition/${c.id}`)} className="hover:text-moss">
                {cname(c.id, c.name)}
              </Link>{" "}
              <span className="text-ink-2 text-sm">{countFor(c.id)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-16">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {REMEDIES.map((r) => (
            <RemedyCard key={r.slug} r={r} href={L(`/apothecary/${r.slug}`)} evidence={r.evidence} evidenceLabel={t.evidenceShort[r.evidence]} />
          ))}
        </div>
      </section>
    </div>
  );
}
